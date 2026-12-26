-- Membership lifecycle primitives.
-- Expiry is idempotent; scheduling and customer notifications are intentionally separate.
create or replace function public.expire_memberships(p_as_of timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  if p_as_of is null then
    raise exception 'Reference timestamp is required' using errcode = '22023';
  end if;

  with expired as (
    update public.memberships
       set status = 'expired',
           updated_at = p_as_of
     where status = 'active'
       and ends_at is not null
       and ends_at <= p_as_of
    returning id, user_id, plan_id, ends_at
  )
  insert into public.audit_logs
    (actor_user_id, action, entity_type, entity_id, details)
  select null,
         'membership_expired',
         'membership',
         id::text,
         jsonb_build_object(
           'user_id', user_id,
           'plan_id', plan_id,
           'ends_at', ends_at,
           'expired_at', p_as_of,
           'source', 'expire_memberships'
         )
    from expired;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.expire_memberships(timestamptz) from public, anon, authenticated;
grant execute on function public.expire_memberships(timestamptz) to service_role;

create or replace view public.memberships_due_for_renewal as
select
  m.id as membership_id,
  m.user_id,
  m.plan_id,
  m.ends_at,
  greatest(0, ceil(extract(epoch from (m.ends_at - now())) / 86400.0))::integer
    as days_remaining
from public.memberships m
where m.status = 'active'
  and m.ends_at is not null
  and m.ends_at > now()
  and m.ends_at <= now() + interval '7 days';

revoke all on public.memberships_due_for_renewal from public, anon, authenticated;
grant select on public.memberships_due_for_renewal to service_role;
