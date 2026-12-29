-- Seller product image gallery: tenant-scoped object paths, strict RPC validation and draft/published snapshots.
-- Product image files are public storefront assets; upload permission remains membership-gated in storage RLS.
create or replace function public.save_seller_store_product(
  p_store_id uuid,
  p_product_id uuid,
  p_product jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_status text;
  v_title text := btrim(coalesce(p_product ->> 'title',''));
  v_slug text := lower(btrim(coalesce(p_product ->> 'slug','')));
  v_sku text := upper(btrim(coalesce(p_product ->> 'sku','')));
  v_description text := coalesce(p_product ->> 'description','');
  v_price numeric;
  v_inventory integer;
  v_currency text := upper(coalesce(p_product ->> 'currency',''));
  v_type text := coalesce(p_product ->> 'product_type','');
  v_saved_id uuid;
  v_payload jsonb;
  v_image_paths jsonb := coalesce(p_product -> 'image_paths', '[]'::jsonb);
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_store_id is null or pg_catalog.jsonb_typeof(p_product) <> 'object' then
    raise exception 'Store and product details are required' using errcode = '22023';
  end if;
  if octet_length(p_product::text) > 32768 then raise exception 'Product draft exceeds 32 KB' using errcode = '22023'; end if;
  if pg_catalog.char_length(v_title) not between 2 and 120 then raise exception 'Product title must contain 2 to 120 characters' using errcode = '22023'; end if;
  if pg_catalog.char_length(v_slug) not between 3 and 80 or v_slug !~ '^[a-z0-9]([a-z0-9-]{1,78}[a-z0-9])?$' then
    raise exception 'Product slug must be 3 to 80 lowercase letters, numbers or hyphens' using errcode = '22023';
  end if;
  if v_sku !~ '^[A-Z0-9][A-Z0-9._-]{1,63}$' then raise exception 'Product SKU must contain 2 to 64 letters, numbers, dots, underscores or hyphens' using errcode = '22023'; end if;
  if pg_catalog.char_length(v_description) > 5000 then raise exception 'Product description must be 5,000 characters or fewer' using errcode = '22023'; end if;
  if coalesce(p_product ->> 'price','') !~ '^[0-9]{1,9}([.][0-9]{1,2})?$' then raise exception 'Enter a valid positive product price' using errcode = '22023'; end if;
  v_price := (p_product ->> 'price')::numeric;
  if v_price <= 0 or v_price > 999999999.99 then raise exception 'Product price is outside the allowed range' using errcode = '22023'; end if;
  if v_currency not in ('PKR','USD') then raise exception 'Supported product currencies are PKR and USD' using errcode = '22023'; end if;
  if v_type not in ('digital','physical') then raise exception 'Product type must be digital or physical' using errcode = '22023'; end if;
  if nullif(p_product ->> 'inventory','') is null then v_inventory := null;
  else
    if (p_product ->> 'inventory') !~ '^(0|[1-9][0-9]{0,8})$' then raise exception 'Inventory must be a non-negative whole number' using errcode = '22023'; end if;
    v_inventory := (p_product ->> 'inventory')::integer;
  end if;

  if pg_catalog.jsonb_typeof(v_image_paths) <> 'array' then raise exception 'Product image paths must be an array' using errcode = '22023'; end if;
  if pg_catalog.jsonb_array_length(v_image_paths) > 8 then raise exception 'A product can have at most 8 images' using errcode = '22023'; end if;
  if pg_catalog.jsonb_array_length(v_image_paths) > 0 and p_product_id is null then
    raise exception 'Save the product draft before attaching images' using errcode = '22023';
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements_text(v_image_paths) as image(path)
    where image.path !~ ('^'||p_store_id::text||'/products/'||p_product_id::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp)$')
  ) then raise exception 'Product image path is outside this product storage namespace' using errcode = '22023'; end if;
  if (select pg_catalog.count(*) from pg_catalog.jsonb_array_elements_text(v_image_paths)) <>
     (select pg_catalog.count(distinct image.path) from pg_catalog.jsonb_array_elements_text(v_image_paths) as image(path)) then
    raise exception 'Duplicate product image paths are not allowed' using errcode = '22023';
  end if;
  if exists (
    select 1
    from pg_catalog.jsonb_array_elements_text(v_image_paths) as image(path)
    where not exists (
      select 1 from storage.objects o
      where o.bucket_id='seller-store-assets'
        and o.name=image.path
        and coalesce(o.metadata->>'size','0') ~ '^[0-9]+$'
        and (o.metadata->>'size')::bigint between 1 and 2097152
        and (
          (image.path ~ '[.]jpg$' and o.metadata->>'mimetype'='image/jpeg')
          or (image.path ~ '[.]png$' and o.metadata->>'mimetype'='image/png')
          or (image.path ~ '[.]webp$' and o.metadata->>'mimetype'='image/webp')
        )
    )
  ) then raise exception 'Every product image must be an existing validated seller asset' using errcode = '22023'; end if;

  select s.status into v_status from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status in ('suspended','archived') then raise exception 'Store not found or unavailable' using errcode = 'P0002'; end if;
  if not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor and m.is_active = true
      and m.role in ('owner','manager','catalog_editor')
  ) then raise exception 'Active catalogue editor access is required' using errcode = '42501'; end if;

  v_payload := pg_catalog.jsonb_build_object(
    'title',v_title,'slug',v_slug,'sku',v_sku,'description',v_description,
    'price',v_price,'currency',v_currency,'product_type',v_type,'inventory',v_inventory,'image_paths',v_image_paths
  );
  if p_product_id is null then
    insert into public.seller_store_products(store_id,draft_data,created_by)
    values(p_store_id,v_payload,v_actor) returning id into v_saved_id;
  else
    update public.seller_store_products
    set draft_data = v_payload,updated_at = pg_catalog.now()
    where id = p_product_id and store_id = p_store_id and status <> 'archived'
    returning id into v_saved_id;
    if v_saved_id is null then raise exception 'Product not found or archived' using errcode = 'P0002'; end if;
  end if;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'product_draft_saved',pg_catalog.jsonb_build_object('product_id',v_saved_id));
  return pg_catalog.jsonb_build_object('success',true,'product_id',v_saved_id);
exception when unique_violation then
  raise exception 'This product URL or SKU is already used in this store' using errcode = '23505';
end;
$$;


revoke all on function public.save_seller_store_product(uuid,uuid,jsonb) from public,anon;
grant execute on function public.save_seller_store_product(uuid,uuid,jsonb) to authenticated;

-- Product image uploads are limited to active catalogue editors, managers and owners.
drop policy if exists seller_store_assets_member_upload on storage.objects;
create policy seller_store_assets_member_upload on storage.objects
for insert to authenticated
with check (
  bucket_id='seller-store-assets'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
  and (
    (
      pg_catalog.cardinality(storage.foldername(name))=1
      and name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp)$'
    )
    or (
      pg_catalog.cardinality(storage.foldername(name))=3
      and (storage.foldername(name))[2]='products'
      and name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/products/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp)$'
      and exists (
        select 1 from public.seller_store_products p
        where p.store_id::text=(storage.foldername(name))[1]
          and p.id::text=(storage.foldername(name))[3]
          and p.status <> 'archived'
      )
    )
  )
  and exists (
    select 1 from public.seller_store_memberships m
    where m.store_id::text=(storage.foldername(name))[1]
      and m.user_id=auth.uid() and m.is_active=true
      and (
        (m.role in ('owner','manager'))
        or (
          m.role='catalog_editor'
          and pg_catalog.cardinality(storage.foldername(name))=3
          and (storage.foldername(name))[2]='products'
          and exists (
            select 1 from public.seller_store_products p
            where p.store_id=m.store_id and p.id::text=(storage.foldername(name))[3]
          )
        )
        or (m.role='designer' and pg_catalog.cardinality(storage.foldername(name))=1)
      )
  )
);

-- Restrict deletes to UUID-named store assets and product assets in the matching store.
drop policy if exists seller_store_assets_member_delete on storage.objects;
create policy seller_store_assets_member_delete on storage.objects
for delete to authenticated
using (
  bucket_id='seller-store-assets'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and (
    (
      pg_catalog.cardinality(storage.foldername(name))=1
      and name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp)$'
    )
    or (
      pg_catalog.cardinality(storage.foldername(name))=3
      and (storage.foldername(name))[2]='products'
      and name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/products/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp)$'
    )
  )
  and exists (
    select 1 from public.seller_store_memberships m
    where m.store_id::text=(storage.foldername(name))[1]
      and m.user_id=auth.uid() and m.is_active=true
      and (
        m.role in ('owner','manager')
        or (
          m.role='catalog_editor'
          and pg_catalog.cardinality(storage.foldername(name))=3
          and (storage.foldername(name))[2]='products'
          and exists (
            select 1 from public.seller_store_products p
            where p.store_id=m.store_id and p.id::text=(storage.foldername(name))[3]
          )
        )
        or (m.role='designer' and pg_catalog.cardinality(storage.foldername(name))=1)
      )
  )
);
