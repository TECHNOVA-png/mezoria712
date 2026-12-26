-- Privacy-minimised click abuse guard: store only a SHA-256 visitor token hash.
create table if not exists public.affiliate_click_rate_limits (
  affiliate_id uuid not null references public.affiliates(id) on delete cascade,
  visitor_hash text not null check (visitor_hash ~ '^[a-f0-9]{64}$'),
  window_started_at timestamptz not null default now(),
  click_count integer not null default 0 check (click_count >= 0),
  last_clicked_at timestamptz,
  primary key (affiliate_id, visitor_hash)
);
alter table public.affiliate_click_rate_limits enable row level security;
revoke all on public.affiliate_click_rate_limits from public, anon, authenticated;
grant all on public.affiliate_click_rate_limits to service_role;

create or replace function public.allow_affiliate_click(p_affiliate_id uuid, p_visitor_hash text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allowed boolean := false;
begin
  if p_affiliate_id is null or p_visitor_hash !~ '^[a-f0-9]{64}$' then
    return false;
  end if;
  if not exists (select 1 from public.affiliates where id = p_affiliate_id and status = 'approved') then
    return false;
  end if;

  delete from public.affiliate_click_rate_limits
  where last_clicked_at < now() - interval '7 days';

  insert into public.affiliate_click_rate_limits
    (affiliate_id, visitor_hash, window_started_at, click_count, last_clicked_at)
  values (p_affiliate_id, p_visitor_hash, now(), 1, now())
  on conflict (affiliate_id, visitor_hash) do update
    set window_started_at = case
          when public.affiliate_click_rate_limits.window_started_at < now() - interval '1 hour' then now()
          else public.affiliate_click_rate_limits.window_started_at end,
        click_count = case
          when public.affiliate_click_rate_limits.window_started_at < now() - interval '1 hour' then 1
          else public.affiliate_click_rate_limits.click_count + 1 end,
        last_clicked_at = now()
    where (public.affiliate_click_rate_limits.last_clicked_at is null
           or public.affiliate_click_rate_limits.last_clicked_at <= now() - interval '30 minutes')
      and (public.affiliate_click_rate_limits.window_started_at < now() - interval '1 hour'
           or public.affiliate_click_rate_limits.click_count < 10)
  returning true into v_allowed;

  return coalesce(v_allowed, false);
end;
$$;
revoke all on function public.allow_affiliate_click(uuid, text) from public, anon, authenticated;
grant execute on function public.allow_affiliate_click(uuid, text) to service_role;
