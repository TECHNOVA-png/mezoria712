-- Seller shipping fee, free-shipping threshold and supported destinations.
-- STAGED ONLY; not applied to production.
alter table public.seller_store_orders
  add column if not exists shipping_fee numeric(12,2) not null default 0 check(shipping_fee>=0);

create table if not exists public.seller_store_shipping_settings (
 store_id uuid primary key references public.seller_stores(id) on delete cascade,
 enabled boolean not null default false,
 fee_currency text not null default 'PKR' check(fee_currency in ('PKR','USD')),
 flat_fee numeric(12,2) not null default 0 check(flat_fee>=0),
 free_shipping_threshold numeric(12,2) check(free_shipping_threshold is null or free_shipping_threshold>0),
 allowed_countries text[] not null default '{}',
 updated_at timestamptz not null default now(),
 check(cardinality(allowed_countries)<=100)
);
alter table public.seller_store_shipping_settings enable row level security;
revoke all on public.seller_store_shipping_settings from public,anon,authenticated;
grant select(store_id,enabled,fee_currency,flat_fee,free_shipping_threshold,allowed_countries,updated_at) on public.seller_store_shipping_settings to anon,authenticated;
grant all on public.seller_store_shipping_settings to service_role;
drop policy if exists "Published store shipping settings are public" on public.seller_store_shipping_settings;
create policy "Published store shipping settings are public" on public.seller_store_shipping_settings
 for select to anon,authenticated using(exists(select 1 from public.seller_stores s where s.id=seller_store_shipping_settings.store_id and s.status='published'));
drop policy if exists "Store owners read shipping settings" on public.seller_store_shipping_settings;
create policy "Store owners read shipping settings" on public.seller_store_shipping_settings
 for select to authenticated using(exists(select 1 from public.seller_store_memberships m where m.store_id=seller_store_shipping_settings.store_id and m.user_id=(select auth.uid()) and m.is_active=true and m.role='owner'));

create or replace function public.save_seller_store_shipping_settings(
 p_store_id uuid,p_enabled boolean,p_fee_currency text,p_flat_fee numeric,
 p_free_shipping_threshold numeric,p_allowed_countries text[] default '{}'
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_status text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_fee_currency not in ('PKR','USD') or p_flat_fee is null or p_flat_fee<0 or p_flat_fee>10000000
   or (p_free_shipping_threshold is not null and (p_free_shipping_threshold<=0 or p_free_shipping_threshold>100000000)) then
  raise exception 'Shipping values are invalid' using errcode='22023';
 end if;
 if coalesce(cardinality(p_allowed_countries),0)>100 or exists(
  select 1 from unnest(coalesce(p_allowed_countries,'{}')) as country(code) where code !~ '^[A-Z]{2}$'
 ) then raise exception 'Use ISO 2-letter country codes' using errcode='22023';end if;
 select s.status into v_status from public.seller_stores s where s.id=p_store_id for update;
 if not found or v_status in ('suspended','archived') then raise exception 'Store unavailable' using errcode='P0002';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role='owner') then
  raise exception 'Only the active store owner can change shipping settings' using errcode='42501';
 end if;
 insert into public.seller_store_shipping_settings(store_id,enabled,fee_currency,flat_fee,free_shipping_threshold,allowed_countries,updated_at)
 values(p_store_id,coalesce(p_enabled,false),p_fee_currency,p_flat_fee,p_free_shipping_threshold,coalesce(p_allowed_countries,'{}'),now())
 on conflict(store_id) do update set enabled=excluded.enabled,fee_currency=excluded.fee_currency,flat_fee=excluded.flat_fee,
 free_shipping_threshold=excluded.free_shipping_threshold,allowed_countries=excluded.allowed_countries,updated_at=excluded.updated_at;
 return jsonb_build_object('success',true,'store_id',p_store_id);
end; $$;
revoke all on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) from public,anon;
grant execute on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) to authenticated;
