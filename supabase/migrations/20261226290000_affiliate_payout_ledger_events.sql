-- Extend the immutable partner ledger to include payout reservation lifecycle events.
alter table public.affiliate_commission_events
  drop constraint if exists affiliate_commission_events_event_type_check;
alter table public.affiliate_commission_events
  add constraint affiliate_commission_events_event_type_check
  check (event_type in ('created','status_changed','reversal_flagged','details_changed','payout_reserved','payout_released','payout_paid'));

create or replace function public.log_affiliate_payout_commission_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_reason text;
  v_commission public.affiliate_commissions%rowtype;
begin
  if tg_op='INSERT' then
    select * into v_commission from public.affiliate_commissions where id=new.commission_id;
    select status into v_status from public.affiliate_payouts where id=new.payout_id;
    v_reason := 'Commission reserved in payout request ' || new.payout_id::text || '.';
    insert into public.affiliate_commission_events
      (commission_id,affiliate_id,event_type,previous_status,new_status,amount,currency,actor_user_id,reason)
    values (new.commission_id,new.affiliate_id,'payout_reserved',v_commission.status,v_commission.status,
      new.amount,new.currency,auth.uid(),v_reason);
    return new;
  end if;

  select * into v_commission from public.affiliate_commissions where id=old.commission_id;
  select status into v_status from public.affiliate_payouts where id=old.payout_id;
  insert into public.affiliate_commission_events
    (commission_id,affiliate_id,event_type,previous_status,new_status,amount,currency,actor_user_id,reason)
  values (old.commission_id,old.affiliate_id,'payout_released',v_commission.status,v_commission.status,
    old.amount,old.currency,auth.uid(),
    'Commission reservation released after payout request ' || old.payout_id::text || ' was rejected or reconciled.');
  return old;
end;
$$;
revoke all on function public.log_affiliate_payout_commission_event() from public,anon,authenticated;
drop trigger if exists affiliate_payout_commission_ledger_after_write on public.affiliate_payout_commissions;
create trigger affiliate_payout_commission_ledger_after_write
after insert or delete on public.affiliate_payout_commissions
for each row execute function public.log_affiliate_payout_commission_event();

create or replace function public.log_affiliate_payout_paid_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_commission record;
begin
  if new.status='paid' and old.status is distinct from 'paid' then
    for v_commission in
      select pc.commission_id,pc.affiliate_id,pc.amount,pc.currency,c.status
      from public.affiliate_payout_commissions pc
      join public.affiliate_commissions c on c.id=pc.commission_id
      where pc.payout_id=new.id
    loop
      insert into public.affiliate_commission_events
        (commission_id,affiliate_id,event_type,previous_status,new_status,amount,currency,actor_user_id,reason)
      values
        (v_commission.commission_id,v_commission.affiliate_id,'payout_paid',
         v_commission.status,v_commission.status,v_commission.amount,v_commission.currency,
         coalesce(auth.uid(),new.reviewed_by),'Payout recorded as paid. Transaction reference is stored on the payout record.');
    end loop;
  end if;
  return new;
end;
$$;
revoke all on function public.log_affiliate_payout_paid_events() from public,anon,authenticated;
drop trigger if exists affiliate_payout_paid_ledger_after_update on public.affiliate_payouts;
create trigger affiliate_payout_paid_ledger_after_update
after update of status on public.affiliate_payouts
for each row execute function public.log_affiliate_payout_paid_events();
