-- Optional public product-video object path. The live catalog confirms this
-- column is nullable text with no default or additional check constraint.
alter table public.products
  add column if not exists video_object_path text;
