-- Track the exact commissions reserved by each payout; never infer reservations
-- from unrelated historical payouts in the same currency.
create table if not exists public.affiliate_payout_commissions (
  payout_id uuid not null references public.affiliate_payouts(id) on delete restrict,
  commission_id uuid not null references public.affiliate_commissions(id) on delete restrict,
  affiliate_id uuid not null references public.affiliates(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null,
  created_at timestamptz not null default now(),
  primary key (payout_id, commission_id)
);
create index if not exists affiliate_payout_commissions_partner_idx
  on public.affiliate_payout_commissions(affiliate_id, created_at desc);
alter table public.affiliate_payout_commissions enable row level security;
drop policy if exists "Partners read own payout commission reservations" on public.affiliate_payout_commissions;
create policy "Partners read own payout commission reservations" on public.affiliate_payout_commissions
  for select to authenticated using (
    exists (select 1 from public.affiliates a where a.id = affiliate_id and a.user_id = auth.uid())
    or (select private.is_admin())
  );
revoke insert, update, delete on public.affiliate_payout_commissions from public, anon, authenticated;
grant select on public.affiliate_payout_commissions to authenticated;
grant all on public.affiliate_payout_commissions to service_role;

-- Backfill historical payouts in chronological order, allocating only commissions
-- that were already created and past their 14-day hold at each payout timestamp.
-- A payout with insufficient eligible history remains partially/unreserved and
-- is intentionally blocked by the paid-settlement reconciliation guard.
do $backfill$
declare
  v_payout record;
  v_commission record;
  v_reserved numeric(14,2);
  v_remaining numeric(14,2);
  v_take numeric(14,2);
begin
  for v_payout in
    select p.id,p.affiliate_id,p.currency,p.amount,p.created_at
    from public.affiliate_payouts p
    where p.status in ('requested','approved','paid')
      and not exists (
        select 1 from public.affiliate_payout_commissions pc
        where pc.payout_id=p.id
      )
    order by p.created_at,p.id
  loop
    v_remaining := round(v_payout.amount,2);

    for v_commission in
      select c.id,c.amount
      from public.affiliate_commissions c
      where c.affiliate_id=v_payout.affiliate_id
        and c.currency=v_payout.currency
        and c.status in ('approved','paid')
        and c.created_at<=v_payout.created_at
        and c.available_at<=v_payout.created_at
      order by c.created_at,c.id
      for update of c
    loop
      exit when v_remaining<=0;

      select coalesce(sum(pc.amount),0)
        into v_reserved
      from public.affiliate_payout_commissions pc
      where pc.commission_id=v_commission.id;

      v_take := least(
        v_remaining,
        greatest(round(v_commission.amount-v_reserved,2),0)
      );

      if v_take>0 then
        insert into public.affiliate_payout_commissions
          (payout_id,commission_id,affiliate_id,amount,currency)
        values
          (v_payout.id,v_commission.id,v_payout.affiliate_id,v_take,v_payout.currency)
        on conflict (payout_id,commission_id) do nothing;
        v_remaining := round(v_remaining-v_take,2);
      end if;
    end loop;
  end loop;
end;
$backfill$;

create or replace function public.request_affiliate_payout()
returns table (
  id uuid,
  affiliate_id uuid,
  amount numeric,
  currency text,
  status text,
  payout_method text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_affiliate public.affiliates%rowtype;
  v_currency text;
  v_available numeric(14,2);
  v_payout public.affiliate_payouts%rowtype;
  v_commission record;
  v_commission_ids uuid[] := '{}'::uuid[];
  v_commission_amounts numeric[] := '{}'::numeric[];
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into v_affiliate from public.affiliates where user_id = auth.uid() for update;
  if not found or v_affiliate.status <> 'approved' then raise exception 'Approved affiliate account required'; end if;
  if nullif(btrim(coalesce(v_affiliate.payout_method,'')),'') is null
     or nullif(btrim(coalesce(v_affiliate.payout_details,'')),'') is null then
    raise exception 'Add payout method and payout details to your verified partner profile first';
  end if;
  if exists (select 1 from public.affiliate_payouts
    where affiliate_id=v_affiliate.id and status in ('requested','approved')) then
    raise exception 'You already have a payout request awaiting review';
  end if;

  select c.currency,
    round(sum(greatest(c.amount-coalesce((
      select sum(pc.amount) from public.affiliate_payout_commissions pc where pc.commission_id=c.id
    ),0),0)),2)
    into v_currency,v_available
  from public.affiliate_commissions c
  where c.affiliate_id=v_affiliate.id and c.status='approved'
    and c.available_at<=now() and c.reversal_required=false
  group by c.currency
  having round(sum(greatest(c.amount-coalesce((
    select sum(pc.amount) from public.affiliate_payout_commissions pc where pc.commission_id=c.id
  ),0),0)),2)>0
  order by (c.currency='PKR') desc,c.currency
  limit 1;

  if v_currency is not null then
    for v_commission in
      select c.id,
        greatest(c.amount-coalesce((
          select sum(pc.amount) from public.affiliate_payout_commissions pc where pc.commission_id=c.id
        ),0),0) as remaining_amount
      from public.affiliate_commissions c
      where c.affiliate_id=v_affiliate.id and c.currency=v_currency
        and c.status='approved' and c.available_at<=now() and c.reversal_required=false
        and c.amount>coalesce((select sum(pc.amount) from public.affiliate_payout_commissions pc where pc.commission_id=c.id),0)
      order by c.created_at,c.id
      for update of c
    loop
      v_commission_ids := array_append(v_commission_ids,v_commission.id);
      v_commission_amounts := array_append(v_commission_amounts,v_commission.remaining_amount);
      v_available := coalesce(v_available,0);
    end loop;
    select round(coalesce(sum(x.amount),0),2) into v_available
      from unnest(v_commission_amounts) as x(amount);
  end if;

  if v_currency is null or coalesce(v_available,0)<=0 then
    raise exception 'No commission is currently available. Held or reversal-flagged commissions cannot be requested.';
  end if;

  insert into public.affiliate_payouts
    (affiliate_id,amount,currency,status,payout_method,payout_details,contact_email,contact_phone)
  values
    (v_affiliate.id,v_available,v_currency,'requested',
     v_affiliate.payout_method,v_affiliate.payout_details,
     v_affiliate.email,v_affiliate.phone)
  returning * into v_payout;

  insert into public.affiliate_payout_commissions(payout_id,commission_id,affiliate_id,amount,currency)
  select v_payout.id,x.commission_id,v_affiliate.id,x.amount,v_currency
  from unnest(v_commission_ids,v_commission_amounts) as x(commission_id,amount);

  if coalesce(array_length(v_commission_ids,1),0)=0 then raise exception 'No eligible commission rows remained to reserve'; end if;
  return query select v_payout.id,v_payout.affiliate_id,v_payout.amount,
    v_payout.currency,v_payout.status,v_payout.payout_method,v_payout.created_at;
end;
$$;
revoke all on function public.request_affiliate_payout() from public, anon;
grant execute on function public.request_affiliate_payout() to authenticated;

create or replace function public.reverse_affiliate_commissions_for_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
begin
  if new.status not in ('cancelled','refunded') or old.status is not distinct from new.status then
    return new;
  end if;
  v_reason := case when new.status = 'refunded'
    then 'The referred order was refunded. The associated commission was automatically reversed or flagged for payout reconciliation.'
    else 'The referred order was cancelled. The associated commission was automatically reversed or flagged for payout reconciliation.' end;

  update public.affiliate_conversions
    set reversed_at = coalesce(reversed_at, now()), reversal_reason = coalesce(reversal_reason, v_reason)
  where order_id = new.id and reversed_at is null;

  update public.affiliate_commissions c
    set status = case
          when c.status in ('pending','approved')
            and not exists (select 1 from public.affiliate_payout_commissions pc where pc.commission_id=c.id)
          then 'reversed' else c.status end,
        reversal_required = case
          when exists (select 1 from public.affiliate_payout_commissions pc where pc.commission_id=c.id)
            or c.status='paid' then true
          else c.reversal_required end,
        reversal_reason = v_reason,
        reversal_detected_at = coalesce(c.reversal_detected_at,now()),
        partner_visible_reason = case
          when c.status in ('pending','approved') and not exists (
            select 1 from public.affiliate_payout_commissions pc where pc.commission_id=c.id
          ) then v_reason
          when exists (select 1 from public.affiliate_payout_commissions pc where pc.commission_id=c.id) or c.status='paid'
            then 'Order refund/cancellation requires administrator payout reconciliation. Please contact MÉZORIA support.'
          else c.partner_visible_reason end
  where c.conversion_id in (select ac.id from public.affiliate_conversions ac where ac.order_id=new.id)
    and c.status in ('pending','approved','paid');
  return new;
end;
$$;
revoke all on function public.reverse_affiliate_commissions_for_order() from public, anon, authenticated;

-- Enforce payout reconciliation in the database too, closing the race between
-- an Edge Function check and a concurrent order refund.
create or replace function public.guard_affiliate_payout_paid()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reserved_total numeric(14,2);
  v_reserved_count integer;
  v_reversal_count integer;
  v_currency_count integer;
begin
  if new.status='paid' and old.status is distinct from 'paid' then
    perform 1
    from public.affiliate_commissions c
    join public.affiliate_payout_commissions pc on pc.commission_id=c.id
    where pc.payout_id=new.id
    for update of c;

    select count(*),round(coalesce(sum(pc.amount),0),2),
      count(*) filter (where c.reversal_required),
      count(*) filter (where pc.currency<>new.currency or c.currency<>new.currency)
    into v_reserved_count,v_reserved_total,v_reversal_count,v_currency_count
    from public.affiliate_payout_commissions pc
    join public.affiliate_commissions c on c.id=pc.commission_id
    where pc.payout_id=new.id;

    if coalesce(v_reserved_count,0)=0 or v_reserved_total is distinct from round(new.amount,2) then
      raise exception 'Payout commission reservations do not reconcile to the payout amount';
    end if;
    if v_reversal_count>0 then
      raise exception 'Payout contains a commission flagged for refund/cancellation reconciliation';
    end if;
    if v_currency_count>0 then
      raise exception 'Payout commission currency does not match the payout currency';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_affiliate_payout_paid() from public,anon,authenticated;
drop trigger if exists affiliate_payout_paid_reconciliation_guard on public.affiliate_payouts;
create trigger affiliate_payout_paid_reconciliation_guard
before update of status on public.affiliate_payouts
for each row execute function public.guard_affiliate_payout_paid();
