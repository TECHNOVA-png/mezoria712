-- Temporary compatibility restoration: deployed submit-payment-proof v7 calls the
-- legacy three-argument RPC through the authenticated user client. Keep this grant
-- until the reviewed four-argument Edge Function is explicitly deployed and tested.
alter function public.submit_payment_proof_atomic(uuid, text, text)
  set search_path = public;
grant execute on function public.submit_payment_proof_atomic(uuid, text, text)
  to authenticated;
