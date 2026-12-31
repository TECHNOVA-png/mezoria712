import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";

const MAX_FILE_BYTES = 2 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 32 * 1024;
const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

class PayloadTooLarge extends Error {}
class UnsupportedMediaType extends Error {}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function readBoundedBody(req: Request): Promise<Uint8Array> {
  const declaredLength = Number(req.headers.get("Content-Length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) {
    throw new PayloadTooLarge();
  }
  if (!req.body) throw new Error("Request body is required.");
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REQUEST_BYTES) {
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
  return bytes;
}

function matchesImageSignature(bytes: Uint8Array, mime: string): boolean {
  if (mime === "image/jpeg") {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === "image/png") {
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    return bytes.length >= signature.length && signature.every((value, index) => bytes[index] === value);
  }
  if (mime === "image/webp") {
    return bytes.length >= 12 &&
      String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
      String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  }
  return false;
}

Deno.serve(withCors(async (req: Request) => {
  const headers = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const contentType = req.headers.get("Content-Type") || "";
    if (!/^multipart\/form-data\s*;/i.test(contentType)) {
      throw new UnsupportedMediaType();
    }

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Authentication required." }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json({ error: "Upload service is not configured." }, 503);

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Invalid session." }, 401);

    const body = await readBoundedBody(req);
    const formHeaders = new Headers(req.headers);
    formHeaders.delete("Content-Length");
    const formBody = new Blob([body.buffer as ArrayBuffer], { type: contentType });
    const form = await new Request(req.url, {
      method: "POST",
      headers: formHeaders,
      body: formBody,
    }).formData();

    const storeId = String(form.get("store_id") || "");
    const productId = String(form.get("product_id") || "");
    const file = form.get("file");
    const isUuid = (value: string) =>
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

    if (!isUuid(storeId) || !isUuid(productId) || !(file instanceof File)) {
      return json({ error: "A valid store, product and image are required." }, 400);
    }
    const extension = MIME_EXTENSIONS[file.type.toLowerCase()];
    if (!extension || file.size < 1 || file.size > MAX_FILE_BYTES) {
      return json({ error: "Use a JPG, PNG or WebP image up to 2 MB." }, 400);
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength !== file.size || !matchesImageSignature(bytes, file.type.toLowerCase())) {
      return json({ error: "The image content does not match its declared file type." }, 400);
    }

    const admin = createClient(url, service);
    const { data: membership, error: membershipError } = await admin
      .from("seller_store_memberships")
      .select("role,is_active")
      .eq("store_id", storeId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (membershipError) {
      console.error("Seller asset membership lookup failed.");
      return json({ error: "Store access could not be verified." }, 500);
    }
    if (!membership?.is_active || !["owner", "manager", "catalog_editor"].includes(membership.role)) {
      return json({ error: "Active catalogue editor access is required." }, 403);
    }

    const { data: store, error: storeError } = await admin
      .from("seller_stores")
      .select("status")
      .eq("id", storeId)
      .maybeSingle();
    if (storeError) return json({ error: "Store access could not be verified." }, 500);
    if (!store || ["suspended", "archived"].includes(store.status)) {
      return json({ error: "This store is not available for uploads." }, 404);
    }

    const { data: product, error: productError } = await admin
      .from("seller_store_products")
      .select("id,status")
      .eq("id", productId)
      .eq("store_id", storeId)
      .maybeSingle();
    if (productError) return json({ error: "Product access could not be verified." }, 500);
    if (!product || product.status === "archived") {
      return json({ error: "Product not found." }, 404);
    }

    const path = `${storeId}/products/${productId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await admin.storage
      .from("seller-store-assets")
      .upload(path, bytes, {
        contentType: file.type.toLowerCase(),
        cacheControl: "3600",
        upsert: false,
      });
    if (uploadError) {
      console.error("Seller asset storage upload failed.");
      return json({ error: "Image upload failed. Please try again." }, 500);
    }

    return json({ success: true, path });
  } catch (error) {
    if (error instanceof PayloadTooLarge) return json({ error: "Image request is too large." }, 413);
    if (error instanceof UnsupportedMediaType) return json({ error: "Upload an image using multipart form data." }, 415);
    console.error("Seller asset upload request failed.");
    return json({ error: "Image upload could not be completed." }, 400);
  }
}));
