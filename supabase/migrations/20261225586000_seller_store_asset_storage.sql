-- Public storefront logo assets with tenant-scoped write access.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('seller-store-assets','seller-store-assets',true,2097152,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=true,file_size_limit=2097152,allowed_mime_types=array['image/png','image/jpeg','image/webp'];

drop policy if exists seller_store_assets_public_read on storage.objects;
create policy seller_store_assets_public_read on storage.objects
for select to anon,authenticated using (bucket_id='seller-store-assets');

drop policy if exists seller_store_assets_member_upload on storage.objects;
create policy seller_store_assets_member_upload on storage.objects
for insert to authenticated
with check (
  bucket_id='seller-store-assets'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and exists (
    select 1 from public.seller_store_memberships m
    where m.store_id=((storage.foldername(name))[1])::uuid
      and m.user_id=auth.uid() and m.is_active=true
      and m.role in ('owner','manager','designer')
  )
);

drop policy if exists seller_store_assets_member_delete on storage.objects;
create policy seller_store_assets_member_delete on storage.objects
for delete to authenticated
using (
  bucket_id='seller-store-assets'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and exists (
    select 1 from public.seller_store_memberships m
    where m.store_id=((storage.foldername(name))[1])::uuid
      and m.user_id=auth.uid() and m.is_active=true
      and m.role in ('owner','manager','designer')
  )
);
