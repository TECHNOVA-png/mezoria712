import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";

const headers = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const cleanReference = (value: unknown) => typeof value === "string" ? value.trim() : "";

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Administrator sign-in is required." }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json({ error: "Service payment review is not configured." }, 503);

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: auth, error: authError } = await userClient.auth.getUser(token);
    if (authError || !auth.user) return json({ error: "Session is invalid or expired." }, 401);
    const { data: role, error: roleError } = await userClient.from("user_roles")
      .select("role").eq("user_id", auth.user.id).maybeSingle();
    if (roleError) return json({ error: "Administrator permissions could not be checked." }, 500);
    if (role?.role !== "admin") return json({ error: "Administrator access required." }, 403);

    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > 4096) return json({ error: "Request is too large." }, 413);
    let body: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
      body = parsed as Record<string, unknown>;
    } catch {
      return json({ error: "A valid JSON object is required." }, 400);
    }

    const enquiryId = body.enquiry_id;
    const invoiceReference = cleanReference(body.invoice_reference);
    const paymentReference = cleanReference(body.payment_reference);
    if (typeof enquiryId !== "string" || !UUID.test(enquiryId)) return json({ error: "A valid service enquiry is required." }, 400);
    if (body.payment_confirmed !== true) return json({ error: "Confirm that the service payment has actually arrived." }, 400);
    if (invoiceReference.length < 3 || invoiceReference.length > 120 || /[\u0000-\u001f\u007f]/.test(invoiceReference)) {
      return json({ error: "Enter a valid invoice reference (3–120 characters)." }, 400);
    }
    if (paymentReference.length < 4 || paymentReference.length > 120 || /[\u0000-\u001f\u007f]/.test(paymentReference)) {
      return json({ error: "Enter the verified payment transaction reference (4–120 characters)." }, 400);
    }

    const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: enquiry, error: enquiryError } = await admin.from("contact_messages")
      .select("id,user_id,project_stage,quoted_amount,quoted_currency,affiliate_id,affiliate_campaign_id,affiliate_campaign_code,affiliate_campaign_rate,affiliate_campaign_eligible_types,affiliate_visitor_id,affiliate_attributed_at,service_paid_at,service_invoice_reference,service_payment_reference")
      .eq("id", enquiryId).maybeSingle();
    if (enquiryError) return json({ error: "Service enquiry could not be loaded." }, 500);
    if (!enquiry) return json({ error: "Service enquiry not found." }, 404);
    if (enquiry.project_stage !== "accepted" && !enquiry.service_paid_at) return json({ error: "The service proposal must be accepted before payment can be credited." }, 409);
    if (!enquiry.affiliate_id) return json({ error: "This enquiry has no eligible affiliate referral attribution." }, 409);
    if (!enquiry.affiliate_visitor_id || !enquiry.affiliate_attributed_at) {
      return json({ error: "This service enquiry has no verified referral click session." }, 409);
    }
    const visitorDigest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(enquiry.affiliate_visitor_id)));
    const visitorHash = Array.from(new Uint8Array(visitorDigest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    const { data: clickSession, error: clickSessionError } = await admin.from("affiliate_referral_sessions")
      .select("affiliate_id,first_clicked_at,campaign_id,campaign_code,campaign_rate,campaign_eligible_types")
      .eq("affiliate_id", enquiry.affiliate_id).eq("visitor_hash", visitorHash)
      .lte("first_clicked_at", enquiry.affiliate_attributed_at)
      .lte("last_clicked_at", enquiry.affiliate_attributed_at)
      .gt("expires_at", enquiry.affiliate_attributed_at).maybeSingle();
    if (clickSessionError) return json({ error: "Service referral click could not be verified." }, 503);
    if (!clickSession) return json({ error: "A verified referral click must exist before the service enquiry is submitted and remain within the 30-day attribution window." }, 409);
    const enquiryCampaignId = String(enquiry.affiliate_campaign_id || "");
    const sessionCampaignId = String(clickSession.campaign_id || "");
    if (sessionCampaignId !== enquiryCampaignId) {
      return json({ error: "The service enquiry campaign does not match the verified referral click. Manual reconciliation is required." }, 409);
    }
    if (sessionCampaignId && (
      String(clickSession.campaign_code || "") !== String(enquiry.affiliate_campaign_code || "") ||
      Number(clickSession.campaign_rate) !== Number(enquiry.affiliate_campaign_rate) ||
      JSON.stringify(clickSession.campaign_eligible_types || []) !== JSON.stringify(enquiry.affiliate_campaign_eligible_types || [])
    )) {
      return json({ error: "The service campaign snapshot does not match the original referral click. Manual reconciliation is required." }, 409);
    }
    if (enquiry.user_id) {
      const { data: affiliateOwner, error: ownerError } = await admin.from("affiliates")
        .select("user_id,status,commission_rate").eq("id", enquiry.affiliate_id).maybeSingle();
      if (ownerError || !affiliateOwner) return json({ error: "Affiliate attribution could not be verified." }, 409);
      if (affiliateOwner.status !== "approved" || affiliateOwner.user_id === enquiry.user_id) {
        return json({ error: "This service referral is not eligible for commission." }, 409);
      }
    }
    const { data: affiliate, error: affiliateError } = await admin.from("affiliates")
      .select("id,user_id,status,commission_rate").eq("id", enquiry.affiliate_id).maybeSingle();
    if (affiliateError || !affiliate || affiliate.status !== "approved") return json({ error: "Approved affiliate attribution is required." }, 409);
    const amount = Number(enquiry.quoted_amount);
    const currency = String(enquiry.quoted_currency || "PKR").toUpperCase();
    if (!Number.isFinite(amount) || amount <= 0 || !["PKR", "USD", "GBP", "EUR"].includes(currency)) {
      return json({ error: "Set a valid accepted service quote and currency before recording payment." }, 409);
    }
    if (enquiry.affiliate_campaign_id && !Array.isArray(enquiry.affiliate_campaign_eligible_types)) {
      return json({ error: "The service campaign snapshot is incomplete; manual reconciliation is required." }, 409);
    }
    if (enquiry.affiliate_campaign_id && !enquiry.affiliate_campaign_eligible_types.includes("service")) {
      return json({ error: "This campaign does not include paid Services referrals." }, 409);
    }
    const campaignRate = enquiry.affiliate_campaign_id ? Number(enquiry.affiliate_campaign_rate) : null;
    const rate = Number(campaignRate ?? affiliate.commission_rate ?? 10);
    if (!Number.isFinite(rate) || rate <= 0 || rate > 100) return json({ error: "Affiliate commission rate is invalid." }, 409);

    if (enquiry.service_paid_at &&
        (enquiry.service_invoice_reference !== invoiceReference || enquiry.service_payment_reference !== paymentReference)) {
      return json({ error: "This service payment was already recorded with a different reference. Contact an administrator before changing it." }, 409);
    }
    if (!enquiry.service_paid_at) {
      const { data: marked, error: markError } = await admin.from("contact_messages")
        .update({
          service_invoice_reference: invoiceReference,
          service_payment_reference: paymentReference,
          service_paid_at: new Date().toISOString(),
          service_paid_verified_by: auth.user.id,
        })
        .eq("id", enquiryId).is("service_paid_at", null)
        .select("id").maybeSingle();
      if (markError) return json({ error: "Verified payment could not be recorded." }, 500);
      if (!marked) return json({ error: "Another administrator recorded this payment first. Refresh and retry." }, 409);
    }

    let { data: conversion, error: conversionError } = await admin.from("affiliate_conversions")
      .select("id,affiliate_id,amount,currency,status,campaign_id").eq("service_enquiry_id", enquiryId).maybeSingle();
    if (conversionError) return json({ error: "Service conversion could not be checked." }, 500);
    if (!conversion) {
      const { data: inserted, error: insertError } = await admin.from("affiliate_conversions")
        .insert({ affiliate_id: affiliate.id, order_id: null, service_enquiry_id: enquiryId, amount, currency, campaign_id: enquiry.affiliate_campaign_id || null, status: "approved" })
        .select("id,affiliate_id,amount,currency,status,campaign_id").single();
      if (insertError) {
        if (insertError.code !== "23505") return json({ error: "Service conversion could not be recorded." }, 500);
        const { data: existing, error: retryError } = await admin.from("affiliate_conversions")
          .select("id,affiliate_id,amount,currency,status,campaign_id").eq("service_enquiry_id", enquiryId).maybeSingle();
        if (retryError || !existing) return json({ error: "Service conversion needs manual reconciliation." }, 500);
        conversion = existing;
      } else conversion = inserted;
    }
    if (conversion.affiliate_id !== affiliate.id || Number(conversion.amount) !== amount ||
        conversion.currency !== currency || conversion.status !== "approved" ||
        String(conversion.campaign_id || "") !== String(enquiry.affiliate_campaign_id || "")) {
      return json({ error: "Existing service conversion does not match the verified invoice. Manual reconciliation is required." }, 409);
    }

    const commissionAmount = Math.round(amount * rate) / 100;
    const { data: existingCommission, error: commissionLookupError } = await admin.from("affiliate_commissions")
      .select("id,affiliate_id,amount,currency,status,commission_rate,campaign_id,reversal_required").eq("conversion_id", conversion.id).maybeSingle();
    if (commissionLookupError) return json({ error: "Service commission could not be checked." }, 500);
    if (existingCommission) {
      if (existingCommission.affiliate_id !== affiliate.id || Number(existingCommission.amount) !== commissionAmount ||
          existingCommission.currency !== currency || (existingCommission.commission_rate != null && Number(existingCommission.commission_rate) !== rate) ||
          String(existingCommission.campaign_id || "") !== String(enquiry.affiliate_campaign_id || "") ||
          !["pending", "approved", "paid"].includes(existingCommission.status) ||
          existingCommission.reversal_required === true) {
        return json({ error: "Existing service commission needs manual reconciliation." }, 409);
      }
    } else {
      const { error: commissionInsertError } = await admin.from("affiliate_commissions").insert({
        conversion_id: conversion.id, affiliate_id: affiliate.id, amount: commissionAmount,
        currency, commission_rate: rate, campaign_id: enquiry.affiliate_campaign_id || null, status: "pending",
      });
      if (commissionInsertError) {
        if (commissionInsertError.code !== "23505") {
          return json({ error: "Service commission could not be created." }, 500);
        }
        // Another administrator may have won the unique conversion_id insert.
        // Verify that exact winning row before reporting the service commission as recorded.
        const { data: racedCommission, error: racedLookupError } = await admin.from("affiliate_commissions")
          .select("id,affiliate_id,amount,currency,status,commission_rate,campaign_id,reversal_required")
          .eq("conversion_id", conversion.id).maybeSingle();
        if (racedLookupError || !racedCommission ||
            racedCommission.affiliate_id !== affiliate.id ||
            Number(racedCommission.amount) !== commissionAmount ||
            racedCommission.currency !== currency ||
            (racedCommission.commission_rate != null && Number(racedCommission.commission_rate) !== rate) ||
            String(racedCommission.campaign_id || "") !== String(enquiry.affiliate_campaign_id || "") ||
            !["pending", "approved", "paid"].includes(racedCommission.status) ||
            racedCommission.reversal_required === true) {
          return json({ error: "A concurrent service commission insert could not be reconciled safely." }, 409);
        }
      }
    }
    return json({
      success: true, conversion_id: conversion.id, commission_amount: commissionAmount, currency, commission_rate: rate,
      message: "Verified paid service conversion recorded. Commission is pending admin review and the 14-day hold.",
    });
  } catch (error) {
    console.error("Affiliate service payment review failed:", error);
    return json({ error: "Service payment review could not be completed." }, 500);
  }
}));
