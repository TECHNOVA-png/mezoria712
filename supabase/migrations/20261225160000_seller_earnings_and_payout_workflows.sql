-- Seller earnings ledger and manual payout review.
-- STAGED ONLY. No payout provider or production migration is activated here.

create index if not exists seller_store_payout_requests_pending_idx
  on public.seller_store_payout_requests(status,created_at)
  where status in ('requested','under_review','approved','processing');

-- Seller liability balance is calculated from seller_net, payout reserve/release/paid,
-- and explicit adjustments. order_gross/platform_fee are audit-only informational rows.
create or replace function private.post_seller_order_ledger(p_order_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_order public.seller_store_orders%rowtype;
  v_net numeric(12,2);
begin
  select * into v_order from public.seller_store_orders where id=p_order_id for update;
  if not found or v_order.payment_status <> 'verified' then return; end if;
  if v_order.platform_fee_amount is null or v_order.platform_fee_amount > v_order.total then
    raise exception 'Order fee snapshot is invalid; ledger posting refused' using errcode='23514';
  end if;
  v_net := v_order.total-v_order.platform_fee_amount;
  if v_net < 0 then raise exception 'Seller net cannot be negative' using errcode='23514'; end if;

  insert into public.seller_store_ledger_entries(store_id,order_id,entry_type,amount,currency,idempotency_key,metadata)
  values
    (v_order.store_id,v_order.id,'order_gross',v_order.total,v_order.currency,'order-gross:'||v_order.id::text,
      jsonb_build_object('order_number',v_order.order_number)),
    (v_order.store_id,v_order.id,'seller_net',v_net,v_order.currency,'seller-net:'||v_order.id::text,
      jsonb_build_object('payment_status','verified'))
  on conflict(idempotency_key) do nothing;
  if v_order.platform_fee_amount > 0 then
    insert into public.seller_store_ledger_entries(store_id,order_id,entry_type,amount,currency,idempotency_key,metadata)
    values(v_order.store_id,v_order.id,'platform_fee',v_order.platform_fee_amount,v_order.currency,
      'platform-fee:'||v_order.id::text,jsonb_build_object('fee_bps',v_order.platform_fee_bps_snapshot))
    on conflict(idempotency_key) do nothing;
  end if;
end;
$$;

create or replace function private.capture_seller_verified_order_ledger()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.payment_status='verified' and old.payment_status is distinct from 'verified' then
    perform private.post_seller_order_ledger(new.id);
  end if;
  return new;
end;
$$;
drop trigger if exists seller_order_verified_ledger_post on public.seller_store_orders;
create trigger seller_order_verified_ledger_post
after update of payment_status on public.seller_store_orders
for each row execute function private.capture_seller_verified_order_ledger();

create or replace function private.seller_store_balance(p_store_id uuid)
returns table(currency text,earned numeric(12,2),reserved numeric(12,2),paid numeric(12,2),available numeric(12,2))
language sql stable security definer set search_path = ''
as $$
  select e.currency,
    coalesce(sum(e.amount) filter(where e.entry_type='seller_net'),0)::numeric(12,2),
    coalesce(-sum(e.amount) filter(where e.entry_type in ('payout_reserve','payout_release')),0)::numeric(12,2),
    coalesce(-sum(e.amount) filter(where e.entry_type='payout_paid'),0)::numeric(12,2),
    coalesce(sum(e.amount) filter(where e.entry_type in ('seller_net','payout_release','adjustment_credit','payout_reserve','payout_paid','adjustment_debit')),0)::numeric(12,2)
  from public.seller_store_ledger_entries e
  where e.store_id=p_store_id
  group by e.currency
$$;

create or replace function public.get_seller_store_financial_summary(p_store_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid:=auth.uid(); v_rows jsonb;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id
    and m.user_id=v_actor and m.is_active=true and m.role in ('owner','manager','analyst')) then
    raise exception 'Seller finance access required' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('currency',b.currency,'earned',b.earned,
    'reserved',b.reserved,'paid',b.paid,'available',b.available)),'[]'::jsonb)
  into v_rows from private.seller_store_balance(p_store_id) b;
  return jsonb_build_object('store_id',p_store_id,'balances',v_rows);
end;
$$;

create or replace function public.create_seller_store_payout_request(
  p_store_id uuid,p_amount numeric,p_currency text,p_destination jsonb
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid:=auth.uid(); v_minimum numeric(12,2); v_available numeric(12,2);
  v_request_id uuid; v_destination jsonb;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_store_id is null or p_amount is null or p_amount<=0 or p_currency not in ('PKR','USD')
     or jsonb_typeof(p_destination)<>'object' or octet_length(p_destination::text)>4096 then
    raise exception 'Valid payout amount, currency and destination are required' using errcode='22023';
  end if;
  if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id
    and m.user_id=v_actor and m.is_active=true and m.role='owner') then
    raise exception 'Only the active store owner can request a payout' using errcode='42501';
  end if;
  if coalesce(p_destination->>'method','') not in ('bank_transfer','jazzcash','easypaisa','payoneer')
     or char_length(btrim(coalesce(p_destination->>'account_title',''))) not between 2 and 120
     or char_length(btrim(coalesce(p_destination->>'account_reference',''))) not between 4 and 160 then
    raise exception 'Payout destination needs a supported method, account title and account reference' using errcode='22023';
  end if;
  v_destination:=jsonb_build_object('method',p_destination->>'method',
    'account_title',btrim(p_destination->>'account_title'),
    'account_reference',btrim(p_destination->>'account_reference'),
    'provider_label',left(btrim(coalesce(p_destination->>'provider_label','')),80));
  select coalesce(c.payout_minimum,0) into v_minimum
    from public.seller_store_commerce_settings c where c.store_id=p_store_id;
  if not found then raise exception 'Payout settings are not configured' using errcode='55000'; end if;
  if p_amount<v_minimum then raise exception 'Payout amount is below the store minimum' using errcode='22023'; end if;
  perform 1 from public.seller_stores s where s.id=p_store_id and s.status='published' for update;
  if not found then raise exception 'Store is unavailable for payouts' using errcode='55000'; end if;
  select coalesce(b.available,0) into v_available from private.seller_store_balance(p_store_id) b
    where b.currency=p_currency;
  if coalesce(v_available,0)<p_amount then raise exception 'Insufficient available seller balance' using errcode='23514'; end if;
  insert into public.seller_store_payout_requests(store_id,requested_by,amount,currency,destination_snapshot)
  values(p_store_id,v_actor,p_amount,p_currency,v_destination) returning id into v_request_id;
  insert into public.seller_store_ledger_entries(store_id,payout_request_id,entry_type,amount,currency,idempotency_key,metadata)
  values(p_store_id,v_request_id,'payout_reserve',-p_amount,p_currency,
    'payout-reserve:'||v_request_id::text,jsonb_build_object('status','requested'));
  return jsonb_build_object('success',true,'payout_request_id',v_request_id,'status','requested');
end;
$$;

create or replace function public.review_seller_store_payout_request(
  p_request_id uuid,p_decision text,p_note text default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid:=auth.uid(); v_request public.seller_store_payout_requests%rowtype;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode='42501'; end if;
  if p_decision not in ('approve','reject') or (p_note is not null and char_length(p_note)>500)
     or (p_decision='reject' and char_length(btrim(coalesce(p_note,'')))<3) then
    raise exception 'Choose approve or reject; rejection requires a reason under 500 characters' using errcode='22023';
  end if;
  select * into v_request from public.seller_store_payout_requests where id=p_request_id for update;
  if not found or v_request.status not in ('requested','under_review') then
    raise exception 'Payout request is not awaiting review' using errcode='55000';
  end if;
  if p_decision='approve' then
    update public.seller_store_payout_requests set status='approved',review_note=nullif(btrim(coalesce(p_note,'')),''),
      reviewed_by=v_actor,reviewed_at=now(),updated_at=now() where id=p_request_id;
  else
    update public.seller_store_payout_requests set status='rejected',review_note=nullif(btrim(coalesce(p_note,'')),''),
      reviewed_by=v_actor,reviewed_at=now(),updated_at=now() where id=p_request_id;
    insert into public.seller_store_ledger_entries(store_id,payout_request_id,entry_type,amount,currency,idempotency_key,metadata)
    values(v_request.store_id,v_request.id,'payout_release',v_request.amount,v_request.currency,
      'payout-release:'||v_request.id::text,jsonb_build_object('reason','admin_rejected'));
  end if;
  return jsonb_build_object('success',true,'payout_request_id',p_request_id,'status',
    case when p_decision='approve' then 'approved' else 'rejected' end);
end;
$$;

create or replace function public.admin_mark_seller_store_payout_paid(
  p_request_id uuid,p_transfer_reference text,p_note text default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_actor uuid:=auth.uid(); v_request public.seller_store_payout_requests%rowtype;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode='42501'; end if;
  if char_length(btrim(coalesce(p_transfer_reference,''))) not between 4 and 160
     or (p_note is not null and char_length(p_note)>500) then
    raise exception 'A transfer reference and a note under 500 characters are required' using errcode='22023';
  end if;
  select * into v_request from public.seller_store_payout_requests where id=p_request_id for update;
  if not found or v_request.status<>'approved' then raise exception 'Only approved payouts can be marked paid' using errcode='55000'; end if;
  update public.seller_store_payout_requests set status='paid',
    review_note=concat_ws(' | ',nullif(btrim(coalesce(review_note,'')),''),'Transfer: '||btrim(p_transfer_reference),nullif(btrim(coalesce(p_note,'')),'')),
    updated_at=now() where id=p_request_id;
  insert into public.seller_store_ledger_entries(store_id,payout_request_id,entry_type,amount,currency,idempotency_key,metadata)
  values
    (v_request.store_id,v_request.id,'payout_release',v_request.amount,v_request.currency,
      'payout-paid-release:'||v_request.id::text,jsonb_build_object('reason','settled')),
    (v_request.store_id,v_request.id,'payout_paid',-v_request.amount,v_request.currency,
      'payout-paid:'||v_request.id::text,jsonb_build_object('transfer_reference',btrim(p_transfer_reference)));
  return jsonb_build_object('success',true,'payout_request_id',p_request_id,'status','paid');
end;
$$;

revoke all on function private.post_seller_order_ledger(uuid) from public,anon,authenticated;
revoke all on function private.capture_seller_verified_order_ledger() from public,anon,authenticated;
revoke all on function private.seller_store_balance(uuid) from public,anon,authenticated;
grant execute on function private.post_seller_order_ledger(uuid) to service_role;
revoke all on function public.get_seller_store_financial_summary(uuid) from public,anon;
revoke all on function public.create_seller_store_payout_request(uuid,numeric,text,jsonb) from public,anon;
revoke all on function public.review_seller_store_payout_request(uuid,text,text) from public,anon;
revoke all on function public.admin_mark_seller_store_payout_paid(uuid,text,text) from public,anon;
grant execute on function public.get_seller_store_financial_summary(uuid) to authenticated;
grant execute on function public.create_seller_store_payout_request(uuid,numeric,text,jsonb) to authenticated;
grant execute on function public.review_seller_store_payout_request(uuid,text,text) to authenticated;
grant execute on function public.admin_mark_seller_store_payout_paid(uuid,text,text) to authenticated;

comment on function public.get_seller_store_financial_summary(uuid) is
  'Seller finance summary; available balance excludes payout reservations and completed manual transfers.';
comment on function public.create_seller_store_payout_request(uuid,numeric,text,jsonb) is
  'Creates a manual seller payout request and reserves available funds; does not transfer money.';
comment on function public.admin_mark_seller_store_payout_paid(uuid,text,text) is
  'Admin records a manually completed payout with a transfer reference; no payment provider is called.';

create or replace function public.admin_list_seller_store_payout_requests()
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_rows jsonb;
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',p.id,'store_id',p.store_id,'store_name',s.name,'requested_by',p.requested_by,
    'amount',p.amount,'currency',p.currency,'destination',p.destination_snapshot,
    'status',p.status,'review_note',p.review_note,'created_at',p.created_at,
    'reviewed_at',p.reviewed_at
  ) order by p.created_at asc),'[]'::jsonb)
  into v_rows
  from public.seller_store_payout_requests p
  join public.seller_stores s on s.id=p.store_id
  where p.status in ('requested','under_review','approved');
  return v_rows;
end;
$$;
revoke all on function public.admin_list_seller_store_payout_requests() from public,anon;
grant execute on function public.admin_list_seller_store_payout_requests() to authenticated;
