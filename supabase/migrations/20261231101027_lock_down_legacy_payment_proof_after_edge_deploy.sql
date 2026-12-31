-- The deployed submit-payment-proof Edge Function v10 uses the four-argument
-- service-role-only RPC and validates ownership, storage metadata, file signature,
-- size, and request shape before invoking it. Revoke the obsolete browser-callable
-- three-argument RPC while preserving service-role compatibility for rollback.
revoke all on function public.submit_payment_proof_atomic(uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_payment_proof_atomic(uuid, text, text)
  to service_role;
