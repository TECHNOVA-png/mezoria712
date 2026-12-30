import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";

const cors = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const MAX_BODY_BYTES = 8 * 1024;
class PayloadTooLarge extends Error {}
class UnsupportedMediaType extends Error {}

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
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new PayloadTooLarge();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Sign in to enrol in this course." }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Your session is invalid. Please sign in again." }, 401);

    const parsed = await readBoundedJson(req);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ error: "Invalid course checkout request." }, 400);
    }
    const body = parsed as Record<string, unknown>;
    const courseId = typeof body.course_id === "string" ? body.course_id : "";
    const method = typeof body.payment_method === "string" ? body.payment_method : "jazzcash";
    const referralCode = typeof body.referral_code === "string" ? body.referral_code.trim() : "";
    const campaignCode = typeof body.campaign_code === "string" ? body.campaign_code.trim().toUpperCase() : "";
    if (campaignCode && !/^[A-Z0-9_-]{3,32}$/.test(campaignCode)) return json({ error: "Affiliate campaign code is invalid." }, 400);
    const country = typeof body.country_code === "string" ? body.country_code.toUpperCase() : "PK";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(courseId)) {
      return json({ error: "Choose a valid course first." }, 400);
    }
    if (referralCode && !/^[a-zA-Z0-9_-]{3,64}$/.test(referralCode)) {
      return json({ error: "Referral code is invalid." }, 400);
    }
    if (country !== "PK") {
      return json({ error: "Course checkout is currently configured for Pakistan. Contact MÉZORIA for international enrolment." }, 400);
    }

    const admin = createClient(url, service);
    let affiliate: any = null;
    let affiliateCampaign: any = null;
    const visitorId = typeof body.visitor_id === "string" ? body.visitor_id.trim() : "";
    if (referralCode && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId)) {
      const { data: found, error: affiliateError } = await admin.from("affiliates")
        .select("id,user_id,referral_code,commission_rate,status")
        .eq("referral_code", referralCode).eq("status", "approved").maybeSingle();
      if (affiliateError) return json({ error: "Could not verify referral code. Please retry." }, 503);
      if (found && found.user_id !== user.id) {
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(visitorId));
        const visitorHash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
        const { data: attribution, error: attributionError } = await admin.from("affiliate_referral_sessions")
          .select("campaign_id,campaign_code,campaign_rate,campaign_eligible_types")
          .eq("affiliate_id", found.id).eq("visitor_hash", visitorHash)
          .gt("expires_at", new Date().toISOString()).maybeSingle();
        if (attributionError) return json({ error: "Referral attribution could not be verified." }, 503);
        if (attribution) {
          affiliate = found;
          if (attribution.campaign_id) affiliateCampaign = {
            id: attribution.campaign_id, campaign_code: attribution.campaign_code,
            commission_rate: attribution.campaign_rate, eligible_product_types: attribution.campaign_eligible_types,
          };
        }
      }
    }

    const [
      { data: course, error: courseError },
      { data: settings, error: settingsError },
      { data: paymentSettings, error: paymentSettingsError },
    ] = await Promise.all([
      admin.from("courses").select("id,title,price,currency,status").eq("id", courseId).maybeSingle(),
      admin.from("site_settings").select("value").eq("key", "currency_settings").maybeSingle(),
      admin.from("site_settings").select("value").eq("key", "payment_settings").maybeSingle(),
    ]);
    if (courseError || !course || course.status !== "published") {
      return json({ error: "This course is not currently available for enrolment." }, 404);
    }
    if (settingsError || paymentSettingsError) {
      return json({ error: "Checkout settings could not be loaded. Please retry." }, 503);
    }

    const pay = paymentSettings?.value || {};
    const allowed = [
      ...(pay.jazzcash_enabled && String(pay.jazzcash || "").trim() ? ["jazzcash"] : []),
      ...(pay.easypaisa_enabled && String(pay.easypaisa || "").trim() ? ["easypaisa"] : []),
      ...(pay.bank_enabled && String(pay.bank_instructions || "").trim() ? ["bank_transfer"] : []),
    ];
    if (!allowed.includes(method)) {
      return json({ error: "This payment method is not enabled or its payment instructions are incomplete. Contact MÉZORIA for current payment instructions." }, 400);
    }

    const rate = Number(settings?.value?.usd_to_pkr_rate || 276.8);
    if (!Number.isFinite(rate) || rate < 1) {
      return json({ error: "Currency conversion is not configured." }, 503);
    }
    let price = Number(course.price || 0);
    const base = String(course.currency || "PKR").toUpperCase();
    if (base === "USD") price *= rate;
    else if (base !== "PKR") return json({ error: "Unsupported course currency." }, 400);
    const total = Math.round(price * 100) / 100;
    if (!Number.isFinite(total) || total <= 0) {
      return json({ error: "Course price is not configured." }, 409);
    }

    const instructionsFor = (paymentMethod: string) => paymentMethod === "jazzcash"
      ? `JazzCash: Send payment to ${String(pay.jazzcash).trim()}. Use order ID as payment reference.`
      : paymentMethod === "bank_transfer"
        ? String(pay.bank_instructions).trim()
        : `Easypaisa: Send payment to ${String(pay.easypaisa).trim()}. Use order ID as payment reference.`;
    const requestedInstructions = instructionsFor(method);

    const { data: checkout, error: checkoutError } = await admin.rpc("create_course_order_atomic", {
      p_checkout_request_id: crypto.randomUUID(),
      p_user_id: user.id,
      p_customer_email: user.email || "",
      p_customer_name: String(user.user_metadata?.full_name || "").trim(),
      p_course_id: course.id,
      p_total: total,
      p_exchange_rate: rate,
      p_payment_provider: method,
      p_metadata: {
        ...(affiliate ? {
          affiliate_id: affiliate.id,
          affiliate_referral_code: affiliate.referral_code,
          affiliate_commission_rate: Number(affiliateCampaign?.commission_rate ?? affiliate.commission_rate ?? 10),
          ...(affiliateCampaign ? { affiliate_campaign_id: affiliateCampaign.id, affiliate_campaign_code: affiliateCampaign.campaign_code, affiliate_campaign_eligible_types: affiliateCampaign.eligible_product_types } : {}),
        } : {}),
        payment_instructions: requestedInstructions,
      },
      p_payment_event_type: "manual_course_payment",
    });

    if (checkoutError || !checkout?.success || !checkout.order_id) {
      const message = checkoutError?.message || "Course order could not be created.";
      if (/already enrolled/i.test(message)) {
        return json({ error: "You are already enrolled in this course. Open My Learning to continue." }, 409);
      }
      if (/price changed/i.test(message)) {
        return json({ error: "The course price changed. Refresh the page and try again." }, 409);
      }
      if (/no longer available/i.test(message)) {
        return json({ error: "This course is no longer available for enrolment." }, 409);
      }
      console.error("Atomic course checkout failed.");
      return json({ error: "Course checkout could not be completed. Please retry." }, 500);
    }

    const actualMethod = String(checkout.payment_method || method);
    if (!allowed.includes(actualMethod)) {
      return json({ error: "Your earlier pending order uses a payment method that is no longer configured. Contact MÉZORIA support before creating another payment." }, 409);
    }
    const instructions = String(checkout.payment_instructions || instructionsFor(actualMethod));
    return json({
      order_id: checkout.order_id,
      total: Number(checkout.total),
      currency: checkout.currency || "PKR",
      payment_instructions: instructions,
      payment_method: actualMethod,
      status: "pending",
      reused_pending: checkout.reused_pending === true || checkout.replayed === true,
    });
  } catch (error) {
    if (error instanceof PayloadTooLarge) {
      return json({ error: "Course checkout request is too large." }, 413);
    }
    if (error instanceof UnsupportedMediaType) {
      return json({ error: "Course checkout must use application/json." }, 415);
    }
    console.error("Course checkout request failed.");
    return json({ error: "Course checkout could not be completed. Please retry." }, 400);
  }
}));
