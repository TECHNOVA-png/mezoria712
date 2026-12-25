-- Null-safe seller order cancellation eligibility.
-- STAGED ONLY. Do not apply to production without explicit approval.
create or replace function public.cancel_unpaid_seller_store_order(
 p_order_id uuid,p_reason text default 'Buyer requested cancellation'
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid:=auth.uid();v_order public.seller_store_orders%rowtype;v_released integer:=0;v_reason text;
begin
 if v_actor is null then raise exception 'Sign in is required' using errcode='28000';end if;
 if p_order_id is null then raise exception 'Order ID is required' using errcode='22023';end if;
 v_reason:=left(btrim(coalesce(p_reason,'Buyer requested cancellation')),500);
 select * into v_order from public.seller_store_orders o
  where o.id=p_order_id and o.buyer_user_id=v_actor for update;
 if not found then raise exception 'Order not found' using errcode='P0002';end if;
 if v_order.status='cancelled' then
  return pg_catalog.jsonb_build_object('success',true,'order_id',v_order.id,'status','cancelled','already_cancelled',true);
 end if;
 if v_order.status is distinct from 'awaiting_payment'
   or (v_order.payment_status is distinct from 'unpaid' and v_order.payment_status is distinct from 'rejected') then
  raise exception 'Only unpaid orders awaiting payment can be cancelled. Contact the seller for help with submitted or verified payments' using errcode='55000';
 end if;
 update public.seller_store_inventory_reservations set status='released',resolved_at=pg_catalog.now()
  where order_id=v_order.id and status='reserved';
 get diagnostics v_released=row_count;
 update public.seller_store_orders set status='cancelled',cancellation_reason=v_reason,updated_at=pg_catalog.now()
  where id=v_order.id;
 return pg_catalog.jsonb_build_object('success',true,'order_id',v_order.id,'status','cancelled','released_reservations',v_released);
end;$$;
revoke all on function public.cancel_unpaid_seller_store_order(uuid,text) from public,anon;
grant execute on function public.cancel_unpaid_seller_store_order(uuid,text) to authenticated;
