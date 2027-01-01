import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MAX_PDF_BYTES = 30 * 1024 * 1024;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FALLBACK_ORIGINS = [
  "https://mezoria712.netlify.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
];

function allowedOrigins(): Set<string> {
  const values = [...FALLBACK_ORIGINS, ...(Deno.env.get("ALLOWED_ORIGINS") || "").split(/[\n,]/)];
  const result = new Set<string>();
  for (const value of values.map((v) => v.trim()).filter(Boolean)) {
    try {
      const parsed = new URL(value);
      const local = parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname);
      if ((parsed.protocol === "https:" || local) && parsed.origin === value) result.add(parsed.origin);
    } catch { /* Ignore invalid origin configuration. */ }
  }
  return result;
}

function response(body: unknown, status = 200, origin?: string): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Vary": "Origin",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  });
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  return new Response(JSON.stringify(body), { status, headers });
}

function clean(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100);
}

async function hasValidSignature(file: File, mime: string): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, 16).arrayBuffer());
  if (mime === "application/pdf") return new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-";
  if (mime === "image/png") return bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v, i) => bytes[i] === v);
  if (mime === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/webp") return bytes.length >= 12 && new TextDecoder().decode(bytes.slice(0,4)) === "RIFF" && new TextDecoder().decode(bytes.slice(8,12)) === "WEBP";
  if (mime === "image/avif") return bytes.length >= 12 && new TextDecoder().decode(bytes.slice(4,12)).includes("ftypavif");
  return false;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin") || undefined;
  const allowed = allowedOrigins();
  if (origin && !allowed.has(origin)) return response({ error: "This website origin is not allowed." }, 403);
  if (req.method === "OPTIONS") return response({ ok: true }, 200, origin);
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405, origin);

  try {
    const declaredLength = Number(req.headers.get("Content-Length") || 0);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_PDF_BYTES + 256 * 1024) {
      return response({ error: "Upload is too large." }, 413, origin);
    }
    const token = req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    if (!token) return response({ error: "Authentication required." }, 401, origin);

    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return response({ error: "Server configuration is incomplete." }, 503, origin);

    const userClient = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user }, error: authError } = await userClient.auth.getUser(token);
    if (authError || !user) return response({ error: "Invalid or expired session." }, 401, origin);

    const admin = createClient(url, service);
    const { data: role, error: roleError } = await admin.from("user_roles").select("role").eq("user_id", user.id).maybeSingle();
    if (roleError) return response({ error: "Could not verify administrator permissions." }, 500, origin);
    if (role?.role !== "admin") return response({ error: "Admin access required." }, 403, origin);

    const form = await req.formData();
    const file = form.get("file");
    const bucket = String(form.get("bucket") || "");
    const kind = String(form.get("kind") || "");
    const slug = clean(String(form.get("slug") || "product")) || "product";
    const productId = String(form.get("product_id") || "");

    if (!(file instanceof File)) return response({ error: "Choose a file to upload." }, 400, origin);
    if (bucket === "product-files") {
      if (kind !== "download") return response({ error: "Private customer files must use download upload mode." }, 400, origin);
      if (file.type !== "application/pdf" || !file.name.toLowerCase().endsWith(".pdf") ||
          file.size < 8 || file.size > MAX_PDF_BYTES || !(await hasValidSignature(file, "application/pdf"))) {
        return response({ error: "Customer downloads must be valid PDF files up to 30 MB." }, 400, origin);
      }
    } else if (bucket === "product-images") {
      if (kind !== "image") return response({ error: "Product images must use image upload mode." }, 400, origin);
      if (!UUID.test(productId)) return response({ error: "A valid product ID is required for gallery images." }, 400, origin);
      if (!["image/png", "image/jpeg", "image/webp", "image/avif"].includes(file.type) ||
          file.size < 16 || file.size > MAX_IMAGE_BYTES || !(await hasValidSignature(file, file.type))) {
        return response({ error: "Gallery images must be valid PNG, JPG, WebP or AVIF files up to 8 MB." }, 400, origin);
      }
    } else {
      return response({ error: "Unsupported storage bucket." }, 400, origin);
    }

    const extension = bucket === "product-files" ? "pdf" :
      file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
    const safeName = clean(file.name.replace(/\.[^.]+$/, "")) || "upload";
    const path = bucket === "product-files"
      ? `admin/${slug}/${crypto.randomUUID()}-${safeName}.${extension}`
      : `${productId}/${crypto.randomUUID()}-${safeName}.${extension}`;

    const { error: uploadError } = await admin.storage.from(bucket).upload(path, file, {
      upsert: false,
      contentType: file.type,
      cacheControl: "3600",
    });
    if (uploadError) {
      console.error("Product asset upload failed:", uploadError.message);
      return response({ error: "Upload failed. Check the file and try again." }, 500, origin);
    }
    const publicUrl = bucket === "product-images" ? admin.storage.from(bucket).getPublicUrl(path).data.publicUrl : null;
    return response({ success: true, bucket, path, public_url: publicUrl, file_name: file.name, size: file.size }, 200, origin);
  } catch (error) {
    console.error("Admin asset upload failed:", error);
    return response({ error: "Unexpected upload error." }, 400, origin);
  }
});
