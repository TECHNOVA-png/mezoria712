-- Atomic affiliate payout request: derive the amount from approved commissions
-- while holding the affiliate row lock; never accept a client-supplied amount.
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
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select * into v_affiliate
  from public.affiliates
  where user_id = auth.uid()
  for update;

  if not found or v_affiliate.status <> 'approved' then
    raise exception 'Approved affiliate account required';
  end if;
  if nullif(btrim(coalesce(v_affiliate.payout_method,'')),'') is null
     or nullif(btrim(coalesce(v_affiliate.payout_details,'')),'') is null then
    raise exception 'Add payout method and payout details to your partner profile first';
  end if;
  if exists (
    select 1 from public.affiliate_payouts
    where affiliate_id=v_affiliate.id and status in ('requested','approved')
  ) then
    raise exception 'You already have a payout request awaiting review';
  end if;

  -- A request is created for one currency at a time. Prefer PKR when
  -- available; otherwise use the first currency with a positive payable balance.
  select c.currency,
         round(coalesce(sum(c.amount),0) -
           coalesce((select sum(p.amount) from public.affiliate_payouts p
             where p.affiliate_id=v_affiliate.id
               and p.currency=c.currency
               and p.status in ('requested','approved','paid')),0),2)
    into v_currency,v_available
  from public.affiliate_commissions c
  where c.affiliate_id=v_affiliate.id and c.status='approved'
  group by c.currency
  having round(coalesce(sum(c.amount),0) -
           coalesce((select sum(p.amount) from public.affiliate_payouts p
             where p.affiliate_id=v_affiliate.id
               and p.currency=c.currency
               and p.status in ('requested','approved','paid')),0),2) > 0
  order by (c.currency='PKR') desc, c.currency
  limit 1;

  if v_currency is null or coalesce(v_available,0)<=0 then
    raise exception 'No approved commission balance is currently available';
  end if;

  insert into public.affiliate_payouts
    (affiliate_id,amount,currency,status,payout_method,payout_details,contact_email,contact_phone)
  values
    (v_affiliate.id,v_available,v_currency,'requested',
     v_affiliate.payout_method,v_affiliate.payout_details,
     v_affiliate.email,v_affiliate.phone)
  returning * into v_payout;

  return query select v_payout.id,v_payout.affiliate_id,v_payout.amount,
    v_payout.currency,v_payout.status,v_payout.payout_method,v_payout.created_at;
end;
$$;

revoke all on function public.request_affiliate_payout() from public, anon;
grant execute on function public.request_affiliate_payout() to authenticated;
