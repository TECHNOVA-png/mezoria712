-- Allocate stable, sequential public partner IDs without trusting the browser.
-- The sequence is intentionally independent of affiliate row IDs.
create sequence if not exists public.mezoria_affiliate_id_seq
  as bigint
  minvalue 1
  start with 1
  increment by 1
  no cycle;

-- Existing production data currently includes mezoria_affiliate00001.
-- Start above any existing numeric suffix when this migration is first applied.
do $$
declare
  v_max bigint;
begin
  select coalesce(max((substring(public_id from '^mezoria_affiliate([0-9]+)$'))::bigint), 0)
    into v_max
  from public.affiliates
  where public_id ~ '^mezoria_(affiliate|official)[0-9]+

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
;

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
  select 'mezoria_affiliate' || lpad(nextval('public.mezoria_affiliate_id_seq')::text, 5, '0');
$$;

revoke all on function public.next_mezoria_affiliate_id() from public, anon, authenticated;
grant execute on function public.next_mezoria_affiliate_id() to service_role;
