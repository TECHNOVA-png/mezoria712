-- Admin-managed campaigns with immutable attribution snapshots on conversions and commissions.
create table if not exists public.affiliate_campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 3 and 100),
  campaign_code text not null unique check (campaign_code ~ '^[A-Z0-9_-]{3,32}$'),
  description text not null default '' check (length(description) <= 500),
  commission_rate numeric(5,2) not null check (commission_rate > 0 and commission_rate <= 100),
  eligible_product_types text[] not null default array['digital','course','physical','service']::text[],
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  status text not null default 'active' check (status in ('active','paused','archived')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at),
  check (cardinality(eligible_product_types) > 0),
  check (eligible_product_types <@ array['digital','course','physical','service']::text[])
);
create index if not exists affiliate_campaigns_active_window_idx
  on public.affiliate_campaigns(status, starts_at, ends_at);

alter table public.affiliate_campaigns enable row level security;
drop policy if exists "Affiliate admins read campaigns" on public.affiliate_campaigns;
create policy "Affiliate admins read campaigns" on public.affiliate_campaigns
  for select to authenticated using ((select private.is_admin()));
drop policy if exists "Affiliate admins create campaigns" on public.affiliate_campaigns;
create policy "Affiliate admins create campaigns" on public.affiliate_campaigns
  for insert to authenticated with check ((select private.is_admin()) and (created_by is null or created_by = auth.uid()));
drop policy if exists "Affiliate admins update campaigns" on public.affiliate_campaigns;
create policy "Affiliate admins update campaigns" on public.affiliate_campaigns
  for update to authenticated using ((select private.is_admin())) with check ((select private.is_admin()));

alter table public.affiliate_clicks
  add column if not exists campaign_id uuid references public.affiliate_campaigns(id) on delete set null;
alter table public.affiliate_conversions
  add column if not exists campaign_id uuid references public.affiliate_campaigns(id) on delete set null;
alter table public.affiliate_commissions
  add column if not exists campaign_id uuid references public.affiliate_campaigns(id) on delete set null;
alter table public.contact_messages
  add column if not exists affiliate_campaign_code text,
  add column if not exists affiliate_campaign_id uuid references public.affiliate_campaigns(id) on delete set null;

create index if not exists affiliate_clicks_campaign_idx on public.affiliate_clicks(campaign_id, created_at);
create index if not exists affiliate_conversions_campaign_idx on public.affiliate_conversions(campaign_id, created_at);
create index if not exists affiliate_commissions_campaign_idx on public.affiliate_commissions(campaign_id, created_at);

create or replace function public.set_contact_message_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_affiliate public.affiliates%rowtype;
  v_campaign public.affiliate_campaigns%rowtype;
  v_code text;
  v_campaign_code text;
begin
  if auth.uid() is not null then new.user_id := auth.uid(); end if;
  new.affiliate_id := null;
  new.affiliate_campaign_id := null;
  v_code := upper(btrim(coalesce(new.affiliate_referral_code, '')));
  v_campaign_code := upper(btrim(coalesce(new.affiliate_campaign_code, '')));

  if v_code ~ '^[A-Z0-9_-]{3,64}$' then
    select * into v_affiliate from public.affiliates
    where referral_code = v_code and status = 'approved' limit 1;
    if found and (auth.uid() is null or v_affiliate.user_id <> auth.uid())
       and lower(btrim(coalesce(new.email, ''))) <> lower(btrim(coalesce(v_affiliate.email, ''))) then
      new.affiliate_id := v_affiliate.id;
      new.affiliate_referral_code := v_code;
    else
      new.affiliate_referral_code := null;
    end if;
  else
    new.affiliate_referral_code := null;
  end if;

  if new.affiliate_id is not null and v_campaign_code ~ '^[A-Z0-9_-]{3,32}$' then
    select * into v_campaign from public.affiliate_campaigns
    where campaign_code = v_campaign_code and status = 'active'
      and starts_at <= now() and (ends_at is null or ends_at > now())
      and 'service' = any(eligible_product_types)
    limit 1;
    if found then
      new.affiliate_campaign_id := v_campaign.id;
      new.affiliate_campaign_code := v_campaign_code;
    else
      new.affiliate_campaign_code := null;
    end if;
  else
    new.affiliate_campaign_code := null;
  end if;
  return new;
end;
$$;
