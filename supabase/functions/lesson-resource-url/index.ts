import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { withCors } from "../_shared/cors.ts";

const cors = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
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
    if (!token) return json({ error: "Sign in to access this lesson." }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !service) return json({ error: "Server configuration is incomplete." }, 503);

    const authClient = createClient(url, anon, {
      global: { headers: { Authorization: `Bearer ${token}` } },
    });
    const { data: { user }, error: authError } = await authClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Session expired. Please sign in again." }, 401);

    const body = await readJsonObject(req);
    const lessonId = String(body.lesson_id ?? "");
    const kind = String(body.kind ?? "");
    if (!uuid.test(lessonId)) return json({ error: "Invalid lesson ID." }, 400);
    if (!["video", "audio", "resource"].includes(kind)) {
      return json({ error: "Choose video, audio, or resource." }, 400);
    }

    const admin = createClient(url, service);
    const { data: lesson, error: lessonError } = await admin
      .from("lessons")
      .select("id, course_id, is_preview, video_url, audio_url, resource_path")
      .eq("id", lessonId)
      .maybeSingle();
    if (lessonError) return json({ error: "Unable to load lesson." }, 500);
    if (!lesson) return json({ error: "Lesson not found." }, 404);

    if (!lesson.is_preview) {
      const { data: enrollment, error: enrollmentError } = await admin
        .from("enrollments")
        .select("id")
        .eq("user_id", user.id)
        .eq("course_id", lesson.course_id)
        .eq("status", "active")
        .maybeSingle();
      if (enrollmentError) return json({ error: "Unable to verify enrollment." }, 500);
      if (!enrollment) return json({ error: "An active course enrollment is required." }, 403);
    }

    const path = kind === "video"
      ? lesson.video_url
      : kind === "audio"
      ? lesson.audio_url
      : lesson.resource_path;

    if (typeof path !== "string" || !path.trim()) {
      return json({ error: "This lesson resource is not available yet." }, 404);
    }
    const objectPath = path.trim();
    // Only issue signed URLs for object keys in the private course-files bucket.
    // External URLs, public URLs, traversal, and bucket-prefixed URLs are rejected.
    if (
      objectPath.length > 1024 ||
      objectPath.startsWith("/") ||
      /^https?:\/\//i.test(objectPath) ||
      objectPath.includes("..") ||
      objectPath.includes("\\") ||
      /[\u0000-\u001f]/.test(objectPath) ||
      objectPath.split("/").some((segment) => !segment || segment === "." || segment === "..") ||
      objectPath.startsWith("course-files/")
    ) {
      return json({ error: "This resource is not stored as a private course file." }, 400);
    }

    const { data: signed, error: signError } = await admin.storage
      .from("course-files")
      .createSignedUrl(objectPath, 300);
    if (signError || !signed?.signedUrl) {
      return json({ error: "Could not create a secure resource link. Check the stored object path." }, 404);
    }

    return json({ url: signed.signedUrl, expires_in: 300, kind });
  } catch (error) {
    if (error instanceof RangeError) return json({ error: "Request body is too large." }, 413);
    if (error instanceof SyntaxError || error instanceof TypeError) return json({ error: "A valid JSON object is required." }, 400);
    console.error("Lesson resource request failed:", error);
    return json({ error: "The lesson resource is temporarily unavailable." }, 500);
  }
}));
