import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";

const headers = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store, max-age=0",
  "Pragma": "no-cache",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
};

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "GET") return reply({ error: "Method not allowed" }, 405);

  const code = new URL(req.url).searchParams.get("code")?.trim().toUpperCase() || "";
  if (!/^MZ-CERT-[A-F0-9]{12}$/.test(code)) {
    return reply({
      valid: false,
      status: "not_found",
      certificate_code: code,
      message: "Certificate not found.",
    }, 404);
  }

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !key) throw new Error("Certificate verification service is not configured.");

    const db = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await db.from("course_certificates")
      .select("certificate_code,status,issued_at,revoked_at,user_id,courses(title)")
      .eq("certificate_code", code)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      return reply({
        valid: false, status: "not_found", certificate_code: code,
        message: "Certificate not found.",
      }, 404);
    }

    const course = Array.isArray(data.courses) ? data.courses[0] : data.courses;
    const { data: profile, error: profileError } = await db.from("profiles")
      .select("full_name").eq("id", data.user_id).maybeSingle();
    if (profileError) throw profileError;

    const valid = data.status === "issued";
    return reply({
      valid,
      status: data.status,
      certificate_code: data.certificate_code,
      course_title: course?.title || "MÉZORIA course",
      student_name: profile?.full_name || "MÉZORIA Learner",
      issued_at: data.issued_at,
      revoked_at: data.revoked_at || null,
      message: valid
        ? "This certificate is valid and was issued by MÉZORIA."
        : "This certificate has been revoked.",
    });
  } catch (error) {
    console.error("Certificate verification failed:", error);
    return reply({ error: "Certificate verification is temporarily unavailable." }, 500);
  }
}));
