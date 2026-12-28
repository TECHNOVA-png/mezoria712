# MÉZORIA Academy — Private certificate PDF archive

## Current implementation

The learner-facing certificate verification page can generate a PDF locally and optionally save it to a private Supabase Storage bucket. The archive endpoint is `archive-course-certificate`.

- Bucket: `course-certificates` (private, PDF only, 5 MiB maximum).
- Metadata table: `public.course_certificate_archives`.
- Object key: `<authenticated-user-uuid>/<certificate-uuid>.pdf`.
- The browser has no direct Storage write/read policy for this bucket.
- The Edge Function validates the bearer token with Supabase Auth, then checks certificate ownership and `status = 'issued'` using the service role.
- Uploads require a PDF content type and `%PDF-` signature.
- Multipart and JSON request bodies are bounded before parsing.
- Signed download URLs expire after 60 seconds and responses are marked `no-store`.
- Reissued credentials have their own certificate UUID and therefore their own archive object.

## Production rollout gates

This feature is repository-only until explicitly approved and deployed. Do not deploy the Edge Function before the archive migration has been applied and verified.

1. Reconcile the repository migration history against the live Supabase project. The live history previously ended at `20261223115730`; several repository migrations between that point and the certificate archive were not present in the live history.
2. Review and apply the missing migrations in dependency order using a controlled forward-only rollout. Do not bulk-push unreviewed SQL and do not insert migration-history rows to pretend SQL ran.
3. Apply `20261223180000_certificate_lifecycle_audit.sql`, then `20261223190000_versioned_course_certificate_reissue.sql`, then `20261223200000_private_certificate_pdf_archive.sql`, after validating all prerequisite migrations and live schema state.
4. Verify the bucket is private, the 5 MiB/PDF restrictions are present, the archive table has RLS enabled, and there are no browser-role Storage object policies for this bucket.
5. Deploy `archive-course-certificate` only after the table and bucket exist. Confirm Edge Function secrets are supplied by Supabase and never exposed to the browser.
6. Test as two separate learner accounts: each can archive and download only their own issued certificate; another learner receives no certificate data or signed URL; revoked credentials cannot be archived or downloaded.
7. Test invalid Authorization header values, incomplete or repeated multipart fields, non-PDF bytes, oversized or chunked request bodies, missing archive objects, and signed URL expiry. Confirm all error responses remain non-cacheable.
8. Only after the above checks pass should the learner-facing archive controls be enabled in production. Keep local PDF generation and print as independent fallbacks.

## Operational notes

- The archive is a private convenience copy, not the authoritative certificate register. The database certificate status and public verification endpoint remain authoritative.
- A revoked certificate must not be represented as valid merely because an old PDF object exists. The Edge Function checks current certificate status before issuing a signed URL.
- A signed URL can remain usable until its short expiry if the certificate is revoked immediately after signing. The one-minute TTL limits this exposure; use an authenticated proxy download if immediate revocation of already-issued links becomes a requirement.
- Do not delete archive rows or Storage objects as part of routine certificate reissue. Each version has its own immutable certificate identity.
- No live migration or Edge Function deployment is performed by this repository change.
