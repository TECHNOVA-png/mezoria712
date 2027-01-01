import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";
const cors = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer"
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const MAX_BODY_BYTES = 8 * 1024;
class PayloadTooLarge extends Error {}
class UnsupportedMediaType extends Error {}

async function matchesProofSignature(blob: Blob, mime: string): Promise<boolean> {
  const bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  if (mime === "image/png") return bytes.length >= 8 &&
    [0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a].every((v,i)=>bytes[i]===v);
  if (mime === "image/jpeg") return bytes.length >= 3 && bytes[0]===0xff && bytes[1]===0xd8 && bytes[2]===0xff;
  if (mime === "image/webp") return bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0,4))==="RIFF" && String.fromCharCode(...bytes.slice(8,12))==="WEBP";
  if (mime === "application/pdf") return new TextDecoder().decode(bytes.slice(0,5))==="%PDF-";
  return false;
}

async function insertDownloadGrantsSafely(admin: any, rows: Array<{
  user_id: string;
  order_item_id: string;
  product_id: string | null;
  object_path: string;
}>): Promise<{ error: any | null; inserted: boolean }> {
  if (!rows.length) return { error: null, inserted: false };
  const { error: insertError } = await admin.from("downloads").insert(rows);
  if (!insertError) return { error: null, inserted: true };
  if (insertError.code !== "23505") return { error: insertError, inserted: false };

  // A concurrent admin retry may have won the unique order_item_id index.
  // Treat that as success only after verifying every expected grant matches.
  const orderItemIds = rows.map((row) => row.order_item_id);
  const { data: existing, error: verifyError } = await admin.from("downloads")
    .select("user_id,order_item_id,product_id,object_path")
    .in("order_item_id", orderItemIds);
  if (verifyError) return { error: verifyError, inserted: false };
  const allGrantsMatch = rows.every((expected) => (existing || []).some((actual: any) =>
    actual.order_item_id === expected.order_item_id &&
    actual.user_id === expected.user_id &&
    actual.product_id === expected.product_id &&
    actual.object_path === expected.object_path
  ));
  return allGrantsMatch
    ? { error: null, inserted: false }
    : { error: insertError, inserted: false };
}

async function readBoundedJson(req: Request): Promise<unknown> {
  const contentType = req.headers.get("Content-Type") || "";
  if (!/^application\/json(?:;|$)/i.test(contentType)) throw new UnsupportedMediaType();
  const declaredLength = Number(req.headers.get("Content-Length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) throw new PayloadTooLarge();
  if (!req.body) throw new Error("Request body is required.");
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY_BYTES) { await reader.cancel(); throw new PayloadTooLarge(); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Authentication required. Please sign in again." }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const userClient = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Your session is invalid or expired. Please sign in again." }, 401);

    const { data: role, error: roleError } = await userClient.from("user_roles").select("role").eq("user_id", user.id).maybeSingle();
    if (roleError) return json({ error: "Could not verify admin permissions." }, 500);
    if (role?.role !== "admin") return json({ error: "Admin access required." }, 403);

    const parsed = await readBoundedJson(req);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ error: "Invalid order review request." }, 400);
    }
    const body = parsed as Record<string, unknown>;
    const orderId = body.order_id ?? body.orderId;
    const decision = body.decision ?? body.action;
    const rawTransactionReference = body.transaction_reference ?? body.transactionReference ?? body.reference ?? "";
    if (typeof rawTransactionReference !== "string") {
      return json({ error: "Transaction reference must be plain text." }, 400);
    }
    const transactionReference = rawTransactionReference.trim();
    const rawRejectionReason = body.rejection_reason ?? body.rejectionReason ?? "";
    if (typeof rawRejectionReason !== "string") return json({ error: "Rejection reason must be plain text." }, 400);
    const rejectionReason = rawRejectionReason.trim();
    if (transactionReference.length > 120 || /[\u0000-\u001f\u007f]/.test(transactionReference)) {
      return json({ error: "Transaction reference must be 120 characters or fewer and contain no control characters." }, 400);
    }
    if (typeof orderId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId) || typeof decision !== "string" || !["approve", "reject"].includes(decision)) {
      return json({ error: "Invalid review request. Required: order_id and decision (approve or reject)." }, 400);
    }

    const admin = createClient(url, service);
    const { data: order, error: orderError } = await admin.from("orders")
      .select("id,user_id,status,metadata,total,currency,fulfilment_status").eq("id", orderId).maybeSingle();
    if (orderError || !order) return json({ error: "Order not found." }, 404);
    const { data: currentPayment, error: currentPaymentError } = await admin.from("payments").select("id,status").eq("order_id", orderId).maybeSingle();
    if (currentPaymentError || !currentPayment) return json({ error: "Payment record could not be verified." }, 409);

    const notifyCustomer = async (decision: "approve" | "reject") => {
      if (!order.user_id) return "Order has no customer account for notification delivery.";
      const approved = decision === "approve";
      const { error } = await admin.from("user_notifications").insert({
        user_id: order.user_id,
        notification_type: "order_update",
        title: approved ? "Your MÉZORIA payment is confirmed" : "Your MÉZORIA payment was not approved",
        body: approved
          ? "Your payment has been verified. Your digital access is being prepared, or your physical order will continue through fulfilment."
          : "Your payment proof was not approved. Reason: " + rejectionReason + ". Please contact MÉZORIA support or place a new order after correcting the payment details.",
        metadata: { order_id: orderId, payment_status: approved ? "paid" : "rejected" },
      });
      return error ? "Payment status changed, but the customer notification could not be saved." : null;
    };

    const recordAffiliateConversion = async () => {
      const affiliateId = String(order.metadata?.affiliate_id || "");
      if (!affiliateId || !order.user_id) return { recorded: false, reason: "no_referral" };
      const { data: affiliate, error: affiliateError } = await admin.from("affiliates")
        .select("id,user_id,status,commission_rate").eq("id", affiliateId).maybeSingle();
      if (affiliateError) throw new Error("Could not verify affiliate attribution: " + affiliateError.message);
      if (!affiliate || affiliate.status !== "approved" || affiliate.user_id === order.user_id)
        return { recorded: false, reason: "affiliate_not_eligible" };
      const { data: eligibleItems, error: eligibleItemsError } = await admin.from("order_items")
        .select("line_total,course_id,products(product_type)").eq("order_id", orderId);
      if (eligibleItemsError) throw new Error("Could not calculate eligible referral items: " + eligibleItemsError.message);
      // Only paid, admin-verified orders reach this point. Include digital products,
      // Academy courses and MÉZORIA's physical hoodie products; exclude any
      // non-merchandise charges because only order-item line totals are summed.
      const campaignTypes = Array.isArray(order.metadata?.affiliate_campaign_eligible_types)
        ? order.metadata.affiliate_campaign_eligible_types : null;
      const eligibleSubtotal = (eligibleItems || []).reduce((sum: number, item: any) => {
        const relatedProduct = Array.isArray(item.products) ? item.products[0] : item.products;
        const type = item.course_id ? "course" : relatedProduct?.product_type === "physical" ? "physical" : "digital";
        const eligible = campaignTypes ? campaignTypes.includes(type) : ["digital", "physical", "course"].includes(type);
        return sum + (eligible ? Number(item.line_total || 0) : 0);
      }, 0);
      if (eligibleSubtotal <= 0) return { recorded: false, reason: "no_eligible_items" };
      const currency = String(order.currency || "PKR");
      let { data: conversion, error: conversionLookupError } = await admin.from("affiliate_conversions")
        .select("id,affiliate_id,amount,currency,status,campaign_id").eq("order_id", orderId).maybeSingle();
      if (conversionLookupError) throw new Error("Could not check affiliate conversion: " + conversionLookupError.message);
      if (!conversion) {
        const { data: inserted, error: conversionInsertError } = await admin.from("affiliate_conversions")
          .insert({ affiliate_id: affiliate.id, order_id: orderId, amount: eligibleSubtotal,
            currency, campaign_id: order.metadata?.affiliate_campaign_id || null, status: "approved" }).select("id,affiliate_id,amount,currency,status,campaign_id").single();
        if (conversionInsertError) {
          if (conversionInsertError.code !== "23505") throw new Error("Could not record affiliate conversion: " + conversionInsertError.message);
          const { data: existing, error: retryError } = await admin.from("affiliate_conversions")
            .select("id,affiliate_id,amount,currency,status,campaign_id").eq("order_id", orderId).maybeSingle();
          if (retryError || !existing) throw new Error("Could not recover duplicate affiliate conversion.");
          conversion = existing;
        } else conversion = inserted;
      }
      if (conversion.affiliate_id !== affiliate.id ||
          Number(conversion.amount) !== eligibleSubtotal ||
          String(conversion.currency) !== currency ||
          conversion.status !== "approved" ||
          String(conversion.campaign_id || "") !== String(order.metadata?.affiliate_campaign_id || "")) {
        throw new Error("Existing affiliate conversion does not match this order's verified attribution and eligible subtotal.");
      }
      const rate = Number(order.metadata?.affiliate_commission_rate ?? affiliate.commission_rate ?? 10);
      if (!Number.isFinite(rate) || rate <= 0 || rate > 100) throw new Error("Affiliate commission rate is invalid.");
      const commissionAmount = Math.round(eligibleSubtotal * rate) / 100;
      const { data: existingCommission, error: commissionLookupError } = await admin.from("affiliate_commissions")
        .select("id,affiliate_id,amount,currency,status,commission_rate,campaign_id,reversal_required").eq("conversion_id", conversion.id).maybeSingle();
      if (commissionLookupError) throw new Error("Could not check affiliate commission: " + commissionLookupError.message);
      if (existingCommission) {
        if (existingCommission.affiliate_id !== affiliate.id ||
            Number(existingCommission.amount) !== commissionAmount ||
            String(existingCommission.currency) !== currency ||
            (existingCommission.commission_rate != null && Number(existingCommission.commission_rate) !== rate) ||
            String(existingCommission.campaign_id || "") !== String(order.metadata?.affiliate_campaign_id || "") ||
            !["pending", "approved", "paid"].includes(existingCommission.status) ||
            existingCommission.reversal_required === true) {
          throw new Error("Existing affiliate commission does not match the verified conversion; manual reconciliation is required.");
        }
      } else {
        const { error: commissionInsertError } = await admin.from("affiliate_commissions").insert({
          conversion_id: conversion.id, affiliate_id: affiliate.id, amount: commissionAmount,
          currency, commission_rate: rate, campaign_id: order.metadata?.affiliate_campaign_id || null, status: "pending"
        });
        if (commissionInsertError) {
          if (commissionInsertError.code !== "23505")
            throw new Error("Could not create affiliate commission: " + commissionInsertError.message);
          // A concurrent admin retry may win the unique conversion_id insert.
          // Read and validate that winning row before reporting success.
          const { data: racedCommission, error: racedLookupError } = await admin.from("affiliate_commissions")
            .select("id,affiliate_id,amount,currency,status,commission_rate,campaign_id,reversal_required")
            .eq("conversion_id", conversion.id).maybeSingle();
          if (racedLookupError || !racedCommission ||
              racedCommission.affiliate_id !== affiliate.id ||
              Number(racedCommission.amount) !== commissionAmount ||
              String(racedCommission.currency) !== currency ||
              (racedCommission.commission_rate != null && Number(racedCommission.commission_rate) !== rate) ||
              String(racedCommission.campaign_id || "") !== String(order.metadata?.affiliate_campaign_id || "") ||
              !["pending", "approved", "paid"].includes(racedCommission.status) ||
              racedCommission.reversal_required === true) {
            throw new Error("A concurrent affiliate commission insert could not be reconciled safely.");
          }
        }
      }
      return { recorded: true, commission_amount: commissionAmount, currency: String(order.currency || "PKR"), commission_rate: rate };
    };


    // Payment is finalized before any access grants. An admin retry can safely
    // reconcile missing digital downloads/course enrolments without re-opening payment.
    if (order.status === "paid" && currentPayment.status === "approved" && decision === "approve") {
      if (!order.user_id) return json({ error: "Paid order has no customer account for access reconciliation." }, 409);
      const { data: paidItems, error: paidItemsError } = await admin.from("order_items")
        .select("id,product_id,course_id,product_title,products(download_object_path,product_type)")
        .eq("order_id", orderId);
      if (paidItemsError) return json({ error: "Could not inspect paid order items: " + paidItemsError.message }, 500);
      const paidDigitalItems = (paidItems || []).filter((item: any) => !item.course_id && item.products?.[0]?.product_type !== "physical");
      const missingPaidFiles: string[] = [];
      const paidDownloadRows = [];
      for (const item of paidDigitalItems) {
        const objectPath = String(item.products?.[0]?.download_object_path || "");
        if (!objectPath) { missingPaidFiles.push(item.product_title); continue; }
        const parts = objectPath.split("/");
        const objectName = parts.pop() || "";
        const folder = parts.join("/");
        const { data: storedFiles, error: storageCheckError } = await admin.storage.from("product-files")
          .list(folder, { limit: 100, search: objectName });
        if (storageCheckError || !storedFiles?.some((file: any) => file.name === objectName)) {
          missingPaidFiles.push(item.product_title);
          continue;
        }
        const { data: existing, error: existingError } = await admin.from("downloads")
          .select("id").eq("order_item_id", item.id).maybeSingle();
        if (existingError) return json({ error: "Could not inspect existing download access: " + existingError.message }, 500);
        if (!existing) paidDownloadRows.push({
          user_id: order.user_id, order_item_id: item.id, product_id: item.product_id, object_path: objectPath
        });
      }
      if (missingPaidFiles.length) return json({
        error: "Payment is confirmed, but these digital files need admin attention before access can be granted.",
        status: "paid", missing_products: missingPaidFiles
      }, 409);
      const downloadRepair = await insertDownloadGrantsSafely(admin, paidDownloadRows);
      if (downloadRepair.error) return json({ error: "Payment is confirmed, but download access needs admin attention: " + downloadRepair.error.message }, 500);
      const courseIds = [...new Set((paidItems || []).map((item: any) => item.course_id).filter(Boolean))];
      if (courseIds.length) {
        const { error: enrolmentRepairError } = await admin.from("enrollments").upsert(
          courseIds.map((courseId) => ({ user_id: order.user_id, course_id: courseId, status: "active" })),
          { onConflict: "user_id,course_id", ignoreDuplicates: true }
        );
        if (enrolmentRepairError) return json({ error: "Payment is confirmed, but course access still needs admin attention: " + enrolmentRepairError.message }, 500);
      }
      let affiliateCommission:any=null;
      let affiliateWarning:string|null=null;
      try { affiliateCommission=await recordAffiliateConversion(); }
      catch(error) { affiliateWarning=error instanceof Error?error.message:"Affiliate commission reconciliation needs admin attention"; }
      return json({
        success: true, status: "paid", downloads_reconciled: paidDownloadRows.length,
        course_enrolments_reconciled: courseIds.length,
        affiliate_commission:affiliateCommission,
        ...(affiliateWarning?{affiliate_warning:affiliateWarning,affiliate_reconciliation_required:true}:{}),
        message: affiliateWarning
          ? "Paid order access was reconciled. Affiliate commission still needs administrator attention: "+affiliateWarning
          : "Paid order access and any eligible affiliate commission were reconciled without changing payment status."
      });
    }
    const rejectedProofResubmitted = order.status === "pending" && currentPayment.status === "proof_submitted" && order.metadata?.payment_proof_path;
    if (["paid", "fulfilled", "cancelled", "refunded"].includes(order.status) || (order.status === "failed" && !rejectedProofResubmitted)) {
      return json({ error: `Order is already finalized (${order.status}).` }, 409);
    }


    const { data: orderItemsForReview, error: orderItemsForReviewError } = await admin.from("order_items").select("id,product_id,course_id,product_title,products(download_object_path,product_type),courses(id,status)").eq("order_id", orderId);
    if (orderItemsForReviewError) return json({ error: orderItemsForReviewError.message }, 500);
    const isCod = order.metadata?.payment_method === "cod" || order.metadata?.fulfillment === "cash_on_delivery";
    if (isCod && (order.metadata?.country_code !== "PK" || !orderItemsForReview?.length || orderItemsForReview.some((item:any)=>item.products?.[0]?.product_type !== "physical"))) return json({error:"COD confirmation is only valid for physical-only Pakistan orders."},409);
    if (decision === "reject") {
      if (rejectionReason.length < 4 || rejectionReason.length > 500) return json({ error: "Enter a clear rejection reason between 4 and 500 characters." }, 400);
      const { data: rejected, error: rejectError } = await admin.rpc("reject_order_payment_atomic", { p_order_id: orderId, p_reason: rejectionReason, p_reviewed_by: user.id });
      if (rejectError || !rejected?.success) return json({ error: rejectError?.message || "Order could not be rejected safely." }, 409);
      const notificationWarning = await notifyCustomer("reject");
      return json({ success: true, status: "failed", rejection_reason: rejectionReason, inventory_released: rejected.inventory_released === true, ...(notificationWarning ? { notification_warning: notificationWarning } : {}), message: "Order rejected, inventory released where reserved, and review history recorded." });
    }

    if (isCod && order.fulfilment_status !== "delivered") return json({ error: "COD payment can only be reconciled after the order is marked delivered." }, 409);

    if (body.payment_confirmed !== true && body.paymentConfirmed !== true) {
      return json({ error: "Confirm that the money has actually arrived before approving." }, 400);
    }
    if (transactionReference.length < 4) return json({ error: "Enter the verified transaction reference (at least 4 characters)." }, 400);

    if (isCod) {
      if (body.payment_confirmed !== true && body.paymentConfirmed !== true) return json({error:"Confirm actual cash collection before closing this COD order."},400);
      if (transactionReference.length < 4) return json({error:"Enter the courier cash-collection reference."},400);
      const { data: codPayment, error: codPaymentError } = await admin.from("payments").select("id").eq("order_id",orderId).maybeSingle();
      if (codPaymentError || !codPayment) return json({error:"COD payment record not found."},409);
      const now=new Date().toISOString();
      const {data:finalized,error:finalizeError}=await admin.rpc("finalize_order_payment",{
        p_order_id:orderId,p_expected_order_status:order.status,p_expected_payment_status:"pending",
        p_reference:transactionReference,p_verified_by:user.id,
        p_metadata:{cod_collected:true,cod_collection_reference:transactionReference,cod_collected_by:user.id,cod_collected_at:now},
        p_payment_event:{cash_on_delivery:true,collection_reference:transactionReference},p_is_cod:true
      });
      if(finalizeError||!finalized?.success)return json({error:finalizeError?.message||"COD payment could not be finalized."},409);
      const notificationWarning = await notifyCustomer("approve");
      let affiliateCommission:any=null; try { affiliateCommission=await recordAffiliateConversion(); } catch(e) { return json({success:false,status:"paid",affiliate_warning:e instanceof Error?e.message:"Affiliate commission recording needs admin attention",affiliate_reconciliation_required:true,cod_collected:true,...(notificationWarning ? { notification_warning: notificationWarning } : {})},200); }
      return json({success:true,status:"paid",downloads_created:0,cod_collected:true,affiliate_commission:affiliateCommission,...(notificationWarning ? { notification_warning: notificationWarning } : {})});
    }

    const proofPath = String(order.metadata?.payment_proof_path || "");
    if (!order.user_id || !proofPath || !proofPath.startsWith(order.user_id + "/" + orderId + "/")) {
      return json({ error: "Payment proof is missing or invalid." }, 409);
    }
    const proofFolder = order.user_id + "/" + orderId;
    const proofName = proofPath.slice(proofFolder.length + 1);
    if (!proofName || proofName.includes("/") || proofName.includes("\\\\") ||
        !/^[A-Za-z0-9._-]{1,160}\\.(png|jpe?g|webp|pdf)$/i.test(proofName)) {
      return json({ error: "Payment proof path or file extension is invalid." }, 409);
    }
    const { data: proofFiles, error: proofError } = await admin.storage.from("payment-proofs")
      .list(proofFolder, { limit: 100, search: proofName });
    const proofFile = proofFiles?.find((file: any) => file.id !== null && file.name === proofName);
    const proofMime = String(proofFile?.metadata?.mimetype || "").toLowerCase();
    const proofSize = Number(proofFile?.metadata?.size);
    const allowedProofMimes = new Set(["image/png","image/jpeg","image/webp","application/pdf"]);
    if (proofError || !proofFile || !allowedProofMimes.has(proofMime) ||
        !Number.isFinite(proofSize) || proofSize <= 0 || proofSize > 10 * 1024 * 1024) {
      return json({ error: "Payment proof is missing or has an unsupported file type or size." }, 409);
    }
    const { data: proofBlob, error: proofDownloadError } = await admin.storage.from("payment-proofs").download(proofPath);
    if (proofDownloadError || !proofBlob || proofBlob.size !== proofSize ||
        !await matchesProofSignature(proofBlob, proofMime)) {
      return json({ error: "Payment proof file content failed signature verification." }, 409);
    }

    const { data: payment, error: paymentLookupError } = await admin.from("payments")
      .select("id,status,amount,currency").eq("order_id", orderId).maybeSingle();
    if (paymentLookupError || !payment) return json({ error: "Payment record not found." }, 409);
    if (payment.status !== "proof_submitted") return json({ error: "A submitted payment proof is required before approval." }, 409);

    const { data: items, error: itemsError } = await admin.from("order_items")
      .select("id,product_id,course_id,product_title,products(download_object_path,product_type),courses(id,status)").eq("order_id", orderId);
    if (itemsError) return json({ error: itemsError.message }, 500);
    const missing: string[] = [];
    for (const item of items || []) {
      if (item.course_id) {
        if (item.courses?.[0]?.status !== "published") missing.push(item.product_title + " (course is not published)");
        continue;
      }
      if (item.products?.[0]?.product_type === "physical") continue;
      const objectPath = String(item.products?.[0]?.download_object_path || "");
      if (!objectPath) { missing.push(item.product_title); continue; }
      const parts = objectPath.split("/");
      const objectName = parts.pop() || "";
      const folder = parts.join("/");
      const { data: storedFiles, error: storageCheckError } = await admin.storage
        .from("product-files").list(folder, { limit: 100, search: objectName });
      if (storageCheckError || !storedFiles?.some((file: any) => file.name === objectName)) {
        missing.push(item.product_title);
      }
    }
    if (missing.length) {
      return json({
        error: "Cannot approve yet: the matching customer download (PDF, ZIP or image) must exist in private product-files storage.",
        missing_products: missing
      }, 409);
    }

    const courseItems = (items || []).filter((item: any) => Boolean(item.course_id));
    const digitalItems = (items || []).filter((item: any) => !item.course_id && item.products?.[0]?.product_type !== "physical");

    const verifiedAt = new Date().toISOString();
    const {data:finalized,error:finalizeError}=await admin.rpc("finalize_order_payment",{
      p_order_id:orderId,p_expected_order_status:order.status,p_expected_payment_status:"proof_submitted",
      p_reference:transactionReference,p_verified_by:user.id,
      p_metadata:{verified_transaction_reference:transactionReference,verified_by:user.id,verified_at:verifiedAt},
      p_payment_event:{manual_verification:true,transaction_reference:transactionReference},p_is_cod:false
    });
    if(finalizeError||!finalized?.success)return json({error:finalizeError?.message||"Payment could not be finalized."},409);
    const notificationWarning = await notifyCustomer("approve");

    // Only create private download grants after the order/payment transaction wins.
    const toInsert = [];
    for (const item of digitalItems) {
      const { data: existing, error: existingError } = await admin.from("downloads")
        .select("id").eq("order_item_id", item.id).maybeSingle();
      if (existingError) return json({ success: false, status: "paid", warning: "Payment is confirmed, but download access needs admin reconciliation: " + existingError.message, ...(notificationWarning ? { notification_warning: notificationWarning } : {}) }, 200);
      if (!existing) toInsert.push({
        user_id: order.user_id, order_item_id: item.id, product_id: item.product_id,
        object_path: item.products[0].download_object_path
      });
    }
    const downloadGrantResult = await insertDownloadGrantsSafely(admin, toInsert);
    if (downloadGrantResult.error) return json({ success: false, status: "paid", warning: "Payment is confirmed, but download access needs admin reconciliation: " + downloadGrantResult.error.message, ...(notificationWarning ? { notification_warning: notificationWarning } : {}) }, 200);

    for (const item of courseItems) {
      const { error: enrollmentError } = await admin.from("enrollments").upsert(
        { user_id: order.user_id, course_id: item.course_id, status: "active" },
        { onConflict: "user_id,course_id" }
      );
      if (enrollmentError) return json({ error: "Payment is approved, but course access needs admin attention: " + enrollmentError.message, ...(notificationWarning ? { notification_warning: notificationWarning } : {}) }, 500);
    }

    let affiliateCommission:any=null; try { affiliateCommission=await recordAffiliateConversion(); } catch(e) { return json({success:false,status:"paid",affiliate_warning:e instanceof Error?e.message:"Affiliate commission recording needs admin attention",affiliate_reconciliation_required:true,downloads_created:toInsert.length,course_enrolments_created:courseItems.length,...(notificationWarning ? { notification_warning: notificationWarning } : {})},200); }
    return json({ success: true, status: "paid", downloads_created: toInsert.length, course_enrolments_created: courseItems.length, affiliate_commission:affiliateCommission, ...(notificationWarning ? { notification_warning: notificationWarning } : {}) });
  } catch (error) {
    if (error instanceof PayloadTooLarge) return json({ error: "Request body is too large." }, 413);
    if (error instanceof UnsupportedMediaType) return json({ error: "Send the order review details as JSON." }, 415);
    console.error("Admin order review request failed.");
    return json({ error: "Order review could not be completed. Please try again." }, 500);
  }
}));