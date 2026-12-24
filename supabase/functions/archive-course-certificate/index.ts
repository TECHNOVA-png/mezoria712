import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";

const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_MULTIPART_BYTES = MAX_PDF_BYTES + 128 * 1024;
const MAX_JSON_BYTES = 16 * 1024;
const SIGNED_URL_TTL_SECONDS = 60;

const headers = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, max-age=0",
  "Pragma": "no-cache",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

async function readBoundedBody(req: Request, maxBytes: number): Promise<Uint8Array> {
  const declaredLength = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new RangeError("Request body is too large.");
  }
  if (!req.body) return new Uint8Array();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw new RangeError("Request body is too large.");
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

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return reply({ error: "Sign in to access your certificate archive." }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) throw new Error("Certificate archive is not configured.");

    const userClient = createClient(url, anon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !authData.user) return reply({ error: "Your session is invalid. Please sign in again." }, 401);
    const user = authData.user;

    const admin = createClient(url, service, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const contentType = req.headers.get("content-type") || "";
    let action = "";
    let certificateCode = "";
    let file: File | null = null;

    if (/^multipart\/form-data(?:;|$)/i.test(contentType)) {
      const bytes = await readBoundedBody(req, MAX_MULTIPART_BYTES);
      const multipartBuffer = new ArrayBuffer(bytes.byteLength);
      new Uint8Array(multipartBuffer).set(bytes);
      const form = await new Response(multipartBuffer, { headers: { "content-type": contentType } }).formData();
      const allowedFields = new Set(["action", "certificate_code", "file"]);
      for (const [key] of form.entries()) {
        if (!allowedFields.has(key)) return reply({ error: "Unsupported form field." }, 400);
      }
      if (form.getAll("action").length > 1 || form.getAll("certificate_code").length > 1 || form.getAll("file").length !== 1) {
        return reply({ error: "The archive upload form is invalid." }, 400);
      }
      action = String(form.get("action") || "archive");
      certificateCode = String(form.get("certificate_code") || "").trim().toUpperCase();
      const candidate = form.get("file");
      if (candidate instanceof File) file = candidate;
    } else if (/^application\/json(?:;|$)/i.test(contentType)) {
      const bytes = await readBoundedBody(req, MAX_JSON_BYTES);
      const body = JSON.parse(new TextDecoder().decode(bytes));
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return reply({ error: "A JSON object is required." }, 400);
      }
      action = String(body.action || "");
      certificateCode = String(body.certificate_code || "").trim().toUpperCase();
    } else {
      return reply({ error: "Use multipart PDF upload or a JSON download request." }, 415);
    }

    if (!/^MZ-CERT-[A-F0-9]{12}$/.test(certificateCode)) {
      return reply({ error: "A valid certificate ID is required." }, 400);
    }
    if (action !== "archive" && action !== "download") {
      return reply({ error: "Unsupported archive action." }, 400);
    }
    if (action === "download" && file) return reply({ error: "A download request cannot include a file." }, 400);

    const { data: certificate, error: certificateError } = await admin
      .from("course_certificates")
      .select("id,user_id,status,certificate_code")
      .eq("certificate_code", certificateCode)
      .eq("user_id", user.id)
      .maybeSingle();

    if (certificateError) throw certificateError;
    if (!certificate) return reply({ error: "This certificate is not available in your account." }, 404);
    if (certificate.status !== "issued") {
      return reply({ error: "Only currently issued certificates can be archived or downloaded." }, 409);
    }

    const storagePath = `${user.id}/${certificate.id}.pdf`;

    if (action === "archive") {
      if (!file || file.type !== "application/pdf" || file.size < 8 || file.size > MAX_PDF_BYTES) {
        return reply({ error: "Upload a valid PDF certificate up to 5 MB." }, 400);
      }
      const signature = new TextDecoder().decode(new Uint8Array(await file.slice(0, 5).arrayBuffer()));
      if (signature !== "%PDF-") return reply({ error: "The uploaded file is not a valid PDF." }, 400);

      // Certificate archives are immutable: never overwrite a previously saved PDF.
      const { data: existingArchive, error: existingArchiveError } = await admin
        .from("course_certificate_archives")
        .select("id")
        .eq("certificate_id", certificate.id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (existingArchiveError) throw existingArchiveError;
      if (existingArchive) {
        return reply({ error: "A PDF is already archived for this certificate." }, 409);
      }

      const { error: uploadError } = await admin.storage
        .from("course-certificates")
        .upload(storagePath, file, {
          contentType: "application/pdf",
          upsert: false,
          cacheControl: "60",
        });
      if (uploadError) throw uploadError;

      const { error: archiveError } = await admin.from("course_certificate_archives").insert({
        certificate_id: certificate.id,
        user_id: user.id,
        storage_path: storagePath,
        file_size_bytes: file.size,
      });

      if (archiveError) {
        // Roll back the private object if its metadata row cannot be committed.
        const { error: cleanupError } = await admin.storage
          .from("course-certificates")
          .remove([storagePath]);
        if (cleanupError) console.error("Certificate archive rollback failed:", cleanupError);
        throw archiveError;
      }
    }

    const { data: archive, error: archiveLookupError } = await admin
      .from("course_certificate_archives")
      .select("storage_path,file_size_bytes")
      .eq("certificate_id", certificate.id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (archiveLookupError) throw archiveLookupError;
    if (!archive) return reply({ error: "No saved PDF exists for this certificate yet." }, 404);
    if (archive.storage_path !== storagePath || !Number.isSafeInteger(Number(archive.file_size_bytes)) ||
        Number(archive.file_size_bytes) < 1 || Number(archive.file_size_bytes) > MAX_PDF_BYTES) {
      return reply({ error: "The saved certificate archive record is invalid." }, 409);
    }

    const { data: signed, error: signError } = await admin.storage
      .from("course-certificates")
      .createSignedUrl(archive.storage_path, SIGNED_URL_TTL_SECONDS, {
        download: `MEZORIA-Certificate-${certificate.certificate_code}.pdf`,
      });
    if (signError || !signed?.signedUrl) throw signError || new Error("Could not create a secure download link.");

    return reply({
      success: true,
      certificate_code: certificate.certificate_code,
      expires_in: SIGNED_URL_TTL_SECONDS,
      signed_url: signed.signedUrl,
    });
  } catch (error) {
    if (error instanceof RangeError) return reply({ error: "The archive request is too large." }, 413);
    if (error instanceof SyntaxError) return reply({ error: "The download request is malformed." }, 400);
    console.error("Certificate archive request failed:", error);
    return reply({ error: "The certificate archive is temporarily unavailable. Please try again." }, 500);
  }
}));
