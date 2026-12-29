-- Apply only after submit-payment-proof has been deployed with the four-argument
-- service-role RPC and authenticated end-to-end tests have passed.
-- Keep service_role on the legacy signature temporarily for rollback compatibility.
revoke all on function public.submit_payment_proof_atomic(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_payment_proof_atomic(uuid, text, text)
  to service_role;
