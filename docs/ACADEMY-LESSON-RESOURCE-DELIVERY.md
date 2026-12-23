# Academy lesson resource delivery

## What this endpoint does

`lesson-resource-url` authenticates the caller, checks the lesson, requires an active enrollment unless the lesson is marked as a preview, and creates a 10-minute signed URL from the private `course-files` bucket.

Accepted request body:

```json
{ "lesson_id": "LESSON_UUID", "kind": "video" }
```

`kind` must be `video`, `audio`, or `resource`. The matching database field is `video_url`, `audio_url`, or `resource_path`. The field must contain a Storage object key inside the `course-files` bucket, not a public URL or external URL. Existing lesson rows were empty when this endpoint was added, so upload-key conventions still need to be followed when adding course content.

## Local run (Windows PowerShell)

Run from the repository root:

```powershell
# Check tools
node --version
npm --version
npx supabase --version
docker --version

# Start local Supabase services (Docker Desktop must be running)
npx supabase start

# Serve only this function locally
npx supabase functions serve lesson-resource-url
```

Keep that terminal open. In a second terminal, start the React/Vite app:

```powershell
npm install
npm run dev
```

Local function URL:
`http://127.0.0.1:54321/functions/v1/lesson-resource-url`

## Frontend invocation

Use the existing authenticated Supabase client (do not put a service-role key in the browser):

```ts
const { data, error } = await supabase.functions.invoke("lesson-resource-url", {
  body: { lesson_id: lessonId, kind: "video" },
});

if (error) throw error;
if (!data?.url) throw new Error("Lesson resource link unavailable");

window.open(data.url, "_blank", "noopener,noreferrer");
```

Change `kind` to `audio` or `resource` for those lesson assets.

## Object-key validation

The endpoint also rejects control characters, empty path segments, dot segments, and keys that incorrectly include the bucket name. Static security checks cover these path rules.

## Important

- This commit adds source code only. It does not deploy the function or change the live Supabase project.
- Do not expose `SUPABASE_SERVICE_ROLE_KEY` in Vite environment variables or frontend code.
- Before production use, confirm that uploaded lesson files are stored in `course-files` and that the corresponding lesson field contains the exact object key returned by Storage upload.
- Preview lessons are currently allowed to request their stored file without enrollment. Keep only genuinely public-preview content marked `is_preview = true`.
- Local Edge Function serving requires Docker. The Vite app alone cannot make the remote endpoint available until the function is deployed.
## My Learning integration

The learner dashboard resolves private lesson media through the signed-link function:

- Private video: `lessons.video_url` contains the Storage object key.
- Private audio: `lessons.audio_url` contains the Storage object key.
- Private PDF/resource: `lessons.resource_path` contains the Storage object key.
- Legacy external resources in `content_url` are rendered as external links only when they begin with `http://` or `https://`.

The dashboard requests a signed URL for each private asset; it does not render the private object key as a public link. The endpoint must be deployed before the remote website can play private course assets. Local development can use the local Supabase function server described above.

## Run the React website from VS Code

The Vite application is inside `mezoria_project` (not the repository root). In the VS Code terminal:

```powershell
cd .\\mezoria_project
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). For a production build check:

```powershell
npm run typecheck
npm run build
```

To run the local Edge Function as well, open a second VS Code terminal at the repository root, ensure Docker Desktop is running, then run:

```powershell
npx supabase start
npx supabase functions serve lesson-resource-url
```
