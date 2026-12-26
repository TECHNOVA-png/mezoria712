alter table public.affiliates
  add column if not exists payout_details_updated_at timestamptz;
