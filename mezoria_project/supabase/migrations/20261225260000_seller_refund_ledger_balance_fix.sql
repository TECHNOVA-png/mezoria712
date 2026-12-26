-- Seller refund ledger integration.
-- A refund row represents a refund the seller says has actually been issued.
-- This records the seller-liability reversal only; it never sends money.

create or replace function private.seller_store_balance(p_store_id uuid)
returns table(currency text,earned numeric(12,2),reserved numeric(12,2),paid numeric(12,2),available numeric(12,2))
language sql stable security definer set search_path = ''
as $$
  select e.currency,
    coalesce(sum(e.amount) filter(where e.entry_type='seller_net'),0)::numeric(12,2),
    coalesce(-sum(e.amount) filter(where e.entry_type in ('payout_reserve','payout_release')),0)::numeric(12,2),
    coalesce(-sum(e.amount) filter(where e.entry_type='payout_paid'),0)::numeric(12,2),
    coalesce(sum(e.amount) filter(where e.entry_type in
      ('seller_net','refund_debit','payout_release','adjustment_credit','payout_reserve','payout_paid','adjustment_debit')),0)::numeric(12,2)
  from public.seller_store_ledger_entries e
  where e.store_id=p_store_id
  group by e.currency
$$;

create or replace function private.post_seller_refund_ledger()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.seller_store_orders%rowtype;
  v_refunded numeric(12,2);
  v_seller_net numeric(12,2);
  v_seller_reversal numeric(12,2);
begin
  select * into v_order from public.seller_store_orders
    where id=new.order_id and store_id=new.store_id for update;
  if not found or v_order.payment_status not in ('verified','refunded') then
    raise exception 'Refund ledger requires a payment-verified order' using errcode='23514';
  end if;
  if new.currency<>v_order.currency then
    raise exception 'Refund currency must match the original order' using errcode='23514';
  end if;

  select coalesce(sum(r.amount),0)::numeric(12,2) into v_refunded
    from public.seller_store_order_refunds r
    where r.order_id=new.order_id and r.store_id=new.store_id;

  if v_order.total<=0 or coalesce(v_order.platform_fee_amount,0)>v_order.total then
    raise exception 'Original order fee snapshot is invalid' using errcode='23514';
  end if;

  v_seller_net:=v_order.total-coalesce(v_order.platform_fee_amount,0);
  v_seller_reversal:=round((new.amount*v_seller_net)/v_order.total,2);

  insert into public.seller_store_ledger_entries(
    store_id,order_id,entry_type,amount,currency,idempotency_key,metadata
  ) values (
    new.store_id,new.order_id,'refund_debit',-v_seller_reversal,new.currency,
    'seller-refund:'||new.id::text,
    jsonb_build_object('refund_id',new.id,'gross_refund',new.amount,
      'seller_net_reversal',v_seller_reversal,'refund_method',new.refund_method)
  ) on conflict(idempotency_key) do nothing;

  if v_refunded>=v_order.total then
    update public.seller_store_orders
      set status='refunded',payment_status='refunded',updated_at=now()
      where id=new.order_id and store_id=new.store_id;
  end if;
  return new;
end;
$$;

drop trigger if exists seller_store_refund_ledger_post on public.seller_store_order_refunds;
create trigger seller_store_refund_ledger_post
after insert on public.seller_store_order_refunds
for each row execute function private.post_seller_refund_ledger();

revoke all on function private.post_seller_refund_ledger() from public,anon,authenticated;
grant execute on function private.post_seller_refund_ledger() to service_role;
revoke all on function private.seller_store_balance(uuid) from public,anon,authenticated;
grant execute on function private.seller_store_balance(uuid) to service_role;

comment on function private.seller_store_balance(uuid) is
  'Seller liability balance includes proportional seller-net refund reversals; ledger remains append-only.';
