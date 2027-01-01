-- Private customer downloads are PDFs only. Course assets also support
-- the lesson player, so retain a narrow document/video/audio allowlist.
begin;

update storage.buckets
set allowed_mime_types = array['application/pdf']::text[]
where id = 'product-files';

update storage.buckets
set allowed_mime_types = array[
  'application/pdf',
  'video/mp4',
  'video/webm',
  'audio/mpeg',
  'audio/wav',
  'audio/mp4'
]::text[]
where id = 'course-files';

commit;
