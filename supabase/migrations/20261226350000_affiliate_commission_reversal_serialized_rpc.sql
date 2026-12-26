-- Serialize admin commission reversals with payout requests using the same
-- affiliate-row lock order as request_affiliate_payout().
create or replace function public.admin_reverse_affiliate_commission(
  p_commission_id uuid,
  p_admin_user_id uuid,
  p_reason text
)
returns public.affiliate_commissions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_affiliate_id uuid;
  v_commission public.affiliate_commissions%rowtype;
begin
  if p_admin_user_id is null
     or nullif(btrim(coalesce(p_reason,'')),'') is null
     or char_length(btrim(p_reason)) < 10
     or char_length(btrim(p_reason)) > 500 then
    raise exception using errcode='22023', message='A valid admin and 10-500 character reversal reason are required';
  end if;

  if not exists (
    select 1 from public.user_roles ur
    where ur.user_id=p_admin_user_id and ur.role='admin'
  ) then
    raise exception using errcode='42501', message='Administrator access required';
  end if;

  select c.affiliate_id into v_affiliate_id
  from public.affiliate_commissions c
  where c.id=p_commission_id;
  if not found then
    raise exception using errcode='P0002', message='Commission not found';
  end if;

  -- Match payout RPC lock order: affiliate first, then commission.
  perform 1 from public.affiliates a where a.id=v_affiliate_id for update;
  if not found then
    raise exception using errcode='P0002', message='Affiliate account not found';
  end if;

  select * into v_commission
  from public.affiliate_commissions c
  where c.id=p_commission_id
  for update;
  if not found or v_commission.affiliate_id is distinct from v_affiliate_id then
    raise exception using errcode='P0002', message='Commission not found';
  end if;
  if v_commission.status not in ('pending','approved') then
    raise exception using errcode='P0001', message='Only pending or approved unpaid commissions can be reversed';
  end if;
  if exists (
    select 1 from public.affiliate_payout_commissions pc
    where pc.commission_id=p_commission_id
  ) then
    raise exception using errcode='P0001', message='Commission is reserved by a payout and must be reconciled before reversal';
  end if;

  update public.affiliate_commissions
  set status='reversed',
      reviewed_by=p_admin_user_id,
      reviewed_at=now(),
      partner_visible_reason=btrim(p_reason)
  where id=p_commission_id
  returning * into v_commission;

  return v_commission;
end;
$$;

revoke all on function public.admin_reverse_affiliate_commission(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.admin_reverse_affiliate_commission(uuid,uuid,text) to service_role;
