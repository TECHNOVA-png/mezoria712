-- MÉZORIA seller order refund ledger. Records seller-confirmed refunds; it never transfers money.
create table if not exists public.seller_store_order_refunds (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 order_id uuid not null references public.seller_store_orders(id) on delete restrict,
 amount numeric(12,2) not null check(amount>0),
 currency text not null check(currency in ('PKR','USD')),
 refund_method text not null check(refund_method in ('cash','bank_transfer','mobile_wallet','card_processor','store_credit','other')),
 refund_reference text check(refund_reference is null or char_length(refund_reference)<=160),
 reason text not null check(char_length(btrim(reason)) between 3 and 1000),
 recorded_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now()
);
create index if not exists seller_store_order_refunds_order_idx on public.seller_store_order_refunds(store_id,order_id,created_at desc);
alter table public.seller_store_order_refunds enable row level security;
revoke all on public.seller_store_order_refunds from public,anon,authenticated;
grant select on public.seller_store_order_refunds to authenticated;
grant all on public.seller_store_order_refunds to service_role;
create policy "Store members read order refunds" on public.seller_store_order_refunds for select to authenticated using(private.is_active_seller_store_member(store_id));

create or replace function public.record_seller_store_order_refund(
 p_store_id uuid,p_order_id uuid,p_amount numeric,p_refund_method text,p_reason text,p_refund_reference text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid();v_role text;v_order record;v_refunded numeric(12,2);v_refund uuid;v_remaining numeric(12,2);
begin
 if v_user is null then raise exception 'Sign in required';end if;
 if p_amount is null or p_amount<=0 or p_amount>9999999999 then raise exception 'Enter a valid refund amount';end if;
 if p_refund_method not in ('cash','bank_transfer','mobile_wallet','card_processor','store_credit','other') then raise exception 'Choose a valid refund method';end if;
 if char_length(btrim(coalesce(p_reason,''))) not between 3 and 1000 then raise exception 'A refund reason is required';end if;
 select m.role into v_role from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_user and m.is_active for update;
 if coalesce(v_role,'') not in ('owner','manager') then raise exception 'Only store owners and managers can record order refunds';end if;
 select o.id,o.store_id,o.total,o.currency,o.payment_status,o.status into v_order
 from public.seller_store_orders o where o.id=p_order_id and o.store_id=p_store_id for update;
 if not found then raise exception 'Order not found for this store';end if;
 if v_order.payment_status<>'verified' then raise exception 'Only payment-verified orders can be refunded';end if;
 if v_order.status='cancelled' then raise exception 'Cancelled orders cannot receive a refund entry';end if;
 select coalesce(sum(r.amount),0) into v_refunded from public.seller_store_order_refunds r where r.store_id=p_store_id and r.order_id=p_order_id;
 v_remaining:=v_order.total-v_refunded;
 if p_amount>v_remaining then raise exception 'Refund exceeds the remaining refundable order balance';end if;
 insert into public.seller_store_order_refunds(store_id,order_id,amount,currency,refund_method,refund_reference,reason,recorded_by)
 values(p_store_id,p_order_id,p_amount,v_order.currency,p_refund_method,nullif(btrim(p_refund_reference),''),btrim(p_reason),v_user)
 returning id into v_refund;
 return jsonb_build_object('success',true,'refund_id',v_refund,'amount',p_amount,'currency',v_order.currency,'refunded_total',v_refunded+p_amount,'remaining_refundable',v_remaining-p_amount);
end; $$;
revoke all on function public.record_seller_store_order_refund(uuid,uuid,numeric,text,text,text) from public,anon;
grant execute on function public.record_seller_store_order_refund(uuid,uuid,numeric,text,text,text) to authenticated;
