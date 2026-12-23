import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\\s+/i, "");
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

    if (contentType.toLowerCase().includes("multipart/form-data")) {
      const form = await req.formData();
      action = String(form.get("action") || "archive");
      certificateCode = String(form.get("certificate_code") || "").trim().toUpperCase();
      const candidate = form.get("file");
      if (candidate instanceof File) file = candidate;
    } else {
      const body = await req.json();
      action = String(body?.action || "");
      certificateCode = String(body?.certificate_code || "").trim().toUpperCase();
    }

    if (!/^MZ-CERT-[A-F0-9]{12}$/.test(certificateCode)) {
      return reply({ error: "A valid certificate ID is required." }, 400);
    }
    if (action !== "archive" && action !== "download") {
      return reply({ error: "Unsupported archive action." }, 400);
    }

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
      if (!file || file.type !== "application/pdf" || file.size < 8 || file.size > 5 * 1024 * 1024) {
        return reply({ error: "Upload a valid PDF certificate up to 5 MB." }, 400);
      }
      const signature = new TextDecoder().decode(new Uint8Array(await file.slice(0, 5).arrayBuffer()));
      if (signature !== "%PDF-") return reply({ error: "The uploaded file is not a valid PDF." }, 400);

      const { error: uploadError } = await admin.storage
        .from("course-certificates")
        .upload(storagePath, file, {
          contentType: "application/pdf",
          upsert: true,
          cacheControl: "300",
        });
      if (uploadError) throw uploadError;

      const { error: archiveError } = await admin.from("course_certificate_archives").upsert({
        certificate_id: certificate.id,
        user_id: user.id,
        storage_path: storagePath,
        file_size_bytes: file.size,
        updated_at: new Date().toISOString(),
      }, { onConflict: "certificate_id" });

      if (archiveError) {
        await admin.storage.from("course-certificates").remove([storagePath]);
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

    const { data: signed, error: signError } = await admin.storage
      .from("course-certificates")
      .createSignedUrl(archive.storage_path, 300, {
        download: `MEZORIA-Certificate-${certificate.certificate_code}.pdf`,
      });
    if (signError || !signed?.signedUrl) throw signError || new Error("Could not create a secure download link.");

    return reply({
      success: true,
      certificate_code: certificate.certificate_code,
      expires_in: 300,
      signed_url: signed.signedUrl,
    });
  } catch (error) {
    console.error("Certificate archive request failed:", error);
    return reply({ error: "The certificate archive is temporarily unavailable. Please try again." }, 500);
  }
});
