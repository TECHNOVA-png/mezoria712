-- Attribute service enquiries to an approved affiliate without trusting a client-supplied affiliate ID.
-- A service enquiry is not a sale. Conversion/commission is created only by the admin payment-verification function.
alter table public.contact_messages
  add column if not exists affiliate_referral_code text,
  add column if not exists affiliate_id uuid references public.affiliates(id) on delete set null,
  add column if not exists service_invoice_reference text,
  add column if not exists service_payment_reference text,
  add column if not exists service_paid_at timestamptz,
  add column if not exists service_paid_verified_by uuid references auth.users(id) on delete set null;

alter table public.affiliate_conversions
  add column if not exists service_enquiry_id uuid references public.contact_messages(id) on delete set null;

-- A conversion belongs to either an order or one service enquiry.
alter table public.affiliate_conversions
  alter column order_id drop not null;

create unique index if not exists affiliate_conversions_service_enquiry_uidx
  on public.affiliate_conversions(service_enquiry_id)
  where service_enquiry_id is not null;

alter table public.affiliate_commissions
  add column if not exists commission_rate numeric(5,2);

alter table public.affiliate_commissions
  drop constraint if exists affiliate_commissions_commission_rate_check;

alter table public.affiliate_commissions
  add constraint affiliate_commissions_commission_rate_check
  check (commission_rate is null or (commission_rate >= 0 and commission_rate <= 100));

-- Resolve referral code server-side. Never accept affiliate_id from the browser.
create or replace function public.set_contact_message_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_affiliate public.affiliates%rowtype;
  v_code text;
begin
  if auth.uid() is not null then
    new.user_id := auth.uid();
  end if;

  new.affiliate_id := null;
  v_code := upper(btrim(coalesce(new.affiliate_referral_code, '')));
  if v_code ~ '^[A-Z0-9_-]{3,64}$' then
    select * into v_affiliate
    from public.affiliates
    where referral_code = v_code
      and status = 'approved'
    limit 1;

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
  return new;
end;
$$;

revoke all on function public.set_contact_message_owner() from public, anon, authenticated;
drop trigger if exists set_contact_message_owner_before_insert on public.contact_messages;
create trigger set_contact_message_owner_before_insert
before insert on public.contact_messages
for each row execute function public.set_contact_message_owner();

create index if not exists contact_messages_affiliate_paid_idx
  on public.contact_messages(affiliate_id, service_paid_at)
  where affiliate_id is not null;
