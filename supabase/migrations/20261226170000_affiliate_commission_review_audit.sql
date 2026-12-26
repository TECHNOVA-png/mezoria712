alter table public.affiliate_commissions
  add column if not exists partner_visible_reason text,
  add column if not exists reviewed_by uuid references auth.users(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

alter table public.affiliate_commissions
  drop constraint if exists affiliate_commissions_partner_visible_reason_length_check;

alter table public.affiliate_commissions
  add constraint affiliate_commissions_partner_visible_reason_length_check
  check (partner_visible_reason is null or char_length(partner_visible_reason) between 10 and 500);
