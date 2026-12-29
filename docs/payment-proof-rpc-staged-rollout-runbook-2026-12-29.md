# Payment proof RPC staged rollout

**Status:** prepared in the feature branch; not applied to production and no Edge Function deployed by this runbook.

## Why this is staged

Production currently has the legacy three-argument `submit_payment_proof_atomic(uuid,text,text)` used by the deployed `submit-payment-proof` Edge Function. The branch implementation uses the four-argument RPC and binds the supplied user ID to the order row. Removing the old RPC before the Edge Function is updated would break customer proof submissions.

## Stage 1 — database compatibility migration

Apply `20261224270000_lock_down_payment_proof_submission.sql` first.

It:
- Revokes legacy three-argument RPC execution from `PUBLIC`, `anon`, and `authenticated`.
- Retains explicit `service_role` execution on the legacy function so the currently deployed Edge Function remains compatible during the transition.
- Creates the four-argument RPC with `search_path = ''`, a service-role-only grant, and order/user binding.
- Does not drop the legacy function.

After Stage 1, verify:
- `has_function_privilege('authenticated', 'public.submit_payment_proof_atomic(uuid,text,text)', 'EXECUTE')` is false.
- `has_function_privilege('service_role', 'public.submit_payment_proof_atomic(uuid,text,text)', 'EXECUTE')` is true.
- `has_function_privilege('authenticated', 'public.submit_payment_proof_atomic(uuid,text,text,uuid)', 'EXECUTE')` is false.
- `has_function_privilege('service_role', 'public.submit_payment_proof_atomic(uuid,text,text,uuid)', 'EXECUTE')` is true.

## Stage 2 — deploy Edge Function

Deploy the branch version of `supabase/functions/submit-payment-proof/index.ts` only after Stage 1 is confirmed. Keep JWT verification enabled.

Run an authenticated end-to-end test using a disposable test order and proof file:
1. A valid proof returns success and persists order/payment/audit state atomically.
2. A proof for another user's order is rejected.
3. A non-image/PDF signature mismatch is rejected.
4. Repeating the same request does not create duplicate payment state.
5. The customer cannot invoke either privileged RPC directly.
6. Failed submissions clean up their uncommitted private upload where possible.

Do not use a real customer order or production payment proof as a test fixture.

## Stage 3 — legacy RPC cleanup

Only after the deployed Edge Function version is confirmed to call the four-argument RPC and the end-to-end tests pass, execute this cleanup SQL in a separate approved production change:

```sql
drop function if exists public.submit_payment_proof_atomic(uuid, text, text);
```

Then re-run the four privilege checks (the legacy function should no longer resolve), the payment-proof contract audit, and the authenticated proof-submission smoke test.

## Rollback / stop conditions

- If Stage 1 fails, stop; do not deploy the Edge Function.
- If the Edge Function deploy fails, keep the legacy function in place with service-role-only execution; do not run Stage 3.
- If the new Edge Function cannot complete a proof submission, roll back the Edge Function to its prior version while retaining the legacy function. Do not restore browser execution privileges.
- Never deploy only one side of the RPC contract change.
