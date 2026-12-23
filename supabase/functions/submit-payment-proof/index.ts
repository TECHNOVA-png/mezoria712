import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\\s+/i, "");
    if (!token) return json({ error: "Authentication required" }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Invalid session" }, 401);

    const body = await req.json();
    const orderId = body.order_id;
    const proofPath = body.proof_path;
    const reference = String(body.reference || "").trim();
    if (typeof orderId !== "string" || typeof proofPath !== "string" ||
        !proofPath.startsWith(`${user.id}/${orderId}/`)) {
      return json({ error: "Invalid proof path" }, 400);
    }
    if (reference.length < 4 || reference.length > 120) {
      return json({ error: "Enter a valid payment transaction/reference number." }, 400);
    }

    // Service role is used only to verify the private object exists.
    const admin = createClient(url, service);
    const folder = `${user.id}/${orderId}`;
    const { data: files, error: storageError } = await admin.storage
      .from("payment-proofs").list(folder, { limit: 100 });
    const fileName = proofPath.slice(folder.length + 1);
    if (storageError || !fileName || fileName.includes("/") ||
        !files?.some((file: { name: string }) => file.name === fileName)) {
      return json({ error: "Payment proof file was not found in private storage." }, 400);
    }

    // Both order and payment changes, plus audit, commit or roll back together.
    const { data, error } = await userClient.rpc("submit_payment_proof_atomic", {
      p_order_id: orderId,
      p_proof_path: proofPath,
      p_reference: reference,
    });
    if (error) {
      const status = error.code === "28000" ? 401 :
        error.code === "P0002" ? 404 :
        error.code === "22023" ? 400 :
        error.code === "55000" ? 409 : 500;
      return json({ error: error.message || "Could not submit payment proof." }, status);
    }
    return json(data);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected error" }, 400);
  }
});
