import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";

const cors = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BODY_BYTES = 8 * 1024;
async function readJsonObject(req: Request): Promise<Record<string, unknown>> {
  if (!/^application\/json(?:;|$)/i.test(req.headers.get("content-type") || "")) {
    throw new TypeError("A JSON request body is required.");
  }
  const declared = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) throw new RangeError("Request body is too large.");
  if (!req.body) throw new SyntaxError("Request body is empty.");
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
  const parsed: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new SyntaxError("A JSON object is required.");
  }
  return parsed as Record<string, unknown>;
}

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const token = req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    if (!token) return json({ error: "Sign in to continue." }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json({ error: "Server configuration is incomplete." }, 503);

    const auth = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user }, error: authError } = await auth.auth.getUser(token);
    if (authError || !user) return json({ error: "Session expired. Sign in again." }, 401);

    const body = await readJsonObject(req);
    if (Object.keys(body).some((key) => key !== "enrollment_id")) {
      return json({ error: "Only the enrollment ID may be submitted." }, 400);
    }
    const enrollmentId = String(body.enrollment_id ?? "");
    if (!uuid.test(enrollmentId)) return json({ error: "Invalid enrollment ID." }, 400);
    const admin = createClient(url, service);

    const { data: enrollment, error: enrollmentError } = await admin
      .from("enrollments").select("id,course_id")
      .eq("id", enrollmentId).eq("user_id", user.id).eq("status", "active").maybeSingle();
    if (enrollmentError) return json({ error: "Unable to verify course enrollment." }, 500);
    if (!enrollment) return json({ error: "An active course enrollment is required." }, 403);

    const { data: lessons, error: lessonsError } = await admin
      .from("lessons").select("id").eq("course_id", enrollment.course_id);
    if (lessonsError) return json({ error: "Unable to verify lesson completion." }, 500);
    if (!lessons?.length) return json({ error: "This course has no lessons to certify." }, 409);
    const { data: progress, error: progressError } = await admin
      .from("lesson_progress").select("lesson_id,is_completed")
      .eq("user_id", user.id).eq("is_completed", true)
      .in("lesson_id", lessons.map((lesson) => lesson.id));
    if (progressError) return json({ error: "Unable to verify lesson progress." }, 500);
    const completed = new Set((progress || []).map((item) => item.lesson_id));
    if (lessons.some((lesson) => !completed.has(lesson.id))) {
      return json({ error: "Complete every lesson before reapplying." }, 409);
    }

    const { data: quizzes, error: quizzesError } = await admin
      .from("course_quizzes").select("id")
      .eq("course_id", enrollment.course_id).eq("is_published", true).eq("is_required", true);
    if (quizzesError) return json({ error: "Unable to verify required quizzes." }, 500);
    if (quizzes?.length) {
      const { data: attempts, error: attemptsError } = await admin
        .from("course_quiz_attempts").select("quiz_id")
        .eq("user_id", user.id).eq("passed", true)
        .in("quiz_id", quizzes.map((quiz) => quiz.id));
      if (attemptsError) return json({ error: "Unable to verify quiz results." }, 500);
      const passed = new Set((attempts || []).map((attempt) => attempt.quiz_id));
      if (quizzes.some((quiz) => !passed.has(quiz.id))) {
        return json({ error: "Pass every required quiz before reapplying." }, 409);
      }
    }

    const { data: updated, error: updateError } = await admin
      .from("course_certificate_requests")
      .update({ status: "pending", admin_note: null, reviewed_at: null, reviewed_by: null, requested_at: new Date().toISOString() })
      .eq("enrollment_id", enrollment.id).eq("user_id", user.id).eq("status", "rejected")
      .select("course_id,status,requested_at").maybeSingle();
    if (updateError) return json({ error: "Unable to reopen the rejected request." }, 500);
    if (!updated) return json({ error: "No rejected request is available to reapply. Refresh your learning page." }, 409);
    return json({ request: updated });
  } catch (error) {
    if (error instanceof RangeError) return json({ error: "Request body is too large." }, 413);
    if (error instanceof SyntaxError || error instanceof TypeError) return json({ error: "A valid JSON object is required." }, 400);
    console.error("Certificate reapplication failed:", error);
    return json({ error: "Certificate reapplication is temporarily unavailable." }, 500);
  }
}));
