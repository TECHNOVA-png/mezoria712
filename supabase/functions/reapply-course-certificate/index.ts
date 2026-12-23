import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const token = req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return json({ error: "Sign in to continue." }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json({ error: "Server configuration is incomplete." }, 503);

    const auth = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user }, error: authError } = await auth.auth.getUser(token);
    if (authError || !user) return json({ error: "Session expired. Sign in again." }, 401);

    const body = await req.json();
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
    return json({ error: error instanceof Error ? error.message : "Unexpected error." }, 400);
  }
});
