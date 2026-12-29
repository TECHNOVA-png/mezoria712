-- Extend store analytics with coupon performance for verified orders only.
create or replace function public.get_seller_store_analytics(
 p_store_id uuid,
 p_from timestamptz default (now()-interval '30 days'),
 p_to timestamptz default now()
) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid:=auth.uid();
 v_summary jsonb;
 v_daily jsonb;
 v_products jsonb;
 v_status jsonb;
 v_promotions jsonb;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_store_id is null or p_from is null or p_to is null or p_to<=p_from
  or p_to-p_from>interval '93 days' or p_to>now()+interval '5 minutes' then
  raise exception 'Choose a valid analytics period of up to 93 days' using errcode='22023';
 end if;
 if not exists(select 1 from public.seller_store_memberships m
  where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true
   and m.role in('owner','manager','analyst')) then
  raise exception 'Seller analytics access is required' using errcode='42501';
 end if;

 select coalesce(jsonb_agg(jsonb_build_object(
  'currency',x.currency,'orders',x.orders,'gross_sales',x.gross_sales,
  'refunded_orders',x.refunded_orders,'refunded_total',x.refunded_total,
  'average_order_value',case when x.orders>0 then round(x.gross_sales/x.orders,2) else 0 end
 ) order by x.currency),'[]'::jsonb) into v_summary
 from (
  select o.currency,
   count(*) filter(where o.payment_status='verified')::integer orders,
   coalesce(sum(o.total) filter(where o.payment_status='verified'),0)::numeric(12,2) gross_sales,
   count(*) filter(where o.payment_status='refunded')::integer refunded_orders,
   coalesce(sum(o.total) filter(where o.payment_status='refunded'),0)::numeric(12,2) refunded_total
  from public.seller_store_orders o
  where o.store_id=p_store_id and o.created_at>=p_from and o.created_at<p_to
  group by o.currency
 ) x;

 select coalesce(jsonb_agg(jsonb_build_object(
  'day',x.sales_day,'currency',x.currency,'orders',x.orders,'sales',x.sales
 ) order by x.sales_day,x.currency),'[]'::jsonb) into v_daily
 from (
  select o.created_at::date sales_day,o.currency,count(*)::integer orders,
   coalesce(sum(o.total),0)::numeric(12,2) sales
  from public.seller_store_orders o
  where o.store_id=p_store_id and o.created_at>=p_from and o.created_at<p_to
   and o.payment_status='verified'
  group by o.created_at::date,o.currency
 ) x;

 select coalesce(jsonb_agg(jsonb_build_object(
  'title',x.title,'quantity',x.quantity,'sales',x.sales,'currency',x.currency
 ) order by x.sales desc),'[]'::jsonb) into v_products
 from (
  select left(coalesce(nullif(i.product_snapshot->>'title',''),'Deleted product'),120) title,
   sum(i.quantity)::integer quantity,sum(i.line_total)::numeric(12,2) sales,o.currency
  from public.seller_store_order_items i
  join public.seller_store_orders o on o.id=i.order_id and o.store_id=i.store_id
  where i.store_id=p_store_id and o.created_at>=p_from and o.created_at<p_to
   and o.payment_status='verified'
  group by 1,o.currency
  order by sum(i.line_total) desc
  limit 10
 ) x;

 select coalesce(jsonb_object_agg(x.status,x.orders),'{}'::jsonb) into v_status
 from (
  select o.status,count(*)::integer orders from public.seller_store_orders o
  where o.store_id=p_store_id and o.created_at>=p_from and o.created_at<p_to
  group by o.status
 ) x;

 select coalesce(jsonb_agg(jsonb_build_object(
  'code',x.code,'currency',x.currency,'redemptions',x.redemptions,'discount_total',x.discount_total
 ) order by x.discount_total desc),'[]'::jsonb) into v_promotions
 from (
  select o.coupon_code_snapshot code,o.currency,count(*)::integer redemptions,
   coalesce(sum(o.discount_total),0)::numeric(12,2) discount_total
  from public.seller_store_orders o
  where o.store_id=p_store_id and o.created_at>=p_from and o.created_at<p_to
   and o.payment_status='verified' and o.coupon_code_snapshot is not null
  group by o.coupon_code_snapshot,o.currency
 ) x;

 return jsonb_build_object('store_id',p_store_id,'from',p_from,'to',p_to,
  'generated_at',now(),'summary',v_summary,'daily',v_daily,
  'top_products',v_products,'order_statuses',v_status,'promotions',v_promotions);
end;$$;
revoke all on function public.get_seller_store_analytics(uuid,timestamptz,timestamptz) from public,anon;
grant execute on function public.get_seller_store_analytics(uuid,timestamptz,timestamptz) to authenticated;
comment on function public.get_seller_store_analytics(uuid,timestamptz,timestamptz)
 is 'Returns store-scoped aggregate sales, refunds, daily trend, top products and order statuses; excludes buyer identifiers and payment references.';
