-- Allow partners to request one currency at a time instead of silently prioritizing PKR.
-- The server still derives the amount and reserves exact eligible commission rows.
drop function if exists public.request_affiliate_payout();
create function public.request_affiliate_payout(p_currency text)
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
  v_requested_currency text := nullif(upper(btrim(coalesce(p_currency,''))), '');
  v_available numeric(14,2);
  v_payout public.affiliate_payouts%rowtype;
  v_commission record;
  v_commission_ids uuid[] := '{}'::uuid[];
  v_commission_amounts numeric[] := '{}'::numeric[];
begin
  if v_requested_currency is null or v_requested_currency !~ '^[A-Z]{3}
    raise exception 'Choose a valid payout currency.';
  end if;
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
    and c.currency=v_requested_currency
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
revoke all on function public.request_affiliate_payout(text) from public, anon;
grant execute on function public.request_affiliate_payout(text) to authenticated;
 then
    raise exception 'Choose a valid payout currency.';
  end if;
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
    and (v_requested_currency is null or c.currency=v_requested_currency)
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
revoke all on function public.request_affiliate_payout(text) from public, anon;
grant execute on function public.request_affiliate_payout(text) to authenticated;
