-- Restrict downloadable private assets to PDF until a separately reviewed
-- format allowlist is needed. Existing product-files objects are all PDFs;
-- course-files currently has no stored objects.
begin;

update storage.buckets
set allowed_mime_types = array['application/pdf']::text[]
where id in ('product-files', 'course-files');

commit;
