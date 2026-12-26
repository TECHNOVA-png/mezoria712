-- Reject a payout and release its exact commission reservations in one transaction.
-- The Edge Function authenticates the administrator before invoking this
-- service-role-only RPC; the actor is persisted for the immutable ledger events.
create or replace function public.reject_affiliate_payout(
  p_payout_id uuid,
  p_admin_user_id uuid,
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payout public.affiliate_payouts%rowtype;
begin
  if p_payout_id is null or p_admin_user_id is null then
    raise exception 'Payout and administrator are required';
  end if;

  select * into v_payout
  from public.affiliate_payouts
  where id = p_payout_id
  for update;

  if not found then
    raise exception 'Payout request not found';
  end if;
  if v_payout.status not in ('requested','approved') then
    raise exception 'Payout request is not rejectable';
  end if;

  update public.affiliate_payouts
  set status = 'rejected',
      reviewed_by = p_admin_user_id,
      reviewed_at = now(),
      admin_note = nullif(left(coalesce(p_admin_note,''),1000),'')
  where id = p_payout_id
  returning * into v_payout;

  -- Reservation DELETE triggers append payout_released events. Any failure
  -- rolls back both the payout decision and every release.
  delete from public.affiliate_payout_commissions
  where payout_id = p_payout_id;

  return to_jsonb(v_payout);
end;
$$;

revoke all on function public.reject_affiliate_payout(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.reject_affiliate_payout(uuid,uuid,text) to service_role;

-- Preserve the authenticated admin actor when a service-role RPC performs
-- the reservation release and auth.uid() is null inside the database.
create or replace function public.log_affiliate_payout_commission_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_commission public.affiliate_commissions%rowtype;
begin
  if tg_op='INSERT' then
    select * into v_commission from public.affiliate_commissions where id=new.commission_id;
    select reviewed_by into v_actor from public.affiliate_payouts where id=new.payout_id;
    insert into public.affiliate_commission_events
      (commission_id,affiliate_id,event_type,previous_status,new_status,amount,currency,actor_user_id,reason)
    values (new.commission_id,new.affiliate_id,'payout_reserved',v_commission.status,v_commission.status,
      new.amount,new.currency,coalesce(auth.uid(),v_actor),
      'Commission reserved in payout request ' || new.payout_id::text || '.');
    return new;
  end if;

  select * into v_commission from public.affiliate_commissions where id=old.commission_id;
  select reviewed_by into v_actor from public.affiliate_payouts where id=old.payout_id;
  insert into public.affiliate_commission_events
    (commission_id,affiliate_id,event_type,previous_status,new_status,amount,currency,actor_user_id,reason)
  values (old.commission_id,old.affiliate_id,'payout_released',v_commission.status,v_commission.status,
    old.amount,old.currency,coalesce(auth.uid(),v_actor),
    'Commission reservation released after payout request ' || old.payout_id::text || ' was rejected or reconciled.');
  return old;
end;
$$;
revoke all on function public.log_affiliate_payout_commission_event() from public,anon,authenticated;
