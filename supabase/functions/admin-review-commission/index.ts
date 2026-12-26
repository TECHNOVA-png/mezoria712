import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";

const headers = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });
const MAX_BODY_BYTES = 4096;

async function readBody(req: Request): Promise<Record<string, unknown> | null> {
  if (!/^application\/json(?:;|$)/i.test(req.headers.get("content-type") || "")) return null;
  if (!req.body) return null;
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new Error("too_large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const parsed: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  return parsed && typeof parsed === "object" && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : null;
}

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ error: "Authentication required." }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) return json({ error: "Affiliate review is not configured." }, 503);

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: auth, error: authError } = await userClient.auth.getUser(token);
    if (authError || !auth.user) return json({ error: "Session is invalid or expired." }, 401);
    const { data: role, error: roleError } = await userClient.from("user_roles")
      .select("role").eq("user_id", auth.user.id).maybeSingle();
    if (roleError) return json({ error: "Could not verify administrator permissions." }, 500);
    if (role?.role !== "admin") return json({ error: "Administrator access required." }, 403);

    let body: Record<string, unknown> | null;
    try {
      body = await readBody(req);
    } catch (error) {
      return json({ error: error instanceof Error && error.message === "too_large"
        ? "Request is too large." : "A valid JSON request is required." }, 400);
    }
    if (!body) return json({ error: "A JSON object is required." }, 400);
    const commissionId = body.commission_id;
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    if (body.action === "reverse" && (reason.length < 10 || reason.length > 500)) {
      return json({ error: "Provide a partner-visible reversal reason between 10 and 500 characters." }, 400);
    }
    const action = body.action;
    if (typeof commissionId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(commissionId) ||
        (action !== "approve" && action !== "reverse")) {
      return json({ error: "A valid commission_id and approve/reverse action are required." }, 400);
    }

    const admin = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: commission, error: lookupError } = await admin.from("affiliate_commissions")
      .select("id,affiliate_id,status,amount,currency,available_at").eq("id", commissionId).maybeSingle();
    if (lookupError) return json({ error: "Commission could not be loaded." }, 500);
    if (!commission) return json({ error: "Commission not found." }, 404);
    if (action === "approve" && commission.status !== "pending") {
      return json({ error: "Only pending commissions can be approved." }, 409);
    }
    if (action === "reverse" && !["pending", "approved"].includes(commission.status)) {
      return json({ error: "Only pending or approved, unpaid commissions can be reversed." }, 409);
    }
    if (action === "reverse" && commission.status === "approved") {
      const { data: reservations, error: reservationError } = await admin.from("affiliate_payout_commissions")
        .select("payout_id").eq("commission_id", commissionId).limit(1);
      if (reservationError) return json({ error: "This commission's exact payout reservation could not be verified; reversal is blocked." }, 503);
      if (reservations?.length) return json({ error: "This commission is reserved by a payout batch. Reject/reconcile that exact payout before reversing the commission." }, 409);
    }

    if (action === "reverse") {
      const { data: reversed, error: reversalError } = await admin.rpc("admin_reverse_affiliate_commission", {
        p_commission_id: commissionId,
        p_admin_user_id: auth.user.id,
        p_reason: reason,
      });
      if (reversalError) {
        if (reversalError.code === "P0001") return json({ error: "This commission is reserved by a payout or is no longer reversible. Reconcile the payout and refresh the records." }, 409);
        if (reversalError.code === "P0002") return json({ error: "Commission not found. Refresh the records." }, 404);
        if (reversalError.code === "42501") return json({ error: "Administrator access required." }, 403);
        return json({ error: "Commission reversal could not be completed atomically." }, 500);
      }
      if (!reversed?.id || reversed.status !== "reversed") return json({ error: "Commission reversal returned an invalid result. Refresh the records." }, 500);
      return json({ success: true, commission: { id: reversed.id, status: reversed.status, amount: reversed.amount, currency: reversed.currency }, message: "Commission reversed. No money was transferred." });
    }

    // Approval remains compare-and-set; reversal uses the serialized database RPC above.
    const nextStatus = "approved";
    const { data: updated, error: updateError } = await admin.from("affiliate_commissions")
      .update({ status: nextStatus, reviewed_by: auth.user.id, reviewed_at: new Date().toISOString(), partner_visible_reason: action === "reverse" ? reason : null })
      .eq("id", commissionId)
      .eq("status", commission.status)
      .select("id,status,amount,currency")
      .maybeSingle();
    if (updateError) return json({ error: "Commission status could not be updated." }, 500);
    if (!updated) return json({ error: "Commission was already reviewed. Refresh the records." }, 409);

    return json({
      success: true,
      commission: updated,
      message: action === "approve"
        ? "Commission approved. It remains on the 14-day hold and becomes payout-eligible only after its availability date."
        : "Pending commission reversed. No money was transferred.",
    });
  } catch (error) {
    console.error("Affiliate commission review failed:", error);
    return json({ error: "Commission review could not be completed." }, 500);
  }
}));
