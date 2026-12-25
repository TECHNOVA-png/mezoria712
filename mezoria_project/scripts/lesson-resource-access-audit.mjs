import fs from 'node:fs';
import assert from 'node:assert/strict';

const edge = fs.readFileSync(new URL('../../supabase/functions/lesson-resource-url/index.ts', import.meta.url), 'utf8');
const learner = fs.readFileSync(new URL('../src/pages/Dashboard/MyLearning.tsx', import.meta.url), 'utf8');

const checks = [
  ['lesson resource endpoint authenticates the requesting learner', edge.includes('auth.getUser(token)') && edge.includes('if (authError || !user)')],
  ['lesson ID is UUID-validated', edge.includes('if (!uuid.test(lessonId))')],
  ['resource kind is restricted to video, audio or resource', edge.includes('["video", "audio", "resource"].includes(kind)')],
  ['lesson resource path is loaded from the database, never accepted from the caller', edge.includes('.from("lessons")') && edge.includes('.select("id, course_id, is_preview, video_url, audio_url, resource_path")') && !edge.includes('body.object_path')],
  ['non-preview lessons require an active enrollment for the authenticated user', edge.includes('if (!lesson.is_preview)') && edge.includes('.eq("user_id", user.id)') && edge.includes('.eq("course_id", lesson.course_id)') && edge.includes('.eq("status", "active")') && edge.includes('if (!enrollment)')],
  ['preview lessons are the only enrollment-free lesson resources', edge.includes('if (!lesson.is_preview)') && edge.includes('if (!enrollment) return json({ error: "An active course enrollment is required." }, 403)')],
  ['private resource paths reject external URLs and bucket-prefixed paths', edge.includes('/^https?:\\/\\//i.test(objectPath)') && edge.includes('objectPath.startsWith("course-files/")')],
  ['private resource paths reject traversal, empty segments and control characters', edge.includes('objectPath.includes("..")') && edge.includes('objectPath.includes("\\\\")') && edge.includes('segment === ".."') && edge.includes('/[\\u0000-\\u001f]/')],
  ['resource files are signed only from the private course-files bucket', edge.includes('.from("course-files")') && edge.includes('.createSignedUrl(objectPath, 600)')],
  ['only a short-lived signed URL is returned to the learner', edge.includes('expires_in: 600') && edge.includes('return json({ url: signed.signedUrl, expires_in: 600, kind })')],
  ['learner client resolves private resources through the protected Edge Function', learner.includes("functions.invoke('lesson-resource-url'") && learner.includes('body:{lesson_id:lessonId,kind}')]
];

for (const [label, ok] of checks) {
  assert.ok(ok, label);
  console.log('PASS', label);
}
console.log(`Private lesson resource access audit passed: ${checks.length} checks.`);
