-- Tighten seller refund input validation without changing historical records.
-- This function records a seller-confirmed refund; it never initiates a transfer.
create or replace function public.record_seller_store_order_refund(
 p_store_id uuid,p_order_id uuid,p_amount numeric,p_refund_method text,p_reason text,p_refund_reference text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_user uuid:=auth.uid();
 v_role text;
 v_order record;
 v_refunded numeric(12,2);
 v_refund uuid;
 v_remaining numeric(12,2);
begin
 if v_user is null then raise exception 'Sign in required' using errcode='28000';end if;
 if p_store_id is null or p_order_id is null then raise exception 'A store and order are required';end if;
 if p_amount is null or p_amount<=0 or p_amount>9999999999 then
  raise exception 'Enter a valid refund amount' using errcode='22023';
 end if;
 if p_refund_method is null or p_refund_method not in ('cash','bank_transfer','mobile_wallet','card_processor','store_credit','other') then
  raise exception 'Choose a valid refund method' using errcode='22023';
 end if;
 if char_length(btrim(coalesce(p_reason,''))) not between 3 and 1000 then
  raise exception 'A refund reason is required' using errcode='22023';
 end if;
 if p_refund_reference is not null and char_length(btrim(p_refund_reference))>160 then
  raise exception 'Refund reference must be 160 characters or fewer' using errcode='22023';
 end if;

 select m.role into v_role
 from public.seller_store_memberships m
 where m.store_id=p_store_id and m.user_id=v_user and m.is_active
 for update;
 if coalesce(v_role,'') not in ('owner','manager') then
  raise exception 'Only store owners and managers can record order refunds' using errcode='42501';
 end if;

 -- Lock the order before reading prior refunds to serialize concurrent refund attempts.
 select o.id,o.store_id,o.total,o.currency,o.payment_status,o.status into v_order
 from public.seller_store_orders o
 where o.id=p_order_id and o.store_id=p_store_id
 for update;
 if not found then raise exception 'Order not found for this store' using errcode='P0002';end if;
 if v_order.payment_status is distinct from 'verified' then
  raise exception 'Only payment-verified orders can be refunded' using errcode='23514';
 end if;
 if v_order.status is not distinct from 'cancelled' then
  raise exception 'Cancelled orders cannot receive a refund entry' using errcode='23514';
 end if;
 if v_order.total is null or v_order.total<=0 then
  raise exception 'Order total is invalid for refund processing' using errcode='23514';
 end if;

 select coalesce(sum(r.amount),0)::numeric(12,2) into v_refunded
 from public.seller_store_order_refunds r
 where r.store_id=p_store_id and r.order_id=p_order_id;
 v_remaining:=v_order.total-v_refunded;
 if v_remaining<=0 or p_amount>v_remaining then
  raise exception 'Refund exceeds the remaining refundable order balance' using errcode='23514';
 end if;

 insert into public.seller_store_order_refunds(
  store_id,order_id,amount,currency,refund_method,refund_reference,reason,recorded_by
 ) values (
  p_store_id,p_order_id,p_amount,v_order.currency,p_refund_method,
  nullif(btrim(p_refund_reference),''),btrim(p_reason),v_user
 ) returning id into v_refund;

 return jsonb_build_object(
  'success',true,'refund_id',v_refund,'amount',p_amount,'currency',v_order.currency,
  'refunded_total',v_refunded+p_amount,'remaining_refundable',v_remaining-p_amount
 );
end;
$$;

revoke all on function public.record_seller_store_order_refund(uuid,uuid,numeric,text,text,text) from public,anon;
grant execute on function public.record_seller_store_order_refund(uuid,uuid,numeric,text,text,text) to authenticated;
