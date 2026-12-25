-- Prevent malformed legacy product draft inventory values from crashing low-stock reads.
-- Valid tracked quantities are bounded to 0..999,999,999; malformed values are omitted safely.
create or replace function public.get_my_seller_low_stock_alerts(p_store_id uuid)
returns table(
 product_id uuid,variant_id uuid,product_title text,sku text,available_stock integer,
 low_stock_threshold integer,is_low_stock boolean
)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then
  raise exception 'Authentication required' using errcode='28000';
 end if;
 if p_store_id is null or not exists(
  select 1 from public.seller_store_memberships m
  where m.store_id=p_store_id and m.user_id=auth.uid()
   and m.is_active=true and m.role in('owner','manager','catalog_editor','analyst')
 ) then
  raise exception 'Store access is required' using errcode='42501';
 end if;

 return query
 select p.id,v.id,p.draft_data->>'title',v.sku,v.inventory,
  coalesce(a.low_stock_threshold,5),true
 from public.seller_store_products p
 join public.seller_store_product_variants v
  on v.product_id=p.id and v.store_id=p.store_id
 left join public.seller_store_stock_alert_settings a
  on a.store_id=p.store_id and a.product_id=p.id and a.variant_id=v.id and a.is_enabled
 where p.store_id=p_store_id and p.status<>'archived' and v.status<>'archived'
  and v.inventory<=coalesce(a.low_stock_threshold,5)

 union all

 select p.id,null::uuid,p.draft_data->>'title',null::text,
  case
   when coalesce(p.draft_data->>'inventory','') ~ '^(0|[1-9][0-9]{0,8})$'
    then (p.draft_data->>'inventory')::integer
   else null
  end,
  coalesce(a.low_stock_threshold,5),
  case
   when coalesce(p.draft_data->>'inventory','') ~ '^(0|[1-9][0-9]{0,8})$'
    then (p.draft_data->>'inventory')::integer<=coalesce(a.low_stock_threshold,5)
   else false
  end
 from public.seller_store_products p
 left join public.seller_store_stock_alert_settings a
  on a.store_id=p.store_id and a.product_id=p.id and a.variant_id is null and a.is_enabled
 where p.store_id=p_store_id and p.status<>'archived'
  and p.draft_data->>'product_type'='physical'
  and not exists(
   select 1 from public.seller_store_product_variants v
   where v.product_id=p.id and v.store_id=p.store_id and v.status<>'archived'
  )
  and coalesce(p.draft_data->>'inventory','') ~ '^(0|[1-9][0-9]{0,8})$'
  and (p.draft_data->>'inventory')::integer<=coalesce(a.low_stock_threshold,5);
end;
$$;
revoke all on function public.get_my_seller_low_stock_alerts(uuid) from public,anon;
grant execute on function public.get_my_seller_low_stock_alerts(uuid) to authenticated;
