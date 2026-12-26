alter table public.affiliates
  add column if not exists promotional_rules_accepted_at timestamptz;

comment on column public.affiliates.promotional_rules_accepted_at is
  'Timestamp when the partner accepted the MÉZORIA promotional and conduct rules.';
