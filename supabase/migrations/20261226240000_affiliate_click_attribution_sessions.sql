-- A verified click creates a 30-day first-party attribution session.
-- Only hashed random browser tokens are stored; no IP address or raw visitor ID is retained.
create table if not exists public.affiliate_referral_sessions (
  affiliate_id uuid not null references public.affiliates(id) on delete cascade,
  visitor_hash text not null check (visitor_hash ~ '^[a-f0-9]{64}$'),
  campaign_id uuid references public.affiliate_campaigns(id) on delete set null,
  campaign_code text,
  campaign_rate numeric(5,2),
  campaign_eligible_types text[],
  first_clicked_at timestamptz not null default now(),
  last_clicked_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days'),
  primary key (affiliate_id, visitor_hash),
  check (campaign_rate is null or (campaign_rate > 0 and campaign_rate <= 100)),
  check (campaign_eligible_types is null or campaign_eligible_types <@ array['digital','course','physical','service']::text[])
);
alter table public.affiliate_referral_sessions enable row level security;
revoke all on public.affiliate_referral_sessions from public, anon, authenticated;
grant all on public.affiliate_referral_sessions to service_role;
create index if not exists affiliate_referral_sessions_expiry_idx
  on public.affiliate_referral_sessions(expires_at);
