import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
function allowedOrigin(origin: string | null) {
  if (!origin) return true;
  return (Deno.env.get("ALLOWED_ORIGINS") || "").split(/[\n,]/).map(v => v.trim()).filter(Boolean).includes(origin);
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (!allowedOrigin(origin)) {
    return new Response(JSON.stringify({ error: "This website origin is not allowed." }), {
      status: 403, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "Vary": "Origin" },
    });
  }
  const response = await (async () => {
    if (req.method === "OPTIONS") return new Response("ok", { headers });
    if (req.method !== "GET") return reply({ error: "Method not allowed" }, 405);
    const code = new URL(req.url).searchParams.get("code")?.trim().toUpperCase() || "";
    if (!/^MZ-CERT-[A-F0-9]{12}$/.test(code)) {
      return reply({ valid: false, status: "not_found", certificate_code: null, message: "Certificate not found." }, 404);
    }
    try {
      const url = Deno.env.get("SUPABASE_URL");
      const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (!url || !key) return reply({ error: "Certificate verification is temporarily unavailable." }, 503);
      const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      // Public verification returns certificate facts only, never student profile data.
      const { data, error } = await db.from("course_certificates")
        .select("certificate_code,status,issued_at,revoked_at,courses(title)")
        .eq("certificate_code", code).maybeSingle();
      if (error) throw error;
      if (!data) return reply({ valid: false, status: "not_found", certificate_code: code, message: "Certificate not found." }, 404);
      const course = Array.isArray(data.courses) ? data.courses[0] : data.courses;
      const valid = data.status === "issued";
      return reply({
        valid, status: data.status, certificate_code: data.certificate_code,
        course_title: course?.title || "MÉZORIA course", issued_at: data.issued_at,
        revoked_at: data.revoked_at || null,
        message: valid ? "This certificate is valid and was issued by MÉZORIA." : "This certificate has been revoked.",
      });
    } catch (error) {
      console.error("Certificate verification failed:", error);
      return reply({ error: "Certificate verification is temporarily unavailable." }, 500);
    }
  })();
  const out = new Headers(response.headers);
  out.set("Vary", "Origin");
  if (origin) out.set("Access-Control-Allow-Origin", origin);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: out });
});
