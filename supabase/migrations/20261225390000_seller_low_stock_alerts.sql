-- Seller-defined low-stock thresholds for physical products and variants.
create table if not exists public.seller_store_stock_alert_settings(
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 product_id uuid not null references public.seller_store_products(id) on delete cascade,
 variant_id uuid references public.seller_store_product_variants(id) on delete cascade,
 low_stock_threshold integer not null default 5 check(low_stock_threshold between 0 and 100000000),
 is_enabled boolean not null default true,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique nulls not distinct(store_id,product_id,variant_id)
);
create index if not exists seller_stock_alert_settings_store_idx
 on public.seller_store_stock_alert_settings(store_id,is_enabled,updated_at desc);
alter table public.seller_store_stock_alert_settings enable row level security;
revoke all on public.seller_store_stock_alert_settings from public,anon,authenticated;
grant select on public.seller_store_stock_alert_settings to authenticated;
grant all on public.seller_store_stock_alert_settings to service_role;
create policy "Store team reads low stock alert settings" on public.seller_store_stock_alert_settings
 for select to authenticated using((select private.is_admin()) or exists(
  select 1 from public.seller_store_memberships m where m.store_id=seller_store_stock_alert_settings.store_id
  and m.user_id=(select auth.uid()) and m.is_active=true and m.role in('owner','manager','catalog_editor','analyst')));
create or replace function public.save_seller_stock_alert_setting(
 p_store_id uuid,p_product_id uuid,p_variant_id uuid,p_threshold integer,p_enabled boolean default true
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_id uuid;v_product_type text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_product_id is null or p_threshold is null or p_threshold not between 0 and 100000000 or p_enabled is null then
  raise exception 'Enter a valid low-stock threshold' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor
  and m.is_active=true and m.role in('owner','manager','catalog_editor')) then
  raise exception 'Active catalogue editor access is required' using errcode='42501';end if;
 select draft_data->>'product_type' into v_product_type from public.seller_store_products
  where id=p_product_id and store_id=p_store_id and status<>'archived';
 if not found or v_product_type<>'physical' then raise exception 'Stock alerts require an active physical product' using errcode='22023';end if;
 if p_variant_id is not null and not exists(select 1 from public.seller_store_product_variants v
  where v.id=p_variant_id and v.store_id=p_store_id and v.product_id=p_product_id and v.status<>'archived') then
  raise exception 'SKU variant not found' using errcode='P0002';end if;
 insert into public.seller_store_stock_alert_settings(store_id,product_id,variant_id,low_stock_threshold,is_enabled,created_by)
 values(p_store_id,p_product_id,p_variant_id,p_threshold,p_enabled,v_actor)
 on conflict(store_id,product_id,variant_id) do update set low_stock_threshold=excluded.low_stock_threshold,
  is_enabled=excluded.is_enabled,updated_at=now()
 returning id into v_id;
 return jsonb_build_object('success',true,'setting_id',v_id);
end;$$;
create or replace function public.get_my_seller_low_stock_alerts(p_store_id uuid)
returns table(product_id uuid,variant_id uuid,product_title text,sku text,available_stock integer,
 low_stock_threshold integer,is_low_stock boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id
  and m.user_id=auth.uid() and m.is_active=true and m.role in('owner','manager','catalog_editor','analyst')) then
  raise exception 'Store access is required' using errcode='42501';end if;
 return query
 select p.id,v.id,p.draft_data->>'title',v.sku,v.inventory,coalesce(a.low_stock_threshold,5),
  v.inventory<=coalesce(a.low_stock_threshold,5)
 from public.seller_store_products p join public.seller_store_product_variants v
  on v.product_id=p.id and v.store_id=p.store_id
 left join public.seller_store_stock_alert_settings a
  on a.store_id=p.store_id and a.product_id=p.id and a.variant_id=v.id and a.is_enabled
 where p.store_id=p_store_id and p.status<>'archived' and v.status<>'archived'
  and v.inventory<=coalesce(a.low_stock_threshold,5)
 union all
 select p.id,null::uuid,p.draft_data->>'title',null::text,(p.draft_data->>'inventory')::integer,
  coalesce(a.low_stock_threshold,5),(p.draft_data->>'inventory')::integer<=coalesce(a.low_stock_threshold,5)
 from public.seller_store_products p
 left join public.seller_store_stock_alert_settings a
  on a.store_id=p.store_id and a.product_id=p.id and a.variant_id is null and a.is_enabled
 where p.store_id=p_store_id and p.status<>'archived' and p.draft_data->>'product_type'='physical'
  and p.draft_data->>'inventory' is not null
  and not exists(select 1 from public.seller_store_product_variants v where v.product_id=p.id and v.store_id=p.store_id and v.status<>'archived')
  and (p.draft_data->>'inventory')::integer<=coalesce(a.low_stock_threshold,5);
end;$$;
revoke all on function public.save_seller_stock_alert_setting(uuid,uuid,uuid,integer,boolean) from public,anon;
grant execute on function public.save_seller_stock_alert_setting(uuid,uuid,uuid,integer,boolean) to authenticated;
revoke all on function public.get_my_seller_low_stock_alerts(uuid) from public,anon;
grant execute on function public.get_my_seller_low_stock_alerts(uuid) to authenticated;
