-- Analyst accounts may access aggregate analytics, never store payout balances.
create or replace function public.get_seller_store_financial_summary(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_rows jsonb;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode='28000';
  end if;
  if p_store_id is null or not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id=p_store_id and m.user_id=v_actor
      and m.is_active=true and m.role in ('owner','manager')
  ) then
    raise exception 'Seller finance access required' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'currency',b.currency,'earned',b.earned,'reserved',b.reserved,
    'paid',b.paid,'available',b.available
  )),'[]'::jsonb)
  into v_rows from private.seller_store_balance(p_store_id) b;
  return jsonb_build_object('store_id',p_store_id,'balances',v_rows);
end;
$function$;
