-- Persistent daily request quota for the public MÉZORIA AI tutor.
-- The Edge Function supplies an HMAC-SHA256 subject hash; raw IPs are never stored.
create table if not exists public.ai_tutor_usage (
  quota_row_date date not null,
  subject_hash text not null check (subject_hash ~ '^[0-9a-f]{64}$'),
  request_count integer not null default 0 check (request_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (quota_row_date, subject_hash)
);

alter table public.ai_tutor_usage enable row level security;
revoke all on table public.ai_tutor_usage from public, anon, authenticated;
grant select, insert, update, delete on table public.ai_tutor_usage to service_role;

create or replace function public.consume_ai_tutor_quota(
  p_subject_hash text,
  p_daily_limit integer default 40,
  p_as_of timestamptz default now()
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_date date;
  v_count integer;
  v_allowed boolean;
begin
  if p_as_of is null then
    raise exception 'Quota reference time is required' using errcode = '22023';
  end if;
  v_date := (p_as_of at time zone 'UTC')::date;

  if p_subject_hash is null or p_subject_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid quota subject hash' using errcode = '22023';
  end if;
  if p_daily_limit is null or p_daily_limit < 1 or p_daily_limit > 1000 then
    raise exception 'Invalid daily quota limit' using errcode = '22023';
  end if;

  insert into public.ai_tutor_usage as quota_row
    (quota_row_date, subject_hash, request_count, updated_at)
  values
    (v_date, p_subject_hash, 1, p_as_of)
  on conflict (quota_row_date, subject_hash) do update
    set request_count = quota_row.request_count + 1,
        updated_at = excluded.updated_at
    where quota_row.request_count < p_daily_limit
  returning request_count into v_count;

  v_allowed := found;

  if not v_allowed then
    select quota_row.request_count into v_count
    from public.ai_tutor_usage as quota_row
    where quota_row.quota_row_date = v_date
      and quota_row.subject_hash = p_subject_hash;
  end if;

  return jsonb_build_object(
    'allowed', v_allowed,
    'used', coalesce(v_count, 0),
    'limit', p_daily_limit,
    'resets_at', ((v_date + 1)::timestamp at time zone 'UTC')
  );
end;
$$;

revoke all on function public.consume_ai_tutor_quota(text, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.consume_ai_tutor_quota(text, integer, timestamptz) to service_role;

-- Remove pseudonymous quota subjects after a fixed 90-day retention window.
-- Invoke from a trusted scheduler/operations job; pg_cron is not enabled by default.
create or replace function public.purge_ai_tutor_usage()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deleted bigint;
begin
  delete from public.ai_tutor_usage
  where quota_row_date < ((now() at time zone 'UTC')::date - 90);

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.purge_ai_tutor_usage() from public, anon, authenticated;
grant execute on function public.purge_ai_tutor_usage() to service_role;

comment on function public.purge_ai_tutor_usage() is
  'Deletes AI Tutor pseudonymous daily quota rows older than 90 UTC days; callable only by service_role.';
