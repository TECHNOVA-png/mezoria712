import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
function parseAllowedOrigins(raw: string | undefined): Set<string> {
  const origins = new Set<string>();
  for (const entry of (raw || "").split(/[\n,]/).map((value) => value.trim()).filter(Boolean)) {
    try {
      const parsed = new URL(entry);
      const localHttp = parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname);
      if ((parsed.protocol !== "https:" && !localHttp) || parsed.origin !== entry || parsed.username || parsed.password) continue;
      origins.add(parsed.origin);
    } catch { /* Ignore malformed configuration; never widen access. */ }
  }
  return origins;
}
function appendVary(headers: Headers, value: string) {
  const values = (headers.get("Vary") || "").split(",").map((item) => item.trim()).filter(Boolean);
  if (!values.some((item) => item.toLowerCase() === value.toLowerCase())) values.push(value);
  headers.set("Vary", values.join(", "));
}
export function withCors(handler: (request: Request) => Response | Promise<Response>) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get("Origin");
    const allowedOrigins = parseAllowedOrigins(Deno.env.get("ALLOWED_ORIGINS"));
    if (origin && !allowedOrigins.has(origin)) {
      return new Response(JSON.stringify({ error: "This website origin is not allowed." }), {
        status: 403,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Vary": "Origin" },
      });
    }
    const response = await handler(request);
    const headers = new Headers(response.headers);
    headers.delete("Access-Control-Allow-Origin");
    appendVary(headers, "Origin");
    if (origin && allowedOrigins.has(origin)) headers.set("Access-Control-Allow-Origin", origin);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  };
}


const cors = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const clean = (value: unknown, max: number): string | null => {
  if (typeof value !== "string") return null;
  const result = value.trim().slice(0, max);
  return result || null;
};

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!(req.headers.get("content-type") || "").toLowerCase().includes("application/json")) {
    return json({ error: "Content-Type must be application/json." }, 415);
  }

  try {
    // Enforce the limit on the actual body, not only the optional Content-Length header.
    const rawBody = await req.text();
    if (new TextEncoder().encode(rawBody).byteLength > 4096) return json({ error: "Tracking request is too large." }, 413);
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return json({ error: "Affiliate tracking is not configured." }, 503);

    let body: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(rawBody);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "A JSON object is required." }, 400);
      body = parsed as Record<string, unknown>;
    } catch {
      return json({ error: "A valid JSON object is required." }, 400);
    }
    const visitorId = typeof body.visitor_id === "string" ? body.visitor_id.trim() : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitorId)) {
      return json({ error: "A valid anonymous visitor token is required." }, 400);
    }
    const visitorDigest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(visitorId));
    const visitorHash = Array.from(new Uint8Array(visitorDigest), (byte) => byte.toString(16).padStart(2, "0")).join("");
    const referralCode = typeof body.referral_code === "string" ? body.referral_code.trim() : "";
    if (referralCode.length < 3 || referralCode.length > 64 || !/^[a-zA-Z0-9_-]+$/.test(referralCode)) {
      return json({ error: "A valid referral code is required." }, 400);
    }

    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const sourceIp = req.headers.get("cf-connecting-ip")?.trim() || "unknown";
    const ipDigest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(sourceIp));
    const ipKey = "affiliate-click:" + Array.from(new Uint8Array(ipDigest), b => b.toString(16).padStart(2, "0")).join("");
    const { data: allowed, error: limitError } = await admin.schema("private").rpc("consume_edge_rate_limit", {
      p_rate_key: ipKey, p_limit: 40, p_window_seconds: 60,
    });
    if (limitError) return json({ error: "Referral tracking is temporarily unavailable." }, 503);
    if (allowed !== true) return json({ error: "Too many referral requests. Please try again shortly." }, 429);
    const { data: partner, error: partnerError } = await admin
      .from("affiliates")
      .select("id")
      .eq("referral_code", referralCode)
      .eq("status", "approved")
      .maybeSingle();

    if (partnerError) {
      console.error("Affiliate lookup failed:", partnerError.message);
      return json({ error: "Referral tracking is temporarily unavailable." }, 500);
    }
    // Unknown, pending and rejected codes are deliberately not attributed.
    if (!partner) return json({ tracked: false });

    const { data: clickAllowed, error: rateLimitError } = await admin.rpc("allow_affiliate_click", {
      p_affiliate_id: partner.id,
      p_visitor_hash: visitorHash,
    });
    if (rateLimitError) {
      console.error("Affiliate click rate limit failed:", rateLimitError.message);
      return json({ error: "Referral tracking is temporarily unavailable." }, 503);
    }
    if (clickAllowed !== true) return json({ tracked: false, reason: "duplicate_or_rate_limited" });
    const requestedPath = clean(body.landing_path, 500) || "/";
    const landingPath = requestedPath.startsWith("/") && !requestedPath.startsWith("//") && !/[\u0000-\u001f]/.test(requestedPath) ? requestedPath : "/";
    const utmSource = clean(body.utm_source, 120);
    const utmCampaign = clean(body.utm_campaign, 160);
    const campaignCode = (clean(body.campaign_code, 32) || "").toUpperCase();
    let campaignId: string | null = null;
    let campaignSnapshot: any = null;
    if (campaignCode) {
      if (!/^[A-Z0-9_-]{3,32}$/.test(campaignCode)) return json({ error: "Campaign code is invalid." }, 400);
      const { data: campaign, error: campaignError } = await admin.from("affiliate_campaigns")
        .select("id,campaign_code,commission_rate,eligible_product_types").eq("campaign_code", campaignCode).eq("status", "active")
        .lte("starts_at", new Date().toISOString()).or(`ends_at.is.null,ends_at.gt.${new Date().toISOString()}`).maybeSingle();
      if (campaignError) return json({ error: "Campaign could not be verified." }, 503);
      campaignSnapshot = campaign || null;
      campaignId = campaign?.id || null;
    }
    let sessionError: any = null;
    const sessionExpiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    if (campaignSnapshot) {
      // First verified click owns attribution for the full 30-day window.
      // A later campaign click may refresh the window, but must never replace
      // the original campaign/rate snapshot for this visitor and affiliate.
      const { error: insertSessionError } = await admin.from("affiliate_referral_sessions").upsert({
        affiliate_id: partner.id, visitor_hash: visitorHash, campaign_id: campaignId,
        campaign_code: campaignCode, campaign_rate: Number(campaignSnapshot.commission_rate),
        campaign_eligible_types: campaignSnapshot.eligible_product_types,
        first_clicked_at: new Date().toISOString(),
        last_clicked_at: new Date().toISOString(), expires_at: sessionExpiry,
      }, { onConflict: "affiliate_id,visitor_hash", ignoreDuplicates: true });
      sessionError = insertSessionError;
      if (!sessionError) {
        const { error: refreshError } = await admin.from("affiliate_referral_sessions").update({
          last_clicked_at: new Date().toISOString(), expires_at: sessionExpiry,
        }).eq("affiliate_id", partner.id).eq("visitor_hash", visitorHash);
        sessionError = refreshError;
      }
    } else {
      const { data: existingSession, error: lookupSessionError } = await admin.from("affiliate_referral_sessions")
        .select("affiliate_id").eq("affiliate_id", partner.id).eq("visitor_hash", visitorHash).maybeSingle();
      if (lookupSessionError) sessionError = lookupSessionError;
      else if (existingSession) {
        const { error } = await admin.from("affiliate_referral_sessions").update({
          last_clicked_at: new Date().toISOString(), expires_at: sessionExpiry,
        }).eq("affiliate_id", partner.id).eq("visitor_hash", visitorHash);
        sessionError = error;
      } else {
        const { error } = await admin.from("affiliate_referral_sessions").insert({
          affiliate_id: partner.id, visitor_hash: visitorHash, campaign_id: null,
          campaign_code: null, campaign_rate: null, campaign_eligible_types: null,
          last_clicked_at: new Date().toISOString(), expires_at: sessionExpiry,
        });
        sessionError = error;
      }
    }
    if (sessionError) {
      console.error("Affiliate attribution session failed:", sessionError.message);
      return json({ error: "Referral attribution could not be saved." }, 503);
    }
    const { error: insertError } = await admin.from("affiliate_clicks").insert({
      affiliate_id: partner.id,
      campaign_id: campaignId,
      landing_path: landingPath.startsWith("/") ? landingPath : "/",
      utm_source: utmSource,
      utm_campaign: utmCampaign,
    });

    if (insertError) {
      console.error("Affiliate click insert failed:", insertError.message);
      return json({ error: "Referral click could not be recorded." }, 500);
    }
    return json({ tracked: true });
  } catch (error) {
    console.error("Affiliate tracking request failed:", error);
    return json({ error: "Invalid affiliate tracking request." }, 400);
  }
}));
