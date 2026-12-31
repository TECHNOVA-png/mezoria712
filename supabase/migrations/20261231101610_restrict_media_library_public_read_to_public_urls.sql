-- Keep administrators able to manage and preview all media records, while
-- public visitors can read only media explicitly assigned a public URL.
alter policy "public read media library"
  on public.media_library
  using (
    public_url is not null
    or (select private.is_admin())
  );
