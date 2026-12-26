import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";

const headers = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const MAX_BODY_BYTES = 4096;
const METHODS = new Set(["Payoneer", "JazzCash", "Easypaisa", "Bank transfer"]);

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Sign in before updating payout details." }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json({ error: "Payout settings are not configured." }, 503);

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: auth, error: authError } = await userClient.auth.getUser(token);
    if (authError || !auth.user) return json({ error: "Session is invalid or expired." }, 401);

    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return json({ error: "Request is too large." }, 413);
    let body: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
      body = parsed as Record<string, unknown>;
    } catch {
      return json({ error: "A valid JSON object is required." }, 400);
    }

    if (Object.keys(body).some((key) => !["payout_method", "payout_details"].includes(key))) {
      return json({ error: "Only payout method and payout destination details may be updated." }, 400);
    }
    const method = typeof body.payout_method === "string" ? body.payout_method.trim() : "";
    const details = typeof body.payout_details === "string" ? body.payout_details.trim() : "";
    if (!METHODS.has(method)) return json({ error: "Choose a supported payout method." }, 400);
    if (details.length < 4 || details.length > 500) return json({ error: "Enter payout destination details between 4 and 500 characters." }, 400);
    if (/[\\u0000-\\u001f\\u007f]/.test(details)) return json({ error: "Payout destination details cannot contain control characters." }, 400);
    if (/\b(password|passcode|otp|one.?time.?password|pin|cvv|cvc|security.?code|bank.?login)\b/i.test(details)) {
      return json({ error: "Never enter passwords, OTPs, PINs, card security codes or bank login credentials." }, 400);
    }

    const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: affiliate, error: updateError } = await admin.from("affiliates")
      .update({ payout_method: method, payout_details: details, payout_details_updated_at: new Date().toISOString() })
      .eq("user_id", auth.user.id)
      .eq("status", "approved")
      .select("id,status,payout_method,payout_details")
      .maybeSingle();
    if (updateError) return json({ error: "Payout destination could not be saved." }, 500);
    if (!affiliate) return json({ error: "An approved affiliate account is required to set a payout destination." }, 403);
    return json({ success: true, affiliate, message: "Payout destination saved. A payout request will still require the 14-day hold and admin review." });
  } catch (error) {
    console.error("Affiliate payout destination update failed:", error);
    return json({ error: "Payout destination could not be updated." }, 500);
  }
}));
