-- Shared, privacy-preserving rate limiting for public Edge Functions.
create table if not exists private.edge_rate_limits (
  rate_key text primary key,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 0),
  expires_at timestamptz not null
);
alter table private.edge_rate_limits enable row level security;
revoke all on table private.edge_rate_limits from public, anon, authenticated;
create index if not exists edge_rate_limits_expires_at_idx on private.edge_rate_limits(expires_at);

create or replace function private.consume_edge_rate_limit(
  p_rate_key text,
  p_limit integer default 12,
  p_window_seconds integer default 60
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.now();
  v_count integer;
begin
  if p_rate_key is null or length(p_rate_key) < 32 or length(p_rate_key) > 128
     or p_limit < 1 or p_limit > 120
     or p_window_seconds < 1 or p_window_seconds > 3600 then
    raise exception 'Invalid rate limit arguments';
  end if;
  insert into private.edge_rate_limits(rate_key, window_started_at, request_count, expires_at)
  values (p_rate_key, v_now, 1, v_now + pg_catalog.make_interval(secs => p_window_seconds))
  on conflict (rate_key) do update
    set window_started_at = case when private.edge_rate_limits.expires_at <= v_now then v_now else private.edge_rate_limits.window_started_at end,
        request_count = case when private.edge_rate_limits.expires_at <= v_now then 1 else private.edge_rate_limits.request_count + 1 end,
        expires_at = case when private.edge_rate_limits.expires_at <= v_now then v_now + pg_catalog.make_interval(secs => p_window_seconds) else private.edge_rate_limits.expires_at end
  returning request_count into v_count;
  return v_count <= p_limit;
end;
$$;
revoke all on function private.consume_edge_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function private.consume_edge_rate_limit(text, integer, integer) to service_role;

-- Public API wrapper is callable only by service_role; the private table remains inaccessible.
create or replace function public.consume_edge_rate_limit(
  p_rate_key text,
  p_limit integer default 12,
  p_window_seconds integer default 60
) returns boolean
language sql
security definer
set search_path = ''
as $$
  select private.consume_edge_rate_limit(p_rate_key, p_limit, p_window_seconds);
$$;
revoke all on function public.consume_edge_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_edge_rate_limit(text, integer, integer) to service_role;
