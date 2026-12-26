-- Null-safe payment state enforcement for buyer return submissions.
-- A NULL payment status must never satisfy the verified-payment requirement.
create or replace function public.submit_seller_store_return_request(
 p_order_id uuid,p_reason text,p_details text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_order public.seller_store_orders%rowtype;v_id uuid;
begin
 if v_actor is null then raise exception 'Sign in is required' using errcode='28000';end if;
 if p_order_id is null
  or coalesce(p_reason,'') not in('damaged','wrong_item','missing_item','not_as_described','other')
  or char_length(btrim(coalesce(p_details,''))) not between 10 and 2000 then
  raise exception 'Choose a return reason and provide 10–2000 characters of detail' using errcode='22023';end if;
 select * into v_order from public.seller_store_orders o
  where o.id=p_order_id and o.buyer_user_id=v_actor for update;
 if not found then raise exception 'Order not found' using errcode='P0002';end if;
 if v_order.payment_status is distinct from 'verified' or v_order.status is distinct from 'completed' then
  raise exception 'Returns are available after a paid order is marked completed' using errcode='55000';end if;
 if v_order.completed_at is null or v_order.completed_at<pg_catalog.now()-interval '30 days' then
  raise exception 'The 30-day return request window has ended' using errcode='55000';end if;
 if exists(select 1 from public.seller_store_order_refunds r where r.order_id=v_order.id and r.store_id=v_order.store_id) then
  raise exception 'A refunded order cannot open a new return request' using errcode='55000';end if;
 insert into public.seller_store_return_requests(store_id,order_id,buyer_user_id,reason,details)
 values(v_order.store_id,v_order.id,v_actor,p_reason,btrim(p_details)) returning id into v_id;
 return pg_catalog.jsonb_build_object('success',true,'request_id',v_id,'status','submitted');
end;$$;
revoke all on function public.submit_seller_store_return_request(uuid,text,text) from public,anon;
grant execute on function public.submit_seller_store_return_request(uuid,text,text) to authenticated;
