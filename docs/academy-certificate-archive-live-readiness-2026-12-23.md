# Academy certificate archive — live readiness review

Date: 2026-12-23  
Repository branch: `feature/mezoria-chatbot-panels-20261221`  
Reviewed repository head: `ef3a8011`.

This is a read-only production review plus repository-only fixes. No migration, Edge Function deployment, storage change, or production data update was performed.

## Review outcomes

1. **CI:** latest GitHub Actions build verification for `ef3a8011` completed successfully. The two earlier checks for `ca3fce0d` also completed successfully (2/2).
2. **Migration ledger:** live migration history ends at `20261223115730`. The repository contains 12 Academy/payment/support migrations after or around that point which are not recorded in live history. Treat these as pending until each effect is reconciled; do not bulk-push or fabricate ledger entries.
3. **Certificate schema:** live `course_certificates` has the original identity columns, `UNIQUE(enrollment_id)`, unique certificate code, and status check `issued|revoked`. It does not yet have `revoked_at`, `revoked_by`, `certificate_version`, or `reissued_from_certificate_id`. The live table therefore cannot yet support immutable multi-version reissue.
4. **Archive schema:** live `course_certificate_archives` table and `course-certificates` Storage bucket are absent. The existing `course-files` and `payment-proofs` buckets are private; neither is a substitute for the certificate archive.
5. **Archive Edge Function:** `archive-course-certificate` is absent from the live function inventory. The repository archive UI is therefore not production-functional yet and should remain behind the migration/deployment gate.
6. **Archive endpoint regex hardening:** code review found incorrectly double-escaped regular-expression delimiters in the repository archive function. They would fail to recognize normal Bearer and multipart/JSON content-type headers. Fixed the source to use the intended patterns: `/^Bearer\s+/i`, `/^multipart\/form-data(?:;|$)/i`, and `/^application\/json(?:;|$)/i`.
7. **Regression coverage:** security audit now checks those exact header/content-type patterns alongside bounded bodies, field validation, PDF signature, object path, stored size, owner/status checks and 60-second signed URL expiry.
8. **Live verification function compatibility:** inspected the deployed `verify-course-certificate` v4 source. It selects `certificate_code,status,issued_at,user_id,courses(title)` and does not reference `revoked_at`, so the currently deployed function is compatible with the current live certificate schema. The repository version selects `revoked_at`; deploying that repository version before the lifecycle migration adds the column would cause the verification query to fail. Apply and verify the schema prerequisite before deploying the updated verifier. The deployed function has `verify_jwt=false` and performs its own public certificate-code validation; preserve this behavior unless a separately reviewed auth design replaces it.

## Live certificate schema facts

Verified from the linked project's read-only catalog and deployed function source:

- `course_certificate_requests` is unique by enrollment and has statuses pending/approved/rejected.
- `course_certificates` is unique by enrollment and certificate code, with statuses issued/revoked.
- Existing certificate identity columns include id, user_id, course_id, enrollment_id, certificate_code, issued_at, issued_by, status and created_at.
- `course_certificate_events` and `course_certificate_archives` were not present in the selected public-table catalog check.
- The `course-certificates` bucket was not present in Storage bucket inventory.
- The `course-certificates` archive bucket was not present. Existing `course-files` is private with a 100 MiB limit and no MIME allowlist. Existing `payment-proofs` is private with a 10 MiB limit and PNG/JPEG/WEBP/PDF allowlist.
- Deployed `verify-course-certificate` v4 is active, uses service-role access internally, and currently does not select `revoked_at`.

## Required rollout order

Do not enable the archive UI in production until all gates pass:

1. Reconcile all missing migration versions with the full live schema, policies, triggers, grants, indexes, functions and migration ledger. The current divergence includes `20261223110000`, `20261223113000`, `20261223120000`, `20261223123000`, `20261223130000`, `20261223133000`, `20261223150000`, `20261223160000`, `20261223170000`, `20261223180000`, `20261223190000`, and `20261223200000`.
2. Confirm and install the prerequisites for certificate lifecycle audit and versioned reissue. Preserve every existing certificate code and row.
3. Apply `20261223200000_private_certificate_pdf_archive.sql` only after its certificate-table prerequisites are live. Verify private bucket settings, RLS and the absence of browser Storage object policies.
4. Deploy the updated `verify-course-certificate` only after `revoked_at` exists and is verified. Keep its public verification route and self-validation behavior consistent with the deployed configuration.
5. Deploy `archive-course-certificate` after the archive table and bucket exist. The service-role key must remain server-side.
6. Test two distinct learner accounts. Each may upload/download only their own issued credential. Cross-account lookup, revoked certificate access, malformed PDF, oversized body, duplicate fields and invalid token must fail.
7. Verify the returned URL expires after 60 seconds and is not persisted as a permanent/public URL.
8. Only then release the archive UI. Keep direct local PDF generation and print as independent fallbacks.

## Current release decision

**Not ready for production archive release.** The database archive objects and Edge Function are absent live, and the repository's updated verification function depends on a not-yet-live `revoked_at` column. Repository changes are committed for CI validation only. No live migrations, function deployments, or PR merge were performed.
