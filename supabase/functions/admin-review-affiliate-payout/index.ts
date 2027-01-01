import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const fallbackOrigins = [
  "https://mezoria712.netlify.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];
const configuredOrigins = (Deno.env.get("ALLOWED_ORIGINS") ?? "")
  .split(",").map((value) => value.trim()).filter(Boolean);
const allowedOrigins = new Set([...fallbackOrigins, ...configuredOrigins]);

const corsHeaders = (origin: string | null) => {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (origin && allowedOrigins.has(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
};
const json = (body: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders(origin) });

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") {
    if (!origin || !allowedOrigins.has(origin)) return json({ error: "Origin not allowed" }, 403, origin);
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") return json({ error: "POST required" }, 405, origin);
  if (origin && !allowedOrigins.has(origin)) return json({ error: "Origin not allowed" }, 403, origin);

  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Login required" }, 401, origin);
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json({ error: "Server configuration unavailable" }, 500, origin);

    const auth = createClient(url, anon, { global: { headers: { Authorization: "Bearer " + token } } });
    const { data: { user }, error: authError } = await auth.auth.getUser(token);
    if (authError || !user) return json({ error: "Invalid session" }, 401, origin);

    const { data: role, error: roleError } = await auth.from("user_roles")
      .select("role").eq("user_id", user.id).maybeSingle();
    if (roleError || role?.role !== "admin") return json({ error: "Admin access required" }, 403, origin);

    const body = await req.json();
    const payoutId = String(body.payout_id ?? "");
    const rawDecision = String(body.decision ?? "");
    const decision = rawDecision === "approve" ? "approved" : rawDecision === "reject" ? "rejected" : rawDecision;
    const note = String(body.admin_note ?? "").slice(0, 1000);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(payoutId) ||
        !["approved", "paid", "rejected"].includes(decision)) {
      return json({ error: "Invalid payout decision" }, 400, origin);
    }

    const db = createClient(url, service);
    if (decision === "rejected") {
      const { data, error } = await db.rpc("reject_affiliate_payout", {
        p_payout_id: payoutId, p_admin_user_id: user.id, p_admin_note: note,
      });
      if (error) {
        const status = /not rejectable|not found/i.test(error.message) ? 409 : 400;
        return json({ error: error.message }, status, origin);
      }
      return json({ success: true, payout: data }, 200, origin);
    }

    if (decision === "approved") {
      const now = new Date().toISOString();
      const { data, error } = await db.from("affiliate_payouts").update({
        status: "approved", reviewed_by: user.id, reviewed_at: now, admin_note: note || null,
      }).eq("id", payoutId).eq("status", "requested").select("*").maybeSingle();
      if (error) return json({ error: error.message }, 409, origin);
      if (!data) return json({ error: "Payout is not awaiting approval or was already reviewed." }, 409, origin);
      return json({ success: true, payout: data }, 200, origin);
    }

    const reference = String(body.payout_reference ?? "").trim();
    if (reference.length < 4 || reference.length > 160) {
      return json({ error: "A valid payout transaction reference (4–160 characters) is required." }, 400, origin);
    }
    const now = new Date().toISOString();
    const { data, error } = await db.from("affiliate_payouts").update({
      status: "paid", payout_reference: reference, paid_at: now,
      reviewed_by: user.id, reviewed_at: now, admin_note: note || null,
    }).eq("id", payoutId).in("status", ["requested", "approved"])
      .select("*").maybeSingle();

    if (error) return json({ error: error.message }, 409, origin);
    if (!data) return json({ error: "Payout was already reviewed or does not exist." }, 409, origin);
    return json({ success: true, payout: data }, 200, origin);
  } catch {
    return json({ error: "Invalid request" }, 400, origin);
  }
});
