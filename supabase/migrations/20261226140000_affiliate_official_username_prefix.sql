-- Change the partner-facing promotional username to the brand's requested format.
-- Preserve the existing sequence and continue above IDs issued with either legacy prefix.
do $$
declare
  v_max bigint;
begin
  select coalesce(max((substring(public_id from '^mezoria_(?:affiliate|official)([0-9]+)$'))::bigint), 0)
    into v_max
  from public.affiliates
  where public_id ~ '^mezoria_(affiliate|official)[0-9]+$';

  if v_max > 0 then
    perform setval('public.mezoria_affiliate_id_seq', v_max, true);
  end if;
end;
$$;

create or replace function public.next_mezoria_affiliate_id()
returns text
language sql
security definer
set search_path = ''
as $$
  select 'mezoria_official' || lpad(nextval('public.mezoria_affiliate_id_seq')::text, 5, '0');
$$;

revoke all on function public.next_mezoria_affiliate_id() from public, anon, authenticated;
grant execute on function public.next_mezoria_affiliate_id() to service_role;
