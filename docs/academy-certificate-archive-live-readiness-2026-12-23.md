# Academy certificate archive — live readiness review

Date: 2026-12-23 (refreshed 2026-12-24)  
Repository branch: `feature/mezoria-chatbot-panels-20261221`  
Reviewed repository head at this documentation update: `d0d7c6aa`.

This is a read-only production review plus repository-only fixes. No migration, Edge Function deployment, storage change, or production data update was performed.

## Review outcomes

1. **CI:** latest code build verification for `ef3a8011` completed successfully (2/2). The subsequent documentation-only commit `45ae80e4` did not trigger a workflow run.
2. **Migration ledger (read-only refresh 2026-12-24):** live migration history now includes `20261223190003` (`atomic_payment_proof_submission`). Of the 13 relevant repository migrations reviewed, that payment-proof RPC migration is recorded live and the other 12 remain pending. Do not bulk-push or fabricate ledger entries.
3. **Certificate schema:** live `course_certificates` has the original identity columns, `UNIQUE(enrollment_id)`, unique certificate code, and status check `issued|revoked`. It does not yet have `revoked_at`, `revoked_by`, `certificate_version`, or `reissued_from_certificate_id`. The live table therefore cannot yet support immutable multi-version reissue.
4. **Archive schema:** live `course_certificate_archives` table and `course-certificates` Storage bucket are absent. The existing `course-files` and `payment-proofs` buckets are private; neither is a substitute for the certificate archive.
5. **Archive Edge Function:** `archive-course-certificate` is absent from the live function inventory. The repository archive UI is therefore not production-functional yet and should remain behind the migration/deployment gate.
6. **Archive endpoint regex hardening:** code review found incorrectly double-escaped regular-expression delimiters in the repository archive function. They would fail to recognize normal Bearer and multipart/JSON content-type headers. Fixed the source to use the intended patterns: `/^Bearer\s+/i`, `/^multipart\/form-data(?:;|$)/i`, and `/^application\/json(?:;|$)/i`.
7. **Regression coverage:** security audit now checks those exact header/content-type patterns alongside bounded bodies, field validation, PDF signature, object path, stored size, owner/status checks and 60-second signed URL expiry.
8. **Live verification function compatibility:** inspected the deployed `verify-course-certificate` v4 source. It selects `certificate_code,status,issued_at,user_id,courses(title)` and does not reference `revoked_at`, so the currently deployed function is compatible with the current live certificate schema. The repository version selects `revoked_at`; deploying that repository version before the lifecycle migration adds the column would cause the verification query to fail. Apply and verify the schema prerequisite before deploying the updated verifier. The deployed function has `verify_jwt=false` and performs its own public certificate-code validation; preserve this behavior unless a separately reviewed auth design replaces it.
9. **Live unique-constraint name:** queried `pg_constraint` read-only. The enrollment uniqueness constraint is exactly `course_certificates_enrollment_unique`, matching the name dropped by the versioned reissue migration. The migration does not accidentally leave the original unique constraint in place.

## 2026-12-24 read-only refresh

- Live migration ledger contains 42 versions and includes `20261223190003` (`atomic_payment_proof_submission`). The 12 other branch migrations remain unrecorded and must be reconciled individually.
- `public.submit_payment_proof_atomic(uuid,text,text)` exists. Catalog privilege checks returned `authenticated=true`, `anon=false`, and `service_role=false`; the RPC uses the authenticated user's identity. The deployed payment-proof Edge Function remains v6 and was not changed.
- The live catalog still lacks `expire_memberships`, `consume_ai_tutor_quota`, `save_lesson_progress`, `admin_create_course_quiz_question`, `learner_course_progress`, `course_certificate_events`, `course_certificate_archives`, and the `course-certificates` Storage bucket. The older `admin_review_course_certificate` function already exists but requires the versioned lifecycle migration before it can support the repository reissue flow.
- Read-only data counts: 0 quiz attempts, 0 certificates, 0 lesson-progress rows, 0 enrollments, 0 memberships, and 1 contact message. No customer or production records were inserted, updated, or deleted.
- The current repository CI run for the refreshed branch is still pending/in progress; do not infer a pass from earlier commits.

## Live certificate schema facts

Verified from the linked project's read-only catalog and deployed function source:

- `course_certificate_requests` is unique by enrollment and has statuses pending/approved/rejected.
- `course_certificates` is unique by enrollment and certificate code, with statuses issued/revoked.
- Existing certificate identity columns include id, user_id, course_id, enrollment_id, certificate_code, issued_at, issued_by, status and created_at.
- The exact existing enrollment constraint is `course_certificates_enrollment_unique`; the versioned reissue migration targets this name.
- `course_certificate_events` and `course_certificate_archives` were not present in the selected public-table catalog check.
- The `course-certificates` bucket was not present in Storage bucket inventory.
- Existing `course-files` is private with a 100 MiB limit and no MIME allowlist. Existing `payment-proofs` is private with a 10 MiB limit and PNG/JPEG/WEBP/PDF allowlist.
- Deployed `verify-course-certificate` v4 is active, uses service-role access internally, and currently does not select `revoked_at`.

## Migration dependency review (source inspection)

The 12 pending files were inspected to identify safe relative ordering. The already-recorded payment-proof RPC is included below as a prerequisite reference. This is a source-level dependency map, not approval to apply them:

| Migration | Required dependency / rollout note |
|---|---|
| `20261223190003_atomic_payment_proof_submission` (recorded live) | Existing orders, payments, and payment_audit_log schema; function locks order/payment rows and writes a customer proof-submission audit event. Verify the live definition before deploying its repository Edge Function. |
| `20261223113000_membership_lifecycle` | Existing memberships and audit_logs; expiry RPC is service_role-only. Renewal view is also service_role-only. |
| `20261223120000_ai_tutor_persistent_quota` | Creates its own quota table; service_role-only RPCs. Purge is not scheduled automatically—requires a trusted scheduler. |
| `20261223123000_academy_quiz_integrity` | Requires existing course_quiz_attempts and submit_course_quiz_for_user(uuid,uuid,jsonb); locks that RPC to service_role. |
| `20261223130000_learner_course_progress_summary` | Requires enrollments, courses, lessons, lesson_progress, quiz tables, course_certificates and course_certificate_requests. Security-invoker view preserves base-table RLS. |
| `20261223133000_secure_lesson_progress_rpc` | Requires lessons, active enrollments, and unique lesson_progress(user_id,lesson_id); creates the secure learner write RPC. |
| `20261223150000_customer_service_enquiry_tracking` | Requires contact_messages and its existing insert model; adds account ownership and customer-only reads. Review existing policies before applying because it replaces named policies. |
| `20261223160000_lock_down_lesson_progress_writes` | Must follow and test `20261223133000`; removes direct learner writes after the secure RPC is available. |
| `20261223170000_atomic_admin_quiz_question` | Requires course_quizzes, course_quiz_questions, course_quiz_answer_keys, and private.is_admin(); invoker-security RPC checks admin status. |
| `20261223180000_certificate_lifecycle_audit` | Adds revoked_at/revoked_by and creates append-only certificate event history; must precede the repository verifier that selects revoked_at. |
| `20261223190000_versioned_course_certificate_reissue` | Depends on the lifecycle columns/event table from `20261223180000`; drops the confirmed enrollment unique constraint and adds versioned history. |
| `20261223200000_private_certificate_pdf_archive` | Adds the private bucket and archive table; should follow certificate lifecycle/reissue reconciliation and be tested with the archive Edge Function. |
| `20261223210000_harden_quiz_answer_validation` | Replaces the server-only quiz grading RPC to reject null, malformed, fractional and out-of-range answer selections; deploy the matching migration before relying on the hardened behavior. |

Important sequencing: apply and validate the secure lesson-progress RPC before locking down direct writes; apply certificate lifecycle audit before versioned reissue; apply those certificate prerequisites before deploying the updated verifier. Migration timestamps alone are not sufficient evidence that all dependencies and current live objects are aligned.

## Additional live Academy and payment preflight (read-only)

A second catalog/data review was performed after the dependency map:

- **Quiz attempts:** live `course_quiz_attempts` contains 0 rows; a direct validation query found 0 rows violating the proposed score bounds. The score CHECK in `20261223123000` is therefore currently data-safe, subject to rechecking immediately before application.
- **Quiz submission integration:** live `submit-course-quiz` v1 verifies the bearer token with `auth.getUser(token)`, derives `p_user_id` from that user, and calls the grading RPC through a service-role client. Repository hardening now also requires `application/json`, caps the streamed request body at 64 KiB (not just the declared Content-Length), cancels oversized streams, rejects non-object top-level payloads, and rejects answer indexes above 7 before the RPC. Static security-audit assertions cover the streaming cap and index bounds. The endpoint now maps internal RPC failures to safe client messages, logs only the database error code and mapped status, returns 415 for unsupported content types, and avoids returning parser details. CI now runs `deno check` against this Edge Function using Deno 2. This is compatible with `20261223123000` revoking browser execution and granting service_role. The existing deployed SQL grading RPC accepts a JSON answer object where `selected_option` can be null: its comparison checks do not reject NULL, potentially recording a malformed answer as incorrect. Added `20261223210000_harden_quiz_answer_validation.sql` to reject non-object answers, missing/non-numeric/fractional/negative/out-of-range options before an attempt is stored. Static security-audit assertions cover these cases.
- **Lesson progress:** live `lesson_progress` contains 0 rows. Current learner dashboard source writes progress through `save_lesson_progress` RPC and does not directly upsert/update the table. The admin lesson manager edits `lessons`, not learner progress. This supports the intended `20261223133000` then `20261223160000` sequence; still recheck other custom clients before removing direct grants.
- **Payment proof:** live database has 4 orders and 4 matching payment rows, exactly one payment per order. Three orders are `failed` with `rejected` payments; one is `paid` with an `approved` payment. The atomic RPC allows the rejected failed orders to resubmit and rejects the paid order. The live event-source CHECK permits `order`, matching the new RPC audit event.
- **Payment Edge Function deployment gate:** live `submit-payment-proof` v6 still performs separate order and payment updates (not atomic). Repository source now validates the stored proof and calls `submit_payment_proof_atomic`. The `20261223190003` migration is now recorded in the live ledger and the RPC exists. Re-verify its live definition and run disposable-order integration tests before deploying the repository Edge Function. Do not treat the live v6 endpoint as atomic.
- **Contact enquiries:** live `contact_messages` contains 1 row and currently has no trigger. The ownership migration adds a nullable `user_id` and before-insert trigger; existing row remains unassigned, while future authenticated inserts can be tied to their account. Existing admin read/update/delete policies remain present; the migration adds customer own-row reads.
- **Membership lifecycle:** live `memberships` contains 0 rows, and the referenced `audit_logs` columns exist. The expiry function is service-role-only; no scheduler is created by this migration, so expiry will not run automatically without a trusted scheduled invocation.

These observations do not authorize migration application or Edge Function deployment. Counts and policies can change; rerun preflight against the current live state immediately before any approved rollout.

## Required rollout order

Do not enable the archive UI in production until all gates pass:

1. Reconcile all missing migration versions with the full live schema, policies, triggers, grants, indexes, functions and migration ledger. The current divergence includes `20261223113000`, `20261223120000`, `20261223123000`, `20261223130000`, `20261223133000`, `20261223150000`, `20261223160000`, `20261223170000`, `20261223180000`, `20261223190000`, `20261223200000`, and `20261223210000`.
2. Confirm and install the prerequisites for certificate lifecycle audit and versioned reissue. Preserve every existing certificate code and row.
3. Apply `20261223200000_private_certificate_pdf_archive.sql` only after its certificate-table prerequisites are live. Verify private bucket settings, RLS and the absence of browser Storage object policies.
4. Deploy the updated `verify-course-certificate` only after `revoked_at` exists and is verified. Keep its public verification route and self-validation behavior consistent with the deployed configuration.
5. Deploy `archive-course-certificate` after the archive table and bucket exist. The service-role key must remain server-side.
6. Test two distinct learner accounts. Each may upload/download only their own issued credential. Cross-account lookup, revoked certificate access, malformed PDF, oversized body, duplicate fields and invalid token must fail.
7. Verify the returned URL expires after 60 seconds and is not persisted as a permanent/public URL.
8. Only then release the archive UI. Keep direct local PDF generation and print as independent fallbacks.

## Current release decision

**Not ready for production archive release.** The database archive objects and Edge Function are absent live, and the repository's updated verification function depends on a not-yet-live `revoked_at` column. Repository changes are committed for CI validation only. No live migrations, function deployments, or PR merge were performed.


## Quiz Edge Function validation update

- The client no longer receives raw SQL/RPC error messages. The function logs the RPC error code and mapped status server-side and returns a stable, generic message to the learner.
- Unsupported request media types return HTTP 415; oversized streamed bodies return HTTP 413; malformed JSON and invalid request bodies return a generic HTTP 400 response.
- GitHub Actions now installs Deno 2 and runs `deno check supabase/functions/submit-course-quiz/index.ts` before the existing security smoke checks and production build.
- Static regression assertions cover safe error mapping, content-type rejection, and suppression of parser/database details. These checks do not replace a deployed endpoint integration test.
