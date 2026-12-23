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
    if (!token) return json({ error: "Sign in to submit a quiz." }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json({ error: "Server configuration is incomplete." }, 503);

    const auth = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user }, error: authError } = await auth.auth.getUser(token);
    if (authError || !user) return json({ error: "Session expired. Sign in again." }, 401);

    const body = await req.json();
    const quizId = String(body.quiz_id ?? "");
    const answers = body.answers;
    if (!uuid.test(quizId)) return json({ error: "Invalid quiz ID." }, 400);
    if (!Array.isArray(answers) || answers.length < 1 || answers.length > 100) {
      return json({ error: "Submit between 1 and 100 quiz answers." }, 400);
    }
    if (answers.some((answer) =>
      !answer || typeof answer !== "object" ||
      !uuid.test(String(answer.question_id ?? "")) ||
      !Number.isSafeInteger(answer.selected_option) ||
      answer.selected_option < 0 || answer.selected_option > 1000
    )) return json({ error: "One or more answers are invalid." }, 400);

    const admin = createClient(url, service);
    const { data, error } = await admin.rpc("submit_course_quiz_for_user", {
      p_user_id: user.id,
      p_quiz_id: quizId,
      p_answers: answers,
    });
    if (error) {
      const message = error.message || "Quiz submission failed.";
      const status = /active course enrolment|sign in required/i.test(message) ? 403
        : /unavailable|not found/i.test(message) ? 404
        : /invalid|answer every|duplicate|graded questions|selected option/i.test(message) ? 400
        : 409;
      return json({ error: message }, status);
    }
    return json(data);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected error." }, 400);
  }
});
