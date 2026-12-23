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

    const body = await req.json();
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
      /[\\u0000-\\u001f]/.test(objectPath) ||
      objectPath.split("/").some((segment) => !segment || segment === "." || segment === "..") ||
      objectPath.startsWith("course-files/")
    ) {
      return json({ error: "This resource is not stored as a private course file." }, 400);
    }

    const { data: signed, error: signError } = await admin.storage
      .from("course-files")
      .createSignedUrl(objectPath, 600);
    if (signError || !signed?.signedUrl) {
      return json({ error: "Could not create a secure resource link. Check the stored object path." }, 404);
    }

    return json({ url: signed.signedUrl, expires_in: 600, kind });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Unexpected error." }, 400);
  }
});
