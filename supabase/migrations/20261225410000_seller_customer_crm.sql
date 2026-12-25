-- Store-scoped customer CRM insights derived from seller order snapshots.
create or replace function public.get_seller_store_customer_crm(
 p_store_id uuid,p_search text default null,p_segment text default 'all',p_limit integer default 100
) returns table(
 customer_email text,customer_name text,phone text,city text,region text,country text,currency text,
 order_count bigint,paid_orders bigint,verified_spend numeric,refunded_total numeric,
 last_order_at timestamptz,open_orders bigint,customer_segment text
) language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_segment not in('all','new','repeat','vip') or p_limit not between 1 and 250
  or (p_search is not null and char_length(p_search)>120) then
  raise exception 'Invalid customer CRM filters' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=auth.uid()
  and m.is_active=true and m.role in('owner','manager','support_readonly','analyst')) then
  raise exception 'Store customer access is required' using errcode='42501';end if;
 return query
 with order_rows as(
  select o.id,o.buyer_email,lower(btrim(o.buyer_email)) as email_key,o.currency,o.total,o.payment_status,o.status,o.created_at,
   o.shipping_snapshot->>'full_name' as full_name,o.shipping_snapshot->>'phone' as phone,
   o.shipping_snapshot->>'city' as city,o.shipping_snapshot->>'region' as region,o.shipping_snapshot->>'country' as country,
   coalesce(r.amount,0)::numeric as refunded
  from public.seller_store_orders o
  left join lateral(select sum(x.amount) as amount from public.seller_store_order_refunds x where x.store_id=o.store_id and x.order_id=o.id) r on true
  where o.store_id=p_store_id and o.buyer_email is not null
 ), customer_rollup as(
  select email_key,currency,max(buyer_email) as customer_email,max(full_name) as customer_name,
   max(phone) as phone,max(city) as city,max(region) as region,max(country) as country,
   count(*)::bigint as order_count,count(*) filter(where payment_status='verified')::bigint as paid_orders,
   coalesce(sum(total) filter(where payment_status='verified'),0)::numeric as verified_spend,
   coalesce(sum(refunded),0)::numeric as refunded_total,max(created_at) as last_order_at,
   count(*) filter(where status not in('completed','cancelled','refunded'))::bigint as open_orders
  from order_rows group by email_key,currency
 ), segmented as(
  select *,case when paid_orders>=5 or verified_spend>=100000 then 'vip'
   when paid_orders>=2 then 'repeat' else 'new' end as customer_segment from customer_rollup
 )
 select s.customer_email,s.customer_name,s.phone,s.city,s.region,s.country,s.currency,
  s.order_count,s.paid_orders,s.verified_spend,s.refunded_total,s.last_order_at,s.open_orders,s.customer_segment
 from segmented s
 where (p_search is null or p_search='' or s.customer_email ilike '%'||p_search||'%'
  or coalesce(s.customer_name,'') ilike '%'||p_search||'%' or coalesce(s.phone,'') ilike '%'||p_search||'%')
  and (p_segment='all' or s.customer_segment=p_segment)
 order by s.last_order_at desc limit p_limit;
end;$$;
revoke all on function public.get_seller_store_customer_crm(uuid,text,text,integer) from public,anon;
grant execute on function public.get_seller_store_customer_crm(uuid,text,text,integer) to authenticated;
