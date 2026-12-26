-- Immutable affiliate commission ledger plus automatic order cancellation/refund reversals.
alter table public.affiliate_commissions
  add column if not exists reversal_required boolean not null default false,
  add column if not exists reversal_reason text,
  add column if not exists reversal_detected_at timestamptz;

alter table public.affiliate_conversions
  add column if not exists reversed_at timestamptz,
  add column if not exists reversal_reason text;

create table if not exists public.affiliate_commission_events (
  id uuid primary key default gen_random_uuid(),
  commission_id uuid not null references public.affiliate_commissions(id) on delete restrict,
  affiliate_id uuid not null references public.affiliates(id) on delete restrict,
  event_type text not null check (event_type in ('created','status_changed','reversal_flagged','details_changed')),
  previous_status text,
  new_status text,
  amount numeric(14,2) not null,
  currency text not null,
  actor_user_id uuid references auth.users(id) on delete set null,
  reason text,
  created_at timestamptz not null default now()
);
create index if not exists affiliate_commission_events_partner_date_idx
  on public.affiliate_commission_events(affiliate_id, created_at desc);
create index if not exists affiliate_commission_events_commission_idx
  on public.affiliate_commission_events(commission_id, created_at desc);

alter table public.affiliate_commission_events enable row level security;
drop policy if exists "Affiliates read own commission events" on public.affiliate_commission_events;
create policy "Affiliates read own commission events" on public.affiliate_commission_events
  for select to authenticated using (
    exists (select 1 from public.affiliates a where a.id = affiliate_id and a.user_id = auth.uid())
    or (select private.is_admin())
  );
revoke insert, update, delete on public.affiliate_commission_events from public, anon, authenticated;
grant select on public.affiliate_commission_events to authenticated;

create or replace function public.log_affiliate_commission_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event text;
  v_previous text;
  v_new text;
begin
  if tg_op = 'INSERT' then
    v_event := 'created';
    v_previous := null;
    v_new := new.status;
  else
    v_previous := old.status;
    v_new := new.status;
    if old.status is distinct from new.status then
      v_event := 'status_changed';
    elsif old.reversal_required is distinct from new.reversal_required then
      v_event := 'reversal_flagged';
    else
      v_event := 'details_changed';
    end if;
  end if;

  insert into public.affiliate_commission_events
    (commission_id, affiliate_id, event_type, previous_status, new_status, amount, currency, actor_user_id, reason)
  values
    (new.id, new.affiliate_id, v_event, v_previous, v_new, new.amount, new.currency,
     coalesce(auth.uid(), new.reviewed_by), nullif(btrim(coalesce(new.partner_visible_reason, new.reversal_reason, '')), ''));

  return new;
end;
$$;
revoke all on function public.log_affiliate_commission_event() from public, anon, authenticated;
drop trigger if exists affiliate_commission_ledger_after_write on public.affiliate_commissions;
create trigger affiliate_commission_ledger_after_write
after insert or update on public.affiliate_commissions
for each row execute function public.log_affiliate_commission_event();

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
    set reversed_at = coalesce(reversed_at, now()),
        reversal_reason = coalesce(reversal_reason, v_reason)
  where order_id = new.id and reversed_at is null;

  update public.affiliate_commissions c
    set status = case
          when c.status in ('pending','approved')
            and not exists (
              select 1 from public.affiliate_payouts p
              where p.affiliate_id = c.affiliate_id
                and p.currency = c.currency
                and p.status in ('requested','approved','paid')
            )
          then 'reversed'
          else c.status
        end,
        reversal_required = case
          when c.status in ('pending','approved')
            and exists (
              select 1 from public.affiliate_payouts p
              where p.affiliate_id = c.affiliate_id
                and p.currency = c.currency
                and p.status in ('requested','approved','paid')
            )
          then true
          when c.status = 'paid' then true
          else c.reversal_required
        end,
        reversal_reason = v_reason,
        reversal_detected_at = coalesce(c.reversal_detected_at, now()),
        partner_visible_reason = case
          when c.status = 'pending' or c.status = 'approved'
            then v_reason
          when c.status = 'paid' or c.reversal_required
            then 'Order refund/cancellation requires administrator payout reconciliation. Please contact MÉZORIA support.'
          else c.partner_visible_reason
        end
  where c.conversion_id in (
    select ac.id from public.affiliate_conversions ac where ac.order_id = new.id
  )
    and c.status in ('pending','approved','paid');

  return new;
end;
$$;
revoke all on function public.reverse_affiliate_commissions_for_order() from public, anon, authenticated;
drop trigger if exists affiliate_order_reversal_after_status_change on public.orders;
create trigger affiliate_order_reversal_after_status_change
after update of status on public.orders
for each row execute function public.reverse_affiliate_commissions_for_order();
