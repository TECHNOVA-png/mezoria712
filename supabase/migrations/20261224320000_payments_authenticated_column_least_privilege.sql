-- Browser clients may read only the payment fields used by customer/admin views.
-- All payment mutations and sensitive verification metadata remain server-side.
-- Apply to a disposable Supabase project first; do not deploy to production
-- until nested PostgREST reads and the full payment lifecycle pass regression tests.

begin;

revoke all on table public.payments from public, anon, authenticated;
-- Table-level REVOKE does not remove separately granted column privileges.
revoke all privileges (raw_event) on table public.payments from public, anon, authenticated;

grant select (
  id,
  order_id,
  provider,
  status,
  amount,
  currency,
  provider_payment_id,
  created_at
) on table public.payments to authenticated;

-- No INSERT, UPDATE, DELETE, or raw_event privileges are granted to browser roles.
-- service_role retains its separately configured server-side access.
commit;
