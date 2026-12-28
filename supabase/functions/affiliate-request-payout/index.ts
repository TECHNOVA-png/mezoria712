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
const MAX_BODY_BYTES = 1024;

async function readBoundedBody(req: Request): Promise<string> {
  const contentType = req.headers.get("content-type") || "";
  if (!/^application\/json(?:;|$)/i.test(contentType)) {
    throw new Error("A JSON request is required.");
  }
  const declaredLength = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    throw new RangeError("Request is too large.");
  }
  if (!req.body) return "";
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
        throw new RangeError("Request is too large.");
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
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const authorization = req.headers.get("authorization") || "";
    const token = authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || "";
    if (!token) return json({ error: "Sign in before requesting a payout." }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    if (!url || !anon) return json({ error: "Payout requests are not configured." }, 503);

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: auth, error: authError } = await userClient.auth.getUser(token);
    if (authError || !auth.user) return json({ error: "Session is invalid or expired." }, 401);

    const raw = await readBoundedBody(req);
    let requestedCurrency = "";
    if (!raw.trim()) return json({ error: "Choose one payout currency." }, 400);
    if (raw.trim()) {
      let body: unknown;
      try {
        body = JSON.parse(raw);
      } catch {
        return json({ error: "A valid empty JSON object is required." }, 400);
      }
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return json({ error: "Choose one payout currency." }, 400);
      }
      const payload = body as Record<string, unknown>;
      if (Object.keys(payload).length !== 1 || typeof payload.currency !== "string" ||
          !/^[A-Z]{3}$/.test(payload.currency)) {
        return json({ error: "Choose a valid three-letter payout currency." }, 400);
      }
      requestedCurrency = payload.currency;
    }

    const { data, error } = await userClient.rpc("request_affiliate_payout", { p_currency: requestedCurrency });
    if (error) {
      const message = error.message || "";
      const safe = message.includes("Approved affiliate") || message.includes("payout method") ||
        message.includes("No approved commission") || message.includes("No commission is currently available") || message.includes("already have a payout request") || message.includes("Choose a valid payout currency")
        ? message
        : "Payout request could not be created. Please refresh and try again.";
      return json({ error: safe }, 400);
    }
    const payout = Array.isArray(data) ? data[0] : data;
    if (!payout?.id) {
      return json({ error: "Payout request returned no confirmation. Refresh your payout history before retrying." }, 500);
    }
    return json({ success: true, payout, message: "Payout request submitted for admin review." }, 201);
  } catch (error) {
    if (error instanceof RangeError) return json({ error: "Request is too large." }, 413);
    if (error instanceof Error && error.message === "A JSON request is required.") {
      return json({ error: error.message }, 415);
    }
    if (error instanceof TypeError) return json({ error: "Request body must be valid UTF-8." }, 400);
    console.error("Affiliate payout request failed:", error);
    return json({ error: "Payout request could not be completed." }, 500);
  }
}));
