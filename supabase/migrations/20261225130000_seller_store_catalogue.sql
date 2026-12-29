-- Tenant-isolated seller catalogue with immutable public snapshots.
-- Staged only; do not apply to production without explicit approval.
create table if not exists public.seller_store_products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete cascade,
  status text not null default 'draft' check (status in ('draft','published','archived')),
  draft_data jsonb not null,
  published_data jsonb,
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  check (octet_length(draft_data::text) <= 32768),
  check (published_data is null or octet_length(published_data::text) <= 32768)
);
create index if not exists seller_store_products_store_status_idx
  on public.seller_store_products(store_id,status,created_at desc);
create unique index if not exists seller_store_products_draft_slug_uidx
  on public.seller_store_products(store_id,lower(draft_data ->> 'slug'))
  where status <> 'archived';
create unique index if not exists seller_store_products_published_slug_uidx
  on public.seller_store_products(store_id,lower(published_data ->> 'slug'))
  where status = 'published' and published_data is not null;
create unique index if not exists seller_store_products_draft_sku_uidx
  on public.seller_store_products(store_id,lower(draft_data ->> 'sku'))
  where status <> 'archived' and nullif(draft_data ->> 'sku','') is not null;
create unique index if not exists seller_store_products_published_sku_uidx
  on public.seller_store_products(store_id,lower(published_data ->> 'sku'))
  where status = 'published' and published_data is not null and nullif(published_data ->> 'sku','') is not null;

alter table public.seller_store_products enable row level security;

-- Public storefront routing exposes only safe identity columns on approved stores.
grant select (id,name,slug,status,created_at) on public.seller_stores to anon;
drop policy if exists "Visitors read published seller store identity" on public.seller_stores;
create policy "Visitors read published seller store identity" on public.seller_stores
for select to anon, authenticated using (status = 'published');
revoke all on public.seller_store_products from public,anon,authenticated;
grant select on public.seller_store_products to authenticated;
grant select (id,store_id,status,published_data,published_at) on public.seller_store_products to anon;
grant all on public.seller_store_products to service_role;

drop policy if exists "Store members read their catalogue" on public.seller_store_products;
create policy "Store members read their catalogue"
on public.seller_store_products for select to authenticated
using ((select private.is_admin()) or (select private.is_active_seller_store_member(store_id)));

drop policy if exists "Visitors read published seller products" on public.seller_store_products;
create policy "Visitors read published seller products"
on public.seller_store_products for select to anon,authenticated
using (
  status = 'published' and published_data is not null
  and exists (select 1 from public.seller_stores s where s.id = store_id and s.status = 'published')
);

alter table public.seller_store_events
  drop constraint if exists seller_store_events_event_type_check;
alter table public.seller_store_events
  add constraint seller_store_events_event_type_check
  check (event_type in (
    'store_created','store_status_changed','member_invited','invitation_accepted',
    'invitation_revoked','member_revoked','member_role_changed',
    'ownership_transferred','slug_changed','storefront_draft_saved','storefront_published',
    'product_draft_saved','product_published'
  ));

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
  if v_sku !~ '^[A-Z0-9][A-Z0-9._-]{1,63}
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

  select s.status into v_status from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status in ('suspended','archived') then raise exception 'Store not found or unavailable' using errcode = 'P0002'; end if;
  if not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor and m.is_active = true
      and m.role in ('owner','manager','catalog_editor')
  ) then raise exception 'Active catalogue editor access is required' using errcode = '42501'; end if;

  v_payload := pg_catalog.jsonb_build_object(
    'title',v_title,'slug',v_slug,'sku',v_sku,'description',v_description,
    'price',v_price,'currency',v_currency,'product_type',v_type,'inventory',v_inventory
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

create or replace function public.publish_seller_store_product(p_store_id uuid,p_product_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_store_status text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_store_id is null or p_product_id is null then raise exception 'Store and product are required' using errcode = '22023'; end if;
  select s.status into v_store_status from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_store_status <> 'published' then raise exception 'Store approval is required before publishing products' using errcode = '55000'; end if;
  if not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor and m.role in ('owner','manager') and m.is_active = true
  ) then raise exception 'Only the active owner or manager can publish products' using errcode = '42501'; end if;
  update public.seller_store_products
  set published_data = draft_data,status = 'published',published_at = pg_catalog.now(),updated_at = pg_catalog.now()
  where id = p_product_id and store_id = p_store_id and status <> 'archived';
  if not found then raise exception 'Product not found or archived' using errcode = 'P0002'; end if;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'product_published',pg_catalog.jsonb_build_object('product_id',p_product_id));
  return pg_catalog.jsonb_build_object('success',true,'product_id',p_product_id,'status','published');
end;
$$;

revoke all on function public.save_seller_store_product(uuid,uuid,jsonb) from public,anon;
revoke all on function public.publish_seller_store_product(uuid,uuid) from public,anon;
grant execute on function public.save_seller_store_product(uuid,uuid,jsonb) to authenticated;
grant execute on function public.publish_seller_store_product(uuid,uuid) to authenticated;

comment on table public.seller_store_products is 'Third-party seller catalogue with separate draft and published snapshots; never reuses first-party MÉZORIA products.';
 then raise exception 'Product SKU must contain 2 to 64 letters, numbers, dots, underscores or hyphens' using errcode = '22023'; end if;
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

  select s.status into v_status from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status in ('suspended','archived') then raise exception 'Store not found or unavailable' using errcode = 'P0002'; end if;
  if not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor and m.is_active = true
      and m.role in ('owner','manager','catalog_editor')
  ) then raise exception 'Active catalogue editor access is required' using errcode = '42501'; end if;

  v_payload := pg_catalog.jsonb_build_object(
    'title',v_title,'slug',v_slug,'description',v_description,
    'price',v_price,'currency',v_currency,'product_type',v_type,'inventory',v_inventory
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
  raise exception 'This product URL is already used in this store' using errcode = '23505';
end;
$$;

create or replace function public.publish_seller_store_product(p_store_id uuid,p_product_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_store_status text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_store_id is null or p_product_id is null then raise exception 'Store and product are required' using errcode = '22023'; end if;
  select s.status into v_store_status from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_store_status <> 'published' then raise exception 'Store approval is required before publishing products' using errcode = '55000'; end if;
  if not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor and m.role in ('owner','manager') and m.is_active = true
  ) then raise exception 'Only the active owner or manager can publish products' using errcode = '42501'; end if;
  update public.seller_store_products
  set published_data = draft_data,status = 'published',published_at = pg_catalog.now(),updated_at = pg_catalog.now()
  where id = p_product_id and store_id = p_store_id and status <> 'archived';
  if not found then raise exception 'Product not found or archived' using errcode = 'P0002'; end if;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'product_published',pg_catalog.jsonb_build_object('product_id',p_product_id));
  return pg_catalog.jsonb_build_object('success',true,'product_id',p_product_id,'status','published');
end;
$$;

revoke all on function public.save_seller_store_product(uuid,uuid,jsonb) from public,anon;
revoke all on function public.publish_seller_store_product(uuid,uuid) from public,anon;
grant execute on function public.save_seller_store_product(uuid,uuid,jsonb) to authenticated;
grant execute on function public.publish_seller_store_product(uuid,uuid) to authenticated;

comment on table public.seller_store_products is 'Third-party seller catalogue with separate draft and published snapshots; never reuses first-party MÉZORIA products.';
