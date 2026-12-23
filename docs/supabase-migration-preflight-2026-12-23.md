# Supabase migration preflight — 2026-12-23

Read-only audit of repository migrations against the linked Supabase project's migration history and live schema. No migrations or Edge Functions were deployed by this audit.

## CI baseline

- Branch: `feature/mezoria-chatbot-panels-20261221`
- Latest audited commit before this documentation update: `7181764daca3c63160a559325239f5287287e033`
- Commerce security smoke checks: passed
- Production build: passed
- Both workflow runs for commit `7181764d` completed successfully.
- PR #2 remains draft and unmerged.

## Repository migration files not present in the live migration history

| Version | Migration | Preflight notes |
|---|---|---|
| 20261223110000 | atomic_payment_proof_submission | Required live tables/columns appear present: orders, payments, payment_audit_log. Audit found zero orders without exactly one payment row. Still review Edge Function storage validation and payment state transitions before rollout. |
| 20261223113000 | membership_lifecycle | Live memberships and audit_logs columns match the migration's referenced fields. Expiry RPC and renewal view are absent. |
| 20261223120000 | ai_tutor_persistent_quota | ai_tutor_usage and consume_ai_tutor_quota are absent. |
| 20261223123000 | academy_quiz_integrity | Quiz attempt table has zero rows, so score-bound constraint has no existing violating rows at audit time. Required quiz RPC exists and its execution grant is service-role-only (see below). |
| 20261223130000 | learner_course_progress_summary | learner_course_progress view is absent. Its referenced Academy tables exist in the live schema; verify all column names and RLS semantics again immediately before rollout. |
| 20261223133000 | secure_lesson_progress_rpc | save_lesson_progress is absent. MyLearning depends on this RPC for progress writes. |
| 20261223150000 | customer_service_enquiry_tracking | contact_messages.user_id is absent; the migration adds it and installs ownership trigger/policies. One existing contact message row should be retained and tested after migration. |
| 20261223160000 | lock_down_lesson_progress_writes | Live direct INSERT/UPDATE policies still exist on lesson_progress. Do not apply this lockdown until save_lesson_progress is installed and verified. |

## Critical ordering / deployment warning

The live migration history already contains version `20261223115730`, while repository files `20261223110000` and `20261223113000` are missing remotely. The repository and remote migration histories have therefore diverged. Do not run a blind `supabase db push` or bulk migration apply. First reconcile the migration ledger with the exact live schema and decide whether the two older versions are safe to apply, need migration-history repair, or should be replaced by forward-only migrations. Do not mark versions applied without verifying their complete effects.

## Live observations

- `save_lesson_progress`: absent.
- `consume_ai_tutor_quota`: absent.
- `expire_memberships`: absent.
- `learner_course_progress`: absent.
- `submit_course_quiz_for_user(uuid,uuid,jsonb)`: present; SECURITY DEFINER.
- Exact live ACL for `submit_course_quiz_for_user`: `postgres` and `service_role` have EXECUTE; `anon` and `authenticated` do not. This is the expected least-privilege posture because the `submit-course-quiz` Edge Function authenticates the caller and invokes the RPC using its service-role client. Keep the RPC service-role-only; do not grant it directly to browser clients.
- `course_quiz_attempts`: 0 rows at audit time.
- `lesson_progress`: 0 rows at audit time; direct learner INSERT and UPDATE policies still present.
- `contact_messages`: 1 row at audit time; `user_id` absent.
- `course_certificate_requests`: unique constraint on `enrollment_id` present.
- Orders with other than exactly one payment row: 0 at audit time.

Counts are point-in-time observations, not guarantees about later data.

## Safe rollout gates

1. Reconcile migration ledger divergence before any apply.
2. Validate payment proof Edge Function and RPC against live order/payment schema and existing records.
3. Apply and verify membership and AI Tutor primitives in a controlled window.
4. Apply quiz integrity and learner progress summary only after checking all referenced columns, constraints and policies. Preserve the service-role-only quiz RPC grant.
5. Install `save_lesson_progress`, verify authenticated active-enrolment writes, then remove direct learner writes.
6. Add `contact_messages.user_id` ownership support and test the existing contact row remains intact.
7. Re-run CI, schema checks, and authenticated end-to-end tests before production release.

**No live database changes were made during this preflight.**
