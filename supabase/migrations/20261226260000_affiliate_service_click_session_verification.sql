-- Service referrals must originate from the same verified 30-day click session.
alter table public.contact_messages
  add column if not exists affiliate_visitor_id uuid,
  add column if not exists affiliate_attributed_at timestamptz;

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
  v_visitor_id uuid;
begin
  if auth.uid() is not null then new.user_id := auth.uid(); end if;
  v_visitor_id := new.affiliate_visitor_id;
  new.affiliate_id := null;
  new.affiliate_campaign_id := null;
  new.affiliate_campaign_rate := null;
  new.affiliate_campaign_eligible_types := null;
  new.affiliate_visitor_id := null;
  new.affiliate_attributed_at := null;
  v_code := upper(btrim(coalesce(new.affiliate_referral_code, '')));
  v_campaign_code := upper(btrim(coalesce(new.affiliate_campaign_code, '')));

  if v_code ~ '^[A-Z0-9_-]{3,64}$' then
    select * into v_affiliate from public.affiliates
    where referral_code = v_code and status = 'approved' limit 1;
    if found and (auth.uid() is null or v_affiliate.user_id <> auth.uid())
       and lower(btrim(coalesce(new.email, ''))) <> lower(btrim(coalesce(v_affiliate.email, '')))
       and v_visitor_id is not null then
      new.affiliate_id := v_affiliate.id;
      new.affiliate_referral_code := v_code;
      new.affiliate_visitor_id := v_visitor_id;
      new.affiliate_attributed_at := now();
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
    limit 1;
    if found then
      new.affiliate_campaign_id := v_campaign.id;
      new.affiliate_campaign_rate := v_campaign.commission_rate;
      new.affiliate_campaign_eligible_types := v_campaign.eligible_product_types;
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
