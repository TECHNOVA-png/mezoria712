import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";

const cors = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const MAX_BODY_BYTES = 64 * 1024;
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: cors });
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

class PayloadTooLarge extends Error {}
class UnsupportedMediaType extends Error {}

async function readBoundedJson(req: Request): Promise<unknown> {
  const contentType = req.headers.get("Content-Type") || "";
  if (!/^application\/json(?:;|$)/i.test(contentType)) {
    throw new UnsupportedMediaType("Content-Type must be application/json.");
  }

  const declaredLength = Number(req.headers.get("Content-Length") || 0);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_BODY_BYTES) {
    throw new PayloadTooLarge("Request body is too large.");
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
      if (total > MAX_BODY_BYTES) {
        await reader.cancel();
        throw new PayloadTooLarge("Request body is too large.");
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
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
}

Deno.serve(withCors(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const token = req.headers.get("Authorization")?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
    if (!token) return json({ error: "Sign in to submit a quiz." }, 401);
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json({ error: "Server configuration is incomplete." }, 503);

    const auth = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: { user }, error: authError } = await auth.auth.getUser(token);
    if (authError || !user) return json({ error: "Session expired. Sign in again." }, 401);

    const parsed = await readBoundedJson(req);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ error: "Invalid quiz submission." }, 400);
    }
    const body = parsed as Record<string, unknown>;
    if (Object.keys(body).some((key) => key !== "quiz_id" && key !== "answers")) {
      return json({ error: "Unsupported quiz submission fields." }, 400);
    }
    const quizId = String(body.quiz_id ?? "");
    const answers = body.answers;
    if (!uuid.test(quizId)) return json({ error: "Invalid quiz ID." }, 400);
    if (!Array.isArray(answers) || answers.length < 1 || answers.length > 100) {
      return json({ error: "Submit between 1 and 100 quiz answers." }, 400);
    }
    if (answers.some((answer) =>
      !answer || typeof answer !== "object" || Array.isArray(answer) ||
      Object.keys(answer as Record<string, unknown>).some((key) => key !== "question_id" && key !== "selected_option") ||
      !uuid.test(String((answer as Record<string, unknown>).question_id ?? "")) ||
      !Number.isSafeInteger((answer as Record<string, unknown>).selected_option) ||
      Number((answer as Record<string, unknown>).selected_option) < 0 ||
      Number((answer as Record<string, unknown>).selected_option) > 7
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
      const safeMessage = status === 403 ? "You are not eligible to submit this quiz." : status === 404 ? "Quiz not found or unavailable." : status === 400 ? "The quiz submission contains invalid answers." : "Quiz submission could not be completed. Please try again.";
      console.error("Quiz submission RPC failed", { code: error.code, status });
      return json({ error: safeMessage }, status);
    }
    return json(data);
  } catch (error) {
    if (error instanceof PayloadTooLarge) return json({ error: "Request body is too large." }, 413);
    if (error instanceof UnsupportedMediaType) return json({ error: "Send the quiz submission as JSON." }, 415);
    console.error("Quiz submission request failed", error);
    return json({ error: "Invalid quiz submission request." }, 400);
  }
}));
