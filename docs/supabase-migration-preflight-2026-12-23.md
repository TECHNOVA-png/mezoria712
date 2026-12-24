# Supabase migration preflight — 2026-12-23

Read-only audit of repository migrations against the linked Supabase project's migration history and live schema. No migrations or Edge Functions were deployed by this audit.

## CI baseline

- Branch: `feature/mezoria-chatbot-panels-20261221`
- Latest audited documentation head before this update: `2cffc3b612652746b26a9aba637685c0fa27935a`.
- Both MÉZORIA build-verification runs for `2cffc3b6` completed successfully.
- Academy learner-view RLS and AI Tutor quota-retention regression changes are included in that successful head.
- PR #2 remains draft and unmerged.

## Migration history divergence

The live migration history ends at `20261223115730`, while repository migration files `20261223110000` (atomic payment-proof RPC) and `20261223113000` (membership lifecycle RPC/view) are absent from the live migration history. These are not merely ledger-only differences: live catalog checks confirm `submit_payment_proof_atomic(uuid,text,text)`, `expire_memberships(timestamptz)` and `memberships_due_for_renewal` are all absent. Do not run a blind `supabase db push` or bulk migration apply. Reconcile the ledger against the complete live schema first; choose a controlled forward-only migration or verified history repair. Never mark a version applied without verifying all its effects.

## Live schema and migration observations

| Area | Live state | Rollout note |
|---|---|---|
| Payment proof | Required order/payment/audit columns exist. Live `payment-proofs` bucket is private, limited to 10 MiB, and allows PNG/JPEG/WEBP/PDF. The live `submit-payment-proof` Edge Function is version 6; the atomic RPC is absent. | **Production blocker:** live v6 directly updates `orders` and `payments` in separate requests, so a partial update is possible. Repository source validates exact object metadata and file signature, then calls `submit_payment_proof_atomic`, but that RPC is not live. Do not deploy repository function until a reconciled migration installs and verifies the RPC. The RPC uses the allowed audit source `order`. |
| Membership lifecycle | Required `memberships` fields (`user_id`, `plan_id`, `status`, `ends_at`, `updated_at`) and `audit_logs` fields exist. Live status CHECK already permits `expired`. | `expire_memberships(timestamptz)` and `memberships_due_for_renewal` are absent. The migration's referenced columns and status value are compatible with the live schema; apply only through the reconciled migration path. |
| AI Tutor quota | `ai_tutor_usage` and `consume_ai_tutor_quota` are absent. `pg_cron`/`pg_net` extensions and `cron.job` relation are absent. | Current live `mezoria-assistant` is version 5 and does not call the quota RPC. Repository source now requires `AI_TUTOR_QUOTA_HMAC_SECRET` (minimum 32 characters), separate from the service-role key, so service-role rotation does not reset quota identity. Migration adds a service-role-only `purge_ai_tutor_usage()` routine that deletes rows older than 90 UTC days. No scheduler is installed; configure a trusted external scheduler/operations invocation before treating retention as automatic. Apply the quota migration, configure both secrets, and verify service-role-only grants before deploying the repository Edge Function. |
| Certificates | Live `admin_review_course_certificate` and `admin_revoke_course_certificate` RPCs explicitly require `private.is_admin()` and execute permission is limited to `authenticated`/`postgres`. Approval locks the pending request, rechecks active enrollment, all lesson completion and all required quiz passes, then issues/approves in one transaction. Unique indexes cover request per enrollment, certificate per enrollment and certificate code. Admin request rows display `reviewed_at` and `reviewed_by`. Pending migration `20261223180000_certificate_lifecycle_audit.sql` adds an immutable event ledger plus `revoked_at`/`revoked_by`; the Admin Certificate Centre reads the latest 50 events. The public verification page distinguishes revoked from unknown certificates and its print stylesheet isolates the credential on A4 landscape. The repository verification Edge Function now returns revocation date and generic public errors; it requires the revocation migration before deployment because the live certificate table does not yet have `revoked_at`. `verify-course-certificate` is currently live on its older implementation; `reapply-course-certificate` is present in the repository but absent from live Edge Function inventory. | Deploy and test the reapply function before enabling rejected-request reapplication in production. Review the admin RPC's conflict behavior before treating re-approval of a previously issued/revoked certificate as a supported reissue workflow. |
| Quiz integrity | Admin question creation now uses pending migration `20261223170000_atomic_admin_quiz_question.sql` to insert each question and its private answer key in one transaction. The live quiz tables have compatible columns and constraints, but this RPC is not installed live. Required score fields exist and are NOT NULL. Live `course_quiz_attempts` has only its primary-key and foreign-key constraints; the score-bounds CHECK from repository migration `20261223123000` is not installed live. The attempt count was 0 at audit time. | Existing live grading RPC is SECURITY DEFINER and executable only by `postgres` and `service_role`; keep browser roles denied. It verifies active enrollment, rejects duplicate/foreign/incomplete answers, validates selected option bounds, grades against the private answer-key table and persists the result. Apply the pending score-bounds migration only through the reconciled migration path. Existing indexes already cover quiz-attempt and quiz-question lookup prefixes, so no duplicate indexes are needed. |
| Learner progress summary | View is absent. All eight underlying relations have RLS enabled and grant SELECT to authenticated; learner policies constrain reads to own enrollment/progress/quiz/certificate records. | `security_invoker=true` preserves those underlying RLS checks. The view is not currently consumed by `MyLearning.tsx`, which continues to load its existing enrollment, progress, certificate and request datasets directly under RLS. Treat the view as an additive reporting/API surface until a separate UI integration is implemented. Live `private.is_admin()` EXECUTE ACL includes authenticated (and anon); the view itself is granted only to authenticated. Install only after migration reconciliation and verify learner/admin result sets with authenticated test accounts. |
| Lesson progress writes | `save_lesson_progress` is absent; direct learner INSERT/UPDATE policies still exist. Live table has `UNIQUE (user_id, lesson_id)` and active-enrollment learner policies. | Install and test the authenticated RPC before applying the direct-write lockdown migration. RPC now allows valid backward seeking while keeping completion monotonic, and clamps playback offsets to at most 24 hours without duration integer overflow. |
| Private lesson resources | `course-files` bucket exists and is private, with a 100 MiB file limit and no bucket MIME allowlist. Repo has `lesson-resource-url`; live Edge Function inventory does not include it. | Deploy only after reviewing the source and validating object-key conventions. The function authenticates the learner, checks active enrolment unless preview, rejects external/traversal paths, and signs private course-file objects for 10 minutes. Until deployment, private lesson video/audio/resource links in remote My Learning will fail. |
| Customer service enquiries | `contact_messages.user_id` is absent; one existing contact row was present. | Apply ownership migration only after verifying existing row preservation and trigger/policy behavior. |

### Live Academy security observations

- `submit_course_quiz_for_user(uuid,uuid,jsonb)` is present as SECURITY DEFINER. ACL permits `postgres` and `service_role`; `anon` and `authenticated` cannot execute it. The Edge Function authenticates the caller and derives user identity before invoking the RPC with service role.
- `course_quiz_attempts` has required non-null score columns, but live catalog inspection found no score-bounds CHECK constraint. Repository migration `20261223123000_academy_quiz_integrity.sql` adds `total_points > 0`, `score_points` within `total_points`, and `score_percent` between 0 and 100; it is not in live migration history and has not been applied. The live attempt count was zero at audit time, so the check had no existing rows to reject.
- Added pending migration `20261223170000_atomic_admin_quiz_question.sql`: the admin RPC validates question/options/correct-option/points, checks `private.is_admin()`, and inserts question plus private answer key atomically. The Admin Quiz Manager now calls this RPC rather than making two separate inserts; the migration must be applied before this frontend change is deployed.
- Re-read the live `submit_course_quiz_for_user` definition: it requires an active enrollment, rejects duplicate answers and questions outside the quiz, validates selected option indexes, requires every quiz question to be answered, grades with the private answer-key table, and records the pass result. Its browser-role EXECUTE denial is already live.
- The live `students_request_own_certificate` INSERT policy matches the learner workflow: it requires the caller's active enrollment, completion of every lesson, and a passing attempt for every published required quiz. The frontend repeats these checks for helpful feedback, but the RLS policy remains the authoritative database enforcement.
- `course_quiz_questions` and `course_quizzes` RLS restrict published quiz reads to active enrolled learners and admin access; answer-key table policy is admin-only.
- `course_certificate_requests` has a unique index on `enrollment_id`; learner insert policy checks active enrollment, all lesson completion and required quiz passes.
- Existing index `course_quiz_attempts_user_idx(user_id, quiz_id, submitted_at DESC)` covers the same lookup as the proposed new attempts index. Existing `course_quiz_questions_quiz_idx(quiz_id, sort_order)` covers the proposed lookup prefix. Duplicate index creation has been removed from the repository migration.
- The learner summary view uses invoker security and a caller-scoped enrollment predicate. Its base relations all have RLS enabled and authenticated SELECT grants. It is not yet the data source for the current My Learning page; this avoids implying the dashboard has switched to the view before that integration is implemented.

Counts are point-in-time observations, not guarantees about later data.

## Versioned certificate reissue migration (repository-only)

- New pending migration `20261223190000_versioned_course_certificate_reissue.sql` adds `certificate_version` and `reissued_from_certificate_id`, retains every existing certificate row/code as version 1, replaces the single-row-per-enrollment uniqueness rule with unique enrollment/version plus one-active-issued-certificate protection, and prevents mutation of an issued credential's identity fields.
- The admin approval RPC now locks the enrollment, rechecks active enrollment, lesson completion and required quiz passes, refuses to issue when an active credential already exists, and inserts a new version linked to the most recent revoked credential. It never updates/revives the revoked row. The certificate event trigger records first issue vs replacement issue and captures version lineage.
- Admin and learner certificate history now display the credential version and replacement lineage. Existing verification codes remain independently verifiable; revoked predecessors stay revoked.
- Rollout dependency: apply and verify `20261223180000_certificate_lifecycle_audit.sql` first, then `20261223190000_versioned_course_certificate_reissue.sql`; verify FK/index creation, old-code preservation, active-only uniqueness, identity immutability, admin-only RPC grants, first issuance, revocation, reissue, and concurrent approvals with a dedicated test enrollment. Only then deploy the updated Admin Certificate Centre / learner dashboard frontend. Do not deploy the verification Edge Function update until both migrations are confirmed live.
- No live database migration or deployment was performed while authoring this change.

## Certificate reissue integrity blocker

- A fresh read of the live `admin_review_course_certificate(uuid,text)` definition found that approval inserts a certificate with `ON CONFLICT (enrollment_id) DO UPDATE`, replacing the existing `certificate_code`, updating `issued_at`, and setting `status='issued'`. Because the same enrollment may already have a revoked credential, approving a pending/reopened request can silently reactivate that row and invalidate the historical code.
- Live schema confirms `UNIQUE (enrollment_id)`, unique `certificate_code`, and status values limited to `issued` / `revoked`. This model cannot retain multiple credential versions for one enrollment.
- **Do not use the current approval RPC as a reissue mechanism.** A safe redesign needs a predecessor/replacement relationship, multiple certificate versions per enrollment, immutable old codes, and an admin-only transactional issue/reissue RPC that rechecks eligibility and records the audit event. Preserve the current uniqueness guard until that complete migration is designed and tested. No live changes were made.

## Learner certificate history and private PDF archive

- `MyLearning.tsx` renders the learner's own `course_certificates` and `course_certificate_requests` rows, scoped to the authenticated user. Issued credentials link to the public verification page; revoked credentials remain visibly invalid and have no download link.
- `certificatePdf.ts` now returns a generated PDF Blob. The public verification page offers direct PDF download and print; authenticated learners additionally see archive controls.
- Pending migration `20261223200000_private_certificate_pdf_archive.sql` creates a private, PDF-only `course-certificates` bucket and `course_certificate_archives` metadata table. Browser roles receive SELECT-only access to their own metadata (plus admin reads); there are deliberately no browser Storage object policies. The service-role Edge Function is the only upload/signing path.
- Repository function `archive-course-certificate` verifies the JWT with Auth, confirms certificate ownership and current `issued` status, checks the PDF signature and 5 MiB limit, stores the object at a deterministic user/certificate path, and returns a five-minute signed download URL. The download action repeats ownership/status checks before signing. No permanent public URL is exposed.
- The archive migration and Edge Function are repository-only and **not live**. Apply the migration through the reconciled migration rollout, then deploy the function, and test two learners against each other's certificate IDs, revoked credentials, malformed PDFs, archive overwrite and signed URL expiry before enabling production UI.
- Safe reissue is handled separately by the pending versioned certificate migration; never overwrite a revoked credential or remove historical lineage.

## Recent repository fixes

- Payment-proof migration now writes an audit source accepted by the live `payment_audit_log_event_source_check`.
- Added a regression assertion for that allowed event source.
- Verified the live `payment-proofs` bucket is private, with a 10 MiB limit and PNG/JPEG/WEBP/PDF allowlist.
- Hardened repository `submit-payment-proof` to reject unsafe object names, verify the exact stored object MIME/size and inspect PNG/JPEG/WEBP/PDF signatures; added static security regression checks. The live Edge Function remains version 6 and has not received these changes.
- Corrected AI Tutor quota endpoint URL construction in `mezoria-assistant`; it now uses `new URL(supabaseUrl).origin`.
- AI Tutor quota RPC rejects an explicitly null reference timestamp before deriving the UTC date.
- AI Tutor quota identity uses a dedicated `AI_TUTOR_QUOTA_HMAC_SECRET` (minimum 32 characters), separate from `SUPABASE_SERVICE_ROLE_KEY`.
- Added service-role-only `purge_ai_tutor_usage()` retention routine; it deletes daily quota rows older than 90 UTC days. Live project has no `pg_cron`/`pg_net` scheduler, so no automatic schedule exists yet.
- Confirmed every underlying relation used by `learner_course_progress` has RLS enabled and authenticated SELECT privileges; learner policies constrain rows to the caller, while admin policies use `private.is_admin()`.
- Lesson progress RPC persists the latest playback position (including backward seeks) while preserving monotonic completion and bounding offsets to 24 hours.
- Removed duplicate Academy quiz indexes from the quiz integrity migration.
- Certificate admin lists now show reviewer identity and review timestamp from the existing request row; new pending migration `20261223180000_certificate_lifecycle_audit.sql` adds an append-only `course_certificate_events` ledger, admin-only reads, database triggers for request/issue/reissue/revocation activity, and `revoked_at`/`revoked_by` metadata. The Admin Certificate Centre now shows the latest 50 events and revocation metadata. These changes are repository-only until the migration is applied; old revocation actors/timestamps cannot be reconstructed. They also show separate request/certificate query errors and avoid presenting stale summary counts or false empty states. The reapply Edge Function authenticates the learner, checks active enrollment, every lesson, every required quiz and updates only a rejected request; it is not deployed live.
- Reconciled Academy learner certificate checks against live RLS: request insertion requires active enrollment, every lesson complete and every published required quiz passed.
- Verified live quiz grading RPC validates full answer coverage, rejects duplicate/foreign questions, checks option bounds and grades using the protected answer-key table. The pending repository score-bounds CHECK is still not live.
- Confirmed `MyLearning.tsx` does not yet query `learner_course_progress`; it retains its existing direct RLS-protected reads until a deliberate UI migration.

## Safe rollout gates

1. Reconcile migration ledger divergence before any apply; do not simply mark versions `20261223110000` or `20261223113000` applied because their functions are absent.
2. Install and verify the atomic payment-proof RPC through a controlled migration path; only then deploy the hardened `submit-payment-proof` Edge Function. Verify order/payment/audit rollback behavior with a test order.
3. Apply and verify membership lifecycle primitives through the same reconciled path; preserve service-role-only execution and renewal-view access.
4. Apply AI Tutor quota table/RPC and verify service-role-only grants; configure `AI_TUTOR_QUOTA_HMAC_SECRET` (at least 32 random characters) alongside the service-role key before deploying the repository `mezoria-assistant` function. Configure a trusted external scheduler to invoke `purge_ai_tutor_usage()` periodically; the current project has no pg_cron scheduler.
5. Apply certificate lifecycle audit (`20261223180000`) after checking trigger execution, admin read RLS, immutable-event trigger behavior and the nullable `revoked_at`/`revoked_by` columns. Verify request submit/reject/reopen, issue/reissue, and revoke events using a test enrollment; pre-migration revoked records will retain null historical actor/time. Only after the migration is live, deploy the repository `verify-course-certificate` update and verify issued, revoked, unknown-code and database-error responses. The public page currently uses browser Print / Save as PDF (not a server-generated signed PDF); verify A4 landscape output on desktop and mobile browsers. Apply quiz integrity, atomic admin quiz-question RPC (`20261223170000`), and learner progress summary only after checking referenced columns, constraints and policies. Deploy the Admin Quiz Manager RPC caller only after verifying the atomic RPC is installed and authenticated admin execution works. The score-bounds CHECK in `20261223123000` is pending live; preserve the already-correct service-role-only quiz RPC grant. Test a passing and failing quiz with an enrolled test account, then verify certificate-request RLS rejects incomplete lessons or required quizzes.
6. Deploy and verify `reapply-course-certificate` before enabling rejected-request reapplication, then test an authenticated learner, a rejected request, and a repeated request race. Confirm admin review remains pending-only and review RPCs stay admin-only. Deploy and verify `lesson-resource-url` before relying on remote private lesson playback; upload course assets as exact object keys in private `course-files`.
7. Install `save_lesson_progress`, verify authenticated active-enrolment writes and backward-seek resume behavior, then remove direct learner writes.
8. Add `contact_messages.user_id` ownership support and test existing contact row preservation.
9. Apply and verify versioned certificate reissue (`20261223190000`) and private PDF archive (`20261223200000`) only after reconciling migration history. Deploy `archive-course-certificate` only after the private bucket/table/RLS are live; test owner/non-owner access, revoked certificates, PDF signature/size checks, archive replacement and five-minute signed URL expiry. Deploy the learner certificate archive UI only after those checks.\n10. Re-run CI, schema checks, and authenticated end-to-end tests before production release.

**No live database changes or Edge Function deployments were made during this preflight.** Live payment-proof submission remains on legacy Edge Function v6 until the atomic RPC is installed and the hardened function is deployed.


## Live read-only refresh — 2026-12-24

This addendum supersedes earlier statements in this document where they describe the atomic payment-proof migration as absent.

### Confirmed live state

- The active Supabase project migration ledger now includes `20261223190003_atomic_payment_proof_submission`.
- Catalog inspection confirms `public.submit_payment_proof_atomic(uuid,text,text)` exists.
- The live `submit-payment-proof` Edge Function is ACTIVE at version 7.
- Function ACL inspection confirms `anon` cannot execute the RPC, `authenticated` can execute it, and `service_role` does not have an explicit grant. The RPC is SECURITY DEFINER, derives identity from `auth.uid()`, locks the customer's order and payment rows, and updates order, payment and audit log in one transaction.
- The earlier production blocker "atomic payment-proof RPC is absent" is therefore resolved in the current live snapshot. The repository frontend/Edge Function still needs authenticated customer testing with disposable orders; no payment was submitted in this read-only refresh.

### Still absent in the live catalog

A read-only catalog check returned NULL for all of the following:

- `public.expire_memberships(timestamptz)` and `public.memberships_due_for_renewal`
- Atomic admin quiz-question RPC
- `public.learner_course_progress`
- `public.save_lesson_progress(...)`
- `public.course_certificate_events`
- `public.course_certificate_archives`
- `public.ai_tutor_usage` and `public.consume_ai_tutor_quota(...)`
- Certificate reapplication RPC

Do not infer that any of these migrations are live from their presence in Git. Continue to compare each migration's complete schema effects and dependencies before rollout.

### Current Supabase advisors (read-only)

- Security advisor: one Auth warning reports leaked-password protection is disabled. Enable it in Auth security settings after checking the user-facing password policy and signup impact.
- Security advisor: four authenticated SECURITY DEFINER functions are flagged. The inspected functions are `admin_adjust_product_stock`, `cancel_unpaid_customer_order`, `request_order_refund`, and `submit_payment_proof_atomic`. All deny `anon`; the stock adjustment function explicitly checks `private.is_admin()`, while the three customer RPCs scope operations to `auth.uid()` and the caller's own order. Treat these as reviewed, guarded RPCs rather than blindly revoking authenticated execution, which would break intended UI flows. Keep their function bodies and grants under review.
- Performance advisor reports 55 unused-index observations. These are informational on a young/low-traffic project; do not drop indexes solely on this snapshot.
- Health advisor returned no lints.

This refresh used only project listing, migration/function inventory, catalog SELECTs and advisor reads. No live migrations, Edge Functions, Auth settings, customer records or payment data were changed.
