-- Keep seller supplier, source and cost details outside the API-exposed catalogue JSON.
create table if not exists private.seller_store_product_private_data (
  product_id uuid primary key references public.seller_store_products(id) on delete cascade,
  store_id uuid not null references public.seller_stores(id) on delete cascade,
  source_type text not null default 'own' check (source_type in ('own','resell','dropship')),
  supplier_id uuid references public.seller_store_suppliers(id) on delete set null,
  supplier_product_url text,
  cost_price numeric(11,2) check (cost_price is null or cost_price >= 0),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default pg_catalog.now()
);
create index if not exists seller_store_product_private_data_store_idx
  on private.seller_store_product_private_data(store_id);
alter table private.seller_store_product_private_data enable row level security;
revoke all on table private.seller_store_product_private_data from public, anon, authenticated;

-- Backfill any existing draft-only private fields before removing them from public JSON.
insert into private.seller_store_product_private_data
  (product_id,store_id,source_type,supplier_id,supplier_product_url,cost_price,updated_by,updated_at)
select
  p.id,
  p.store_id,
  case when p.draft_data->>'source_type' in ('own','resell','dropship') then p.draft_data->>'source_type' else 'own' end,
  case when coalesce(p.draft_data->>'supplier_id','') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (p.draft_data->>'supplier_id')::uuid else null end,
  nullif(p.draft_data->>'supplier_product_url',''),
  case when coalesce(p.draft_data->>'cost_price','') ~ '^[0-9]{1,9}([.][0-9]{1,2})?$' then (p.draft_data->>'cost_price')::numeric else null end,
  p.created_by,
  coalesce(p.updated_at,pg_catalog.now())
from public.seller_store_products p
where p.draft_data ?| array['source_type','supplier_id','supplier_product_url','cost_price']
on conflict (product_id) do nothing;

update public.seller_store_products
set draft_data = coalesce(draft_data,'{}'::jsonb) - array['source_type','supplier_id','supplier_product_url','cost_price']::text[],
    published_data = case when published_data is null then null else published_data - array['source_type','supplier_id','supplier_product_url','cost_price']::text[] end
where coalesce(draft_data,'{}'::jsonb) ?| array['source_type','supplier_id','supplier_product_url','cost_price']
   or coalesce(published_data,'{}'::jsonb) ?| array['source_type','supplier_id','supplier_product_url','cost_price'];

drop policy if exists "Store members read their catalogue" on public.seller_store_products;
create policy "Owners and managers read raw seller catalogue"
  on public.seller_store_products for select to authenticated
  using (
    (select private.is_admin())
    or exists (
      select 1 from public.seller_store_memberships m
      where m.store_id = seller_store_products.store_id
        and m.user_id = (select auth.uid())
        and m.is_active = true
        and m.role in ('owner','manager')
    )
  );

create or replace function public.get_seller_store_catalogue(p_store_id uuid)
returns setof jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_role text;
  v_is_admin boolean := coalesce(private.is_admin(),false);
  v_store_status text;
begin
  if p_store_id is null then raise exception 'Store is required' using errcode = '22023'; end if;
  if v_actor is null and not v_is_admin then raise exception 'Authentication required' using errcode = '28000'; end if;

  select s.status into v_store_status from public.seller_stores s where s.id = p_store_id;
  if not found then raise exception 'Store not found' using errcode = 'P0002'; end if;

  if not v_is_admin then
    select m.role into v_role
    from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor and m.is_active = true
      and m.role in ('owner','manager','catalog_editor')
    limit 1;
    if v_role is null then raise exception 'Active seller catalogue access is required' using errcode = '42501'; end if;
    if v_store_status in ('suspended','archived') then raise exception 'Store is not available' using errcode = '55000'; end if;
  end if;

  return query
  select pg_catalog.jsonb_build_object(
    'id',p.id,
    'status',p.status,
    'draft_data',
      case when v_is_admin or v_role in ('owner','manager')
        then coalesce(p.draft_data,'{}'::jsonb) || pg_catalog.jsonb_build_object(
          'source_type',coalesce(d.source_type,'own'),
          'supplier_id',coalesce(d.supplier_id::text,''),
          'supplier_product_url',coalesce(d.supplier_product_url,''),
          'cost_price',coalesce(d.cost_price::text,'')
        )
        else coalesce(p.draft_data,'{}'::jsonb)
      end,
    'published_data',p.published_data,
    'published_at',p.published_at,
    'updated_at',p.updated_at
  )
  from public.seller_store_products p
  left join private.seller_store_product_private_data d
    on d.product_id = p.id and d.store_id = p.store_id
  where p.store_id = p_store_id
  order by p.updated_at desc;
end;
$function$;

create or replace function public.save_seller_store_product(p_store_id uuid, p_product_id uuid, p_product jsonb)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_role text;
  v_is_admin boolean := coalesce(private.is_admin(),false);
  v_status text;
  v_title text := btrim(coalesce(p_product ->> 'title',''));
  v_slug text := lower(btrim(coalesce(p_product ->> 'slug','')));
  v_sku text := upper(btrim(coalesce(p_product ->> 'sku','')));
  v_description text := coalesce(p_product ->> 'description','');
  v_price numeric;
  v_inventory integer;
  v_currency text := upper(coalesce(p_product ->> 'currency',''));
  v_type text := coalesce(p_product ->> 'product_type','');
  v_source_type text := lower(coalesce(p_product ->> 'source_type','own'));
  v_supplier_id uuid := nullif(btrim(coalesce(p_product ->> 'supplier_id','')),'')::uuid;
  v_supplier_product_url text := nullif(btrim(coalesce(p_product ->> 'supplier_product_url','')),'');
  v_cost_price numeric;
  v_image_paths jsonb := coalesce(p_product -> 'image_paths','[]'::jsonb);
  v_saved_id uuid;
  v_payload jsonb;
begin
  if v_actor is null and not v_is_admin then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_store_id is null or p_product is null or pg_catalog.jsonb_typeof(p_product) <> 'object' then
    raise exception 'Store and product details are required' using errcode = '22023';
  end if;
  if octet_length(p_product::text) > 32768 then raise exception 'Product draft exceeds 32 KB' using errcode = '22023'; end if;

  if not v_is_admin then
    select m.role into v_role from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor and m.is_active = true
      and m.role in ('owner','manager','catalog_editor')
    limit 1;
    if v_role is null then raise exception 'Active catalogue editor access is required' using errcode = '42501'; end if;
  end if;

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

  if v_source_type not in ('own','resell','dropship') then raise exception 'Choose own, resale or dropship product sourcing' using errcode = '22023'; end if;
  if nullif(p_product ->> 'cost_price','') is not null then
    if (p_product ->> 'cost_price') !~ '^[0-9]{1,9}([.][0-9]{1,2})?$' then raise exception 'Cost price must be a valid non-negative amount' using errcode = '22023'; end if;
    v_cost_price := (p_product ->> 'cost_price')::numeric;
    if v_cost_price < 0 or v_cost_price > 999999999.99 then raise exception 'Cost price is outside the allowed range' using errcode = '22023'; end if;
  end if;

  if not v_is_admin and v_role = 'catalog_editor'
     and (v_source_type <> 'own' or v_supplier_id is not null or v_supplier_product_url is not null or v_cost_price is not null) then
    raise exception 'Only the active owner or manager can configure private product sourcing or cost details' using errcode = '42501';
  end if;

  if v_is_admin or v_role in ('owner','manager') then
    if v_source_type = 'own' then
      v_supplier_id := null;
      v_supplier_product_url := null;
    else
      if v_supplier_id is null or not exists (
        select 1 from public.seller_store_suppliers s
        where s.id = v_supplier_id and s.store_id = p_store_id and s.status = 'active'
      ) then raise exception 'Choose an active supplier belonging to this store' using errcode = '22023'; end if;
      if v_supplier_product_url is not null and (
        pg_catalog.char_length(v_supplier_product_url) > 2048 or v_supplier_product_url !~* '^https://[^[:space:]]+$'
      ) then raise exception 'Supplier product links must be valid HTTPS URLs' using errcode = '22023'; end if;
    end if;
  else
    v_source_type := 'own';
    v_supplier_id := null;
    v_supplier_product_url := null;
    v_cost_price := null;
  end if;

  if pg_catalog.jsonb_typeof(v_image_paths) <> 'array' or pg_catalog.jsonb_array_length(v_image_paths) > 8 then
    raise exception 'A product can have up to 8 valid gallery image paths' using errcode = '22023';
  end if;
  if pg_catalog.jsonb_array_length(v_image_paths) > 0 and p_product_id is null then
    raise exception 'Save the product before attaching gallery images' using errcode = '22023';
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements_text(v_image_paths) as item(path)
    where item.path is null
      or item.path !~ '^[0-9a-f-]{36}/products/[0-9a-f-]{36}/[A-Za-z0-9-]+[.](jpg|png|webp)$'
      or item.path not like p_store_id::text || '/products/' || p_product_id::text || '/%'
  ) then raise exception 'Product gallery paths must belong to this product and store' using errcode = '42501'; end if;

  select s.status into v_status from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status in ('suspended','archived') then raise exception 'Store not found or unavailable' using errcode = 'P0002'; end if;

  v_payload := pg_catalog.jsonb_build_object(
    'title',v_title,'slug',v_slug,'sku',v_sku,'description',v_description,
    'price',v_price,'currency',v_currency,'product_type',v_type,'inventory',v_inventory,
    'image_paths',v_image_paths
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

  if v_is_admin or v_role in ('owner','manager') then
    insert into private.seller_store_product_private_data
      (product_id,store_id,source_type,supplier_id,supplier_product_url,cost_price,updated_by,updated_at)
    values
      (v_saved_id,p_store_id,v_source_type,v_supplier_id,v_supplier_product_url,v_cost_price,v_actor,pg_catalog.now())
    on conflict (product_id) do update set
      store_id = excluded.store_id,
      source_type = excluded.source_type,
      supplier_id = excluded.supplier_id,
      supplier_product_url = excluded.supplier_product_url,
      cost_price = excluded.cost_price,
      updated_by = excluded.updated_by,
      updated_at = excluded.updated_at;
  else
    insert into private.seller_store_product_private_data(product_id,store_id,source_type,updated_by)
    values(v_saved_id,p_store_id,'own',v_actor)
    on conflict (product_id) do nothing;
  end if;

  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'product_draft_saved',pg_catalog.jsonb_build_object('product_id',v_saved_id));
  return pg_catalog.jsonb_build_object('success',true,'product_id',v_saved_id);
exception when unique_violation then
  raise exception 'This product URL or SKU is already used in this store' using errcode = '23505';
end;
$function$;

create or replace function public.publish_seller_store_product(p_store_id uuid, p_product_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_is_admin boolean := coalesce(private.is_admin(),false);
  v_store_status text;
begin
  if v_actor is null and not v_is_admin then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_store_id is null or p_product_id is null then raise exception 'Store and product are required' using errcode = '22023'; end if;
  select s.status into v_store_status from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_store_status <> 'published' then raise exception 'Store approval is required before publishing products' using errcode = '55000'; end if;
  if not v_is_admin and not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor and m.role in ('owner','manager') and m.is_active = true
  ) then raise exception 'Only the active owner or manager can publish products' using errcode = '42501'; end if;
  update public.seller_store_products
  set published_data = draft_data,
      status = 'published',published_at = pg_catalog.now(),updated_at = pg_catalog.now()
  where id = p_product_id and store_id = p_store_id and status <> 'archived';
  if not found then raise exception 'Product not found or archived' using errcode = 'P0002'; end if;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'product_published',pg_catalog.jsonb_build_object('product_id',p_product_id));
  return pg_catalog.jsonb_build_object('success',true,'product_id',p_product_id,'status','published');
end;
$function$;

revoke all on function public.get_seller_store_catalogue(uuid) from public, anon;
grant execute on function public.get_seller_store_catalogue(uuid) to authenticated;
revoke all on function public.save_seller_store_product(uuid,uuid,jsonb) from public, anon;
grant execute on function public.save_seller_store_product(uuid,uuid,jsonb) to authenticated;
revoke all on function public.publish_seller_store_product(uuid,uuid) from public, anon;
grant execute on function public.publish_seller_store_product(uuid,uuid) to authenticated;
