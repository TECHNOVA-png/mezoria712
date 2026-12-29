-- Seller product variants: SKU/options/price and independent stock, with explicit publication.
create table if not exists public.seller_store_product_variants(
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 product_id uuid not null references public.seller_store_products(id) on delete cascade,
 sku text not null check(char_length(btrim(sku)) between 2 and 64),
 option_values jsonb not null default '{}'::jsonb check(jsonb_typeof(option_values)='object' and octet_length(option_values::text)<=2048),
 price_override numeric(12,2) check(price_override is null or price_override>0),
 inventory integer not null default 0 check(inventory between 0 and 100000000),
 status text not null default 'draft' check(status in('draft','published','archived')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 published_at timestamptz,
 unique(store_id,product_id,id)
);
create unique index if not exists seller_store_product_variants_sku_uidx
 on public.seller_store_product_variants(store_id,lower(sku)) where status<>'archived';
create index if not exists seller_store_product_variants_product_idx
 on public.seller_store_product_variants(store_id,product_id,status);
alter table public.seller_store_product_variants enable row level security;
revoke all on public.seller_store_product_variants from public,anon,authenticated;
grant select on public.seller_store_product_variants to authenticated;
grant select(id,store_id,product_id,sku,option_values,price_override,inventory,status,published_at)
 on public.seller_store_product_variants to anon;
grant all on public.seller_store_product_variants to service_role;
create policy "Store teams read their product variants" on public.seller_store_product_variants
 for select to authenticated using((select private.is_admin()) or exists(
  select 1 from public.seller_store_memberships m where m.store_id=seller_store_product_variants.store_id
  and m.user_id=(select auth.uid()) and m.is_active=true and m.role in('owner','manager','catalog_editor','analyst')));
create policy "Visitors read published product variants" on public.seller_store_product_variants
 for select to anon,authenticated using(status='published' and exists(
  select 1 from public.seller_store_products p join public.seller_stores s on s.id=p.store_id
  where p.id=seller_store_product_variants.product_id and p.store_id=seller_store_product_variants.store_id
   and p.status='published' and s.status='published'));

create or replace function public.save_seller_store_product_variant(
 p_store_id uuid,p_product_id uuid,p_variant_id uuid,p_sku text,p_options jsonb,
 p_price_override numeric,p_inventory integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_id uuid;v_type text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_product_id is null or p_sku is null or char_length(btrim(p_sku)) not between 2 and 64
  or p_sku!~'^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$'
  or p_options is null or jsonb_typeof(p_options)<>'object' or octet_length(p_options::text)>2048
  or p_inventory is null or p_inventory not between 0 and 100000000
  or (p_price_override is not null and (p_price_override<=0 or p_price_override>999999999.99)) then
  raise exception 'Enter valid SKU, options, price and inventory' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor
  and m.is_active=true and m.role in('owner','manager','catalog_editor')) then
  raise exception 'Active catalogue editor access is required' using errcode='42501';end if;
 select draft_data->>'product_type' into v_type from public.seller_store_products
  where id=p_product_id and store_id=p_store_id and status<>'archived' for update;
 if not found or v_type<>'physical' then raise exception 'Variants require an active physical product' using errcode='22023';end if;
 if p_variant_id is null then
  insert into public.seller_store_product_variants(store_id,product_id,sku,option_values,price_override,inventory)
  values(p_store_id,p_product_id,btrim(p_sku),p_options,p_price_override,p_inventory) returning id into v_id;
 else
  update public.seller_store_product_variants set sku=btrim(p_sku),option_values=p_options,
   price_override=p_price_override,inventory=p_inventory,updated_at=now()
  where id=p_variant_id and store_id=p_store_id and product_id=p_product_id and status<>'archived'
  returning id into v_id;
  if v_id is null then raise exception 'Variant not found or archived' using errcode='P0002';end if;
 end if;
 return jsonb_build_object('success',true,'variant_id',v_id);
exception when unique_violation then raise exception 'SKU already exists in this store' using errcode='23505';
end;$$;

create or replace function public.publish_seller_store_product_variant(
 p_store_id uuid,p_product_id uuid,p_variant_id uuid,p_publish boolean default true
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_status text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_product_id is null or p_variant_id is null then raise exception 'Variant details are required' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor
  and m.is_active=true and m.role in('owner','manager')) then
  raise exception 'Only store owners and managers can publish variants' using errcode='42501';end if;
 if not exists(select 1 from public.seller_store_products p join public.seller_stores s on s.id=p.store_id
  where p.id=p_product_id and p.store_id=p_store_id and p.status='published' and s.status='published') then
  raise exception 'Publish the product and store before publishing variants' using errcode='55000';end if;
 update public.seller_store_product_variants set status=case when p_publish then 'published' else 'draft' end,
  published_at=case when p_publish then now() else null end,updated_at=now()
 where id=p_variant_id and store_id=p_store_id and product_id=p_product_id and status<>'archived'
 returning status into v_status;
 if not found then raise exception 'Variant not found or archived' using errcode='P0002';end if;
 return jsonb_build_object('success',true,'status',v_status);
end;$$;
revoke all on function public.save_seller_store_product_variant(uuid,uuid,uuid,text,jsonb,numeric,integer) from public,anon;
revoke all on function public.publish_seller_store_product_variant(uuid,uuid,uuid,boolean) from public,anon;
grant execute on function public.save_seller_store_product_variant(uuid,uuid,uuid,text,jsonb,numeric,integer) to authenticated;
grant execute on function public.publish_seller_store_product_variant(uuid,uuid,uuid,boolean) to authenticated;

-- Enforce SKU uniqueness across product-level SKUs and variant SKUs within each store.
-- A transaction-scoped per-store lock closes the race between concurrent product/variant writes.
create or replace function private.enforce_seller_store_sku_uniqueness()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sku text;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.store_id::text, 0));

  if tg_table_name = 'seller_store_products' then
    if new.status <> 'archived' then
      v_sku := nullif(pg_catalog.lower(pg_catalog.btrim(new.draft_data ->> 'sku')), '');
      if v_sku is not null and exists (
        select 1 from public.seller_store_products p
        where p.store_id = new.store_id and p.id <> new.id and p.status <> 'archived'
          and (
            pg_catalog.lower(pg_catalog.btrim(coalesce(p.draft_data ->> 'sku',''))) = v_sku
            or (p.status = 'published'
              and pg_catalog.lower(pg_catalog.btrim(coalesce(p.published_data ->> 'sku',''))) = v_sku)
          )
      ) then
        raise exception 'Product SKU already exists on another product in this store' using errcode = '23505';
      end if;
      if v_sku is not null and exists (
        select 1 from public.seller_store_product_variants v
        where v.store_id = new.store_id and v.status <> 'archived'
          and pg_catalog.lower(pg_catalog.btrim(v.sku)) = v_sku
      ) then
        raise exception 'SKU already exists on a variant in this store' using errcode = '23505';
      end if;

      if new.status = 'published' then
        v_sku := nullif(pg_catalog.lower(pg_catalog.btrim(new.published_data ->> 'sku')), '');
        if v_sku is not null and exists (
          select 1 from public.seller_store_products p
          where p.store_id = new.store_id and p.id <> new.id and p.status <> 'archived'
            and (
              pg_catalog.lower(pg_catalog.btrim(coalesce(p.draft_data ->> 'sku',''))) = v_sku
              or (p.status = 'published'
                and pg_catalog.lower(pg_catalog.btrim(coalesce(p.published_data ->> 'sku',''))) = v_sku)
            )
        ) then
          raise exception 'Published product SKU already exists on another product in this store' using errcode = '23505';
        end if;
        if v_sku is not null and exists (
          select 1 from public.seller_store_product_variants v
          where v.store_id = new.store_id and v.status <> 'archived'
            and pg_catalog.lower(pg_catalog.btrim(v.sku)) = v_sku
        ) then
          raise exception 'Published product SKU already exists on a variant in this store' using errcode = '23505';
        end if;
      end if;
    end if;
  elsif tg_table_name = 'seller_store_product_variants' then
    if new.status <> 'archived' then
      v_sku := pg_catalog.lower(pg_catalog.btrim(new.sku));
      if exists (
        select 1 from public.seller_store_products p
        where p.store_id = new.store_id and p.status <> 'archived'
          and (
            pg_catalog.lower(pg_catalog.btrim(coalesce(p.draft_data ->> 'sku',''))) = v_sku
            or (p.status = 'published'
              and pg_catalog.lower(pg_catalog.btrim(coalesce(p.published_data ->> 'sku',''))) = v_sku)
          )
      ) then
        raise exception 'Variant SKU already exists on a product in this store' using errcode = '23505';
      end if;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists seller_store_products_sku_cross_unique on public.seller_store_products;
create trigger seller_store_products_sku_cross_unique
before insert or update of store_id,status,draft_data,published_data
on public.seller_store_products
for each row execute function private.enforce_seller_store_sku_uniqueness();

drop trigger if exists seller_store_product_variants_sku_cross_unique on public.seller_store_product_variants;
create trigger seller_store_product_variants_sku_cross_unique
before insert or update of store_id,status,sku
on public.seller_store_product_variants
for each row execute function private.enforce_seller_store_sku_uniqueness();

comment on table public.seller_store_product_variants is 'Seller physical product SKU/options with independent stock and explicit publication state.';
