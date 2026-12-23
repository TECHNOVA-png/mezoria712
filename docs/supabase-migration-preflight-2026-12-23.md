# Supabase migration preflight — 2026-12-23

Read-only audit of repository migrations against the linked Supabase project's migration history and live schema. No migrations or Edge Functions were deployed by this audit.

## CI baseline

- Branch: `feature/mezoria-chatbot-panels-20261221`
- Previous audited baseline: `7181764daca3c63160a559325239f5287287e033`
- The two CI runs for `2e2cf1df` completed successfully.
- Payment-proof signature validation and static security checks completed successfully in CI.
- PR #2 remains draft and unmerged.

## Migration history divergence

The live migration history contains `20261223115730`, while repository migration files `20261223110000` and `20261223113000` are absent from the live migration history. Do not run a blind `supabase db push` or bulk migration apply. Reconcile the ledger against the complete live schema first; decide whether the older versions are safe to apply, require verified history repair, or should be replaced by forward-only migrations. Never mark a version applied without verifying all its effects.

## Live schema and migration observations

| Area | Live state | Rollout note |
|---|---|---|
| Payment proof | Required order/payment/audit columns exist. Exactly one payment row was found per order at audit time. Live `payment-proofs` bucket is private, limited to 10 MiB, and allows PNG/JPEG/WEBP/PDF. | Migration's audit event source must use an allowed live CHECK value. Repository fix classifies the event as `order`, not `customer`. The Edge Function now validates the exact stored object, stored MIME metadata and stored size, then downloads the private object and checks its PNG/JPEG/WEBP/PDF file signature before calling the atomic RPC. |
| Membership lifecycle | Referenced membership and audit columns exist. No memberships currently exist; no overdue active rows. | Expiry RPC and renewal view are absent. |
| AI Tutor quota | `ai_tutor_usage` and `consume_ai_tutor_quota` are absent. | Current live `mezoria-assistant` is version 5 and does not call the quota RPC. Repository source now includes persistent quota calls. Apply the quota migration and verify it before deploying the repository Edge Function; deploying the function first will make requests fail with a quota-service 503. |
| Quiz integrity | Required score fields exist and are NOT NULL. `course_quiz_attempts` had 0 rows at audit time. | Existing live RPC is SECURITY DEFINER and executable only by `postgres` and `service_role`; keep browser roles denied. Existing indexes already cover quiz-attempt and quiz-question lookup prefixes, so the migration no longer creates duplicate indexes under new names. |
| Learner progress summary | All referenced columns in enrollments, courses, lessons, lesson_progress, quizzes, attempts, certificates and certificate requests were found. | View is absent. Current policies limit underlying learner rows to own data and admins. |
| Lesson progress writes | `save_lesson_progress` is absent; direct learner INSERT/UPDATE policies still exist. | Install and test the authenticated RPC before applying the direct-write lockdown migration. |
| Private lesson resources | `course-files` bucket exists and is private, with a 100 MiB file limit and no bucket MIME allowlist. Repo has `lesson-resource-url`; live Edge Function inventory does not include it. | Deploy only after reviewing the source and validating object-key conventions. The function authenticates the learner, checks active enrolment unless preview, rejects external/traversal paths, and signs private course-file objects for 10 minutes. Until deployment, private lesson video/audio/resource links in remote My Learning will fail. |
| Customer service enquiries | `contact_messages.user_id` is absent; one existing contact row was present. | Apply ownership migration only after verifying existing row preservation and trigger/policy behavior. |

### Live Academy security observations

- `submit_course_quiz_for_user(uuid,uuid,jsonb)` is present as SECURITY DEFINER. ACL permits `postgres` and `service_role`; `anon` and `authenticated` cannot execute it. The Edge Function authenticates the caller and derives user identity before invoking the RPC with service role.
- `course_quiz_attempts` has required non-null score columns; existing attempt count was zero at audit time, so the proposed score-bounds check had no existing rows to reject.
- `course_quiz_questions` and `course_quizzes` RLS restrict published quiz reads to active enrolled learners and admin access; answer-key table policy is admin-only.
- `course_certificate_requests` has a unique index on `enrollment_id`; learner insert policy checks active enrollment, all lesson completion and required quiz passes.
- Existing index `course_quiz_attempts_user_idx(user_id, quiz_id, submitted_at DESC)` covers the same lookup as the proposed new attempts index. Existing `course_quiz_questions_quiz_idx(quiz_id, sort_order)` covers the proposed lookup prefix. Duplicate index creation has been removed from the repository migration.

Counts are point-in-time observations, not guarantees about later data.

## Recent repository fixes

- Payment-proof migration now writes an audit source accepted by the live `payment_audit_log_event_source_check`.
- Added a regression assertion for that allowed event source.
- Verified the live `payment-proofs` bucket is private, with a 10 MiB limit and PNG/JPEG/WEBP/PDF allowlist.
- Hardened `submit-payment-proof` to reject unsafe object names and verify the exact stored object has an allowed stored MIME type and a positive size no greater than 10 MiB; added static security regression checks.
- Corrected AI Tutor quota endpoint URL construction in `mezoria-assistant`; the previous regex literal was malformed. It now uses `new URL(supabaseUrl).origin`.
- Added a static security audit check that the AI Tutor function signs a subject hash and calls the persistent quota RPC.
- Removed duplicate Academy quiz indexes from the quiz integrity migration.

## Safe rollout gates

1. Reconcile migration ledger divergence before any apply.
2. Validate payment-proof Edge Function and RPC against live order/payment schema and existing records.
3. Apply and verify membership lifecycle primitives in a controlled window.
4. Apply AI Tutor quota table/RPC and verify service-role-only grants before deploying the repository `mezoria-assistant` function.
5. Apply quiz integrity and learner progress summary only after checking referenced columns, constraints and policies. Preserve the service-role-only quiz RPC grant.
6. Deploy and verify `lesson-resource-url` before relying on remote private lesson playback; upload course assets as exact object keys in private `course-files`.
7. Install `save_lesson_progress`, verify authenticated active-enrolment writes, then remove direct learner writes.
8. Add `contact_messages.user_id` ownership support and test existing contact row preservation.
9. Re-run CI, schema checks, and authenticated end-to-end tests before production release.

**No live database changes or Edge Function deployments were made during this preflight.**
