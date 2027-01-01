import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";

const cors = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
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
      if (total > MAX_BODY_BYTES) { await reader.cancel(); throw new PayloadTooLarge(); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

async function matchesProofSignature(blob: Blob, mime: string): Promise<boolean> {
  const bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
  if (mime === "image/png") {
    return bytes.length >= 8 &&
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, i) => bytes[i] === value);
  }
  if (mime === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/webp") {
    return bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  }
  if (mime === "application/pdf") return new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-";
  return false;
}

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Authentication required" }, 401);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Invalid session" }, 401);

    const parsed = await readBoundedJson(req);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "Invalid payment proof submission." }, 400);
    const body = parsed as Record<string, unknown>;
    const orderId = body.order_id;
    const proofPath = body.proof_path;
    const reference = typeof body.reference === "string" ? body.reference.trim() : "";
    const isUuid = (value: string) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
    if (typeof orderId !== "string" || !isUuid(orderId) || typeof proofPath !== "string" ||
        !proofPath.startsWith(`${user.id}/${orderId}/`) ||
        proofPath.split("/").length !== 3) {
      return json({ error: "Invalid proof path" }, 400);
    }
    if (reference.length < 4 || reference.length > 120) {
      return json({ error: "Enter a valid payment transaction/reference number." }, 400);
    }

    // Service role is used only to verify the private object exists.
    const admin = createClient(url, service);
    const folder = `${user.id}/${orderId}`;
    const fileName = proofPath.slice(folder.length + 1);
    if (!fileName || fileName.includes("/") || fileName.includes("\\") ||
        fileName === "." || fileName === ".." || /[\u0000-\u001f]/.test(fileName)) {
      return json({ error: "Invalid payment proof file name." }, 400);
    }

    // Search by the exact generated filename so older uploads in this order
    // cannot push a valid proof beyond the first page of the folder listing.
    const { data: files, error: storageError } = await admin.storage
      .from("payment-proofs").list(folder, { limit: 100, search: fileName });
    const storedFile = files?.find((file: {
      id: string | null;
      name: string;
      metadata?: { mimetype?: string; size?: number | string } | null;
    }) => file.id !== null && file.name === fileName);

    const allowedTypes = new Set([
      "image/png",
      "image/jpeg",
      "image/webp",
      "application/pdf",
    ]);
    const storedMime = storedFile?.metadata?.mimetype?.toLowerCase();
    const storedSize = Number(storedFile?.metadata?.size);
    if (storageError || !storedFile || !allowedTypes.has(storedMime || "") ||
        !Number.isFinite(storedSize) || storedSize <= 0 || storedSize > 10 * 1024 * 1024) {
      return json({ error: "Payment proof must be a valid PNG, JPG, WEBP or PDF file up to 10 MB in private storage." }, 400);
    }

    // MIME metadata is supplied during upload, so also inspect the file signature.
    const { data: proofBlob, error: downloadError } = await admin.storage
      .from("payment-proofs").download(proofPath);
    if (downloadError || !proofBlob || proofBlob.size !== storedSize ||
        !await matchesProofSignature(proofBlob, storedMime || "")) {
      return json({ error: "The uploaded file content does not match an accepted payment-proof format." }, 400);
    }

    // Both order and payment changes, plus audit, commit or roll back together.
    const { data, error } = await admin.rpc("submit_payment_proof_atomic", {
      p_order_id: orderId,
      p_proof_path: proofPath,
      p_reference: reference,
      p_user_id: user.id,
    });
    if (error) {
      // A retry may arrive after the first request committed but its HTTP response was lost.
      // The RPC row lock serializes concurrent submissions; re-read committed state before
      // returning a conflict so the customer sees success rather than a false failure.
      if (error.code === "55000") {
        const [{ data: savedOrder }, { data: savedPayment }] = await Promise.all([
          admin.from("orders").select("id,status,metadata").eq("id", orderId).eq("user_id", user.id).maybeSingle(),
          admin.from("payments").select("status").eq("order_id", orderId).maybeSingle(),
        ]);
        const savedProofPath = typeof savedOrder?.metadata?.payment_proof_path === "string"
          ? savedOrder.metadata.payment_proof_path : "";
        if (savedOrder?.status === "pending" && savedPayment?.status === "proof_submitted" && savedProofPath) {
          if (savedProofPath !== proofPath) {
            const { error: cleanupError } = await admin.storage.from("payment-proofs").remove([proofPath]);
            if (cleanupError) console.warn("Could not remove duplicate retry proof upload.");
          }
          return json({ success: true, already_submitted: true, order_id: orderId, status: "proof_submitted" });
        }
      }
      const status = error.code === "28000" ? 401 :
        error.code === "P0002" ? 404 :
        error.code === "22023" ? 400 :
        error.code === "55000" ? 409 : 500;
      const safeMessage = status === 401 ? "Your session has expired. Sign in again." : status === 404 ? "Order not found." : status === 400 ? "Payment proof details are invalid." : status === 409 ? "This order cannot accept another payment proof." : "Payment proof could not be submitted. Please try again.";
      console.error("Payment proof RPC failed", { code: error.code, status });
      return json({ error: safeMessage }, status);
    }
    return json(data);
  } catch (error) {
    if (error instanceof PayloadTooLarge) return json({ error: "Request body is too large." }, 413);
    if (error instanceof UnsupportedMediaType) return json({ error: "Send the payment proof details as JSON." }, 415);
    console.error("Payment proof request failed.");
    return json({ error: "Invalid payment proof submission." }, 400);
  }
}));
