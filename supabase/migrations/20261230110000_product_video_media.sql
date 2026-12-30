-- Public promotional videos for product detail pages.
alter table public.products
  add column if not exists video_object_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-videos',
  'product-videos',
  true,
  26214400,
  array['video/mp4','video/webm','video/quicktime']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "public view product videos" on storage.objects;
create policy "public view product videos"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'product-videos');

drop policy if exists "admins manage product videos" on storage.objects;
create policy "admins manage product videos"
  on storage.objects for all
  to authenticated
  using (bucket_id = 'product-videos' and private.is_admin())
  with check (bucket_id = 'product-videos' and private.is_admin());
