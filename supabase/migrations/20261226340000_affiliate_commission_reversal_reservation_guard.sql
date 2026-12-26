-- Database-level guard closes the race between admin reversal and payout reservation.
-- The Edge Function performs a friendly pre-check; this trigger is the final authority.
create or replace function public.guard_affiliate_commission_reversal_reservation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'reversed'
     and old.status in ('pending','approved')
     and old.status is distinct from new.status
     and exists (
       select 1
       from public.affiliate_payout_commissions pc
       join public.affiliate_payouts p on p.id = pc.payout_id
       where pc.commission_id = old.id
         and p.status in ('requested','approved','paid')
     ) then
    raise exception using
      errcode = 'P0001',
      message = 'Commission is reserved by an active or paid payout and must be reconciled before reversal';
  end if;
  return new;
end;
$$;

revoke all on function public.guard_affiliate_commission_reversal_reservation() from public, anon, authenticated;
drop trigger if exists affiliate_commission_reversal_reservation_guard on public.affiliate_commissions;
create trigger affiliate_commission_reversal_reservation_guard
before update of status on public.affiliate_commissions
for each row execute function public.guard_affiliate_commission_reversal_reservation();
