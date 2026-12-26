-- Verified full refunds for paid affiliate-attributed service enquiries.
-- Partial refunds are intentionally rejected until a prorated commission policy is approved.
create table if not exists public.affiliate_service_refunds (
  id uuid primary key default gen_random_uuid(),
  service_enquiry_id uuid not null references public.contact_messages(id) on delete restrict,
  affiliate_id uuid not null references public.affiliates(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null check (currency in ('PKR','USD','GBP','EUR')),
  refund_reference text not null check (char_length(btrim(refund_reference)) between 4 and 120),
  reason text not null check (char_length(btrim(reason)) between 10 and 500),
  verified_by uuid not null references auth.users(id) on delete restrict,
  verified_at timestamptz not null default now(),
  unique(service_enquiry_id),
  unique(refund_reference)
);
create unique index if not exists affiliate_service_refunds_reference_ci_uidx
  on public.affiliate_service_refunds(lower(refund_reference));

alter table public.affiliate_service_refunds enable row level security;
drop policy if exists "Admins read affiliate service refunds" on public.affiliate_service_refunds;
create policy "Admins read affiliate service refunds" on public.affiliate_service_refunds
for select to authenticated using ((select private.is_admin()));
revoke insert, update, delete on public.affiliate_service_refunds from public,anon,authenticated;
grant select on public.affiliate_service_refunds to authenticated;

alter table public.contact_messages
 add column if not exists service_refunded_at timestamptz,
 add column if not exists service_refund_reference text,
 add column if not exists service_refund_reason text;

create or replace function public.record_affiliate_service_refund(
 p_enquiry_id uuid,p_refund_reference text,p_reason text,p_admin_user_id uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare
 v_enquiry public.contact_messages%rowtype;
 v_conversion public.affiliate_conversions%rowtype;
 v_commission public.affiliate_commissions%rowtype;
 v_refund_id uuid;
 v_reserved boolean;
begin
 if p_enquiry_id is null or p_admin_user_id is null
   or char_length(btrim(coalesce(p_refund_reference,''))) not between 4 and 120
   or char_length(btrim(coalesce(p_reason,''))) not between 10 and 500 then
   raise exception 'Valid enquiry, refund reference and reason are required';
 end if;
 select * into v_enquiry from public.contact_messages where id=p_enquiry_id for update;
 if not found or v_enquiry.affiliate_id is null or v_enquiry.service_paid_at is null then
   raise exception 'A paid affiliate-attributed service enquiry is required';
 end if;
 if v_enquiry.service_refunded_at is not null then
   raise exception 'This service payment has already been refunded';
 end if;
 if v_enquiry.quoted_amount is null or v_enquiry.quoted_amount<=0 then
   raise exception 'A valid original paid amount is required';
 end if;
 if exists(select 1 from public.affiliate_service_refunds where lower(refund_reference)=lower(btrim(p_refund_reference))) then
   raise exception 'Refund reference has already been used';
 end if;
 insert into public.affiliate_service_refunds(service_enquiry_id,affiliate_id,amount,currency,refund_reference,reason,verified_by)
 values(p_enquiry_id,v_enquiry.affiliate_id,v_enquiry.quoted_amount,upper(coalesce(v_enquiry.quoted_currency,'PKR')),btrim(p_refund_reference),btrim(p_reason),p_admin_user_id)
 returning id into v_refund_id;
 update public.contact_messages set service_refunded_at=now(),service_refund_reference=btrim(p_refund_reference),service_refund_reason=btrim(p_reason)
 where id=p_enquiry_id;
 select * into v_conversion from public.affiliate_conversions where service_enquiry_id=p_enquiry_id for update;
 if found then
   update public.affiliate_conversions set reversed_at=coalesce(reversed_at,now()),reversal_reason='Verified full service refund: '||btrim(p_reason)
   where id=v_conversion.id;
   select * into v_commission from public.affiliate_commissions where conversion_id=v_conversion.id for update;
   if found then
     select exists(select 1 from public.affiliate_payout_commissions where commission_id=v_commission.id) into v_reserved;
     if v_commission.status in ('pending','approved') and not v_reserved then
       update public.affiliate_commissions set status='reversed',reversal_required=false,
         reversal_reason='Verified full service refund: '||btrim(p_reason),
         reversal_detected_at=coalesce(reversal_detected_at,now()),
         partner_visible_reason='This service commission was reversed because the customer received a verified full refund.'
       where id=v_commission.id;
     elsif v_commission.status='paid' or v_reserved then
       update public.affiliate_commissions set reversal_required=true,
         reversal_reason='Verified full service refund: '||btrim(p_reason),
         reversal_detected_at=coalesce(reversal_detected_at,now()),
         partner_visible_reason='A verified service refund requires administrator payout reconciliation. Contact MÉZORIA support.'
       where id=v_commission.id;
     end if;
   end if;
 end if;
 return jsonb_build_object('refund_id',v_refund_id,'commission_status',case when v_commission.id is null then 'no_commission' when v_commission.status='paid' or v_reserved then 'reconciliation_required' else 'reversed' end);
end $$;
revoke all on function public.record_affiliate_service_refund(uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.record_affiliate_service_refund(uuid,text,text,uuid) to service_role;
