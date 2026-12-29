# Payment proof RPC staged rollout

**Status:** four-argument RPC migration applied; legacy browser grant temporarily restored for compatibility with deployed Edge Function v7. No Edge Function deployed by this runbook.

## Why this is staged

Production currently has the legacy three-argument `submit_payment_proof_atomic(uuid,text,text)` used by the deployed `submit-payment-proof` Edge Function. The branch implementation uses the four-argument RPC and binds the supplied user ID to the order row. Removing the old RPC before the Edge Function is updated would break customer proof submissions.

## Stage 1 — database compatibility migration

Stage 1 (`20261224270000_lock_down_payment_proof_submission.sql`) is already applied. `20261229231000_restore_payment_proof_edge_compatibility.sql` was then applied to preserve current v7 customer submissions. Do not reapply Stage 1 until the new Edge Function is deployed and verified.

It:
- Revokes legacy three-argument RPC execution from `PUBLIC`, `anon`, and `authenticated`.
- Retains explicit `service_role` execution on the legacy function so the currently deployed Edge Function remains compatible during the transition.
- Creates the four-argument RPC with `search_path = ''`, a service-role-only grant, and order/user binding.
- Does not drop the legacy function.

Stage 1 was applied, but inspection of the actual deployed v7 function showed that it calls the legacy three-argument RPC through the authenticated user client. A follow-up compatibility migration therefore restored the authenticated grant and changed its explicit search path to `public` while preserving `anon` denial. This is temporary; do not claim legacy RPC browser access is currently revoked.

After the future post-deploy lockdown, verify:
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

## Stage 3 — revoke legacy browser execution after Edge Function deployment

After the new four-argument Edge Function is deployed and end-to-end tested, apply the separate post-deploy lockdown migration `20261229232000_lock_down_legacy_payment_proof_after_edge_deploy.sql`. This revokes `PUBLIC`, `anon`, and `authenticated` from the legacy three-argument RPC while retaining `service_role` compatibility for rollback. Verify authenticated execution is false and service-role execution is true. If the new Edge Function fails, restore the authenticated grant only as a temporary rollback and record the incident.

## Stage 4 — legacy RPC cleanup

Only after the deployed Edge Function version is confirmed to call the four-argument RPC, the legacy browser grant has been revoked, and end-to-end tests pass, execute this cleanup SQL in a separate approved production change:

```sql
drop function if exists public.submit_payment_proof_atomic(uuid, text, text);
```

Then re-run the four privilege checks (the legacy function should no longer resolve), the payment-proof contract audit, and the authenticated proof-submission smoke test.

## Rollback / stop conditions

- If Stage 1 fails, stop; do not deploy the Edge Function.
- If the Edge Function deploy fails, keep the legacy function in place with service-role-only execution; do not run Stage 3.
- If the new Edge Function cannot complete a proof submission, roll back the Edge Function to its prior version while retaining the legacy function. Do not restore browser execution privileges.
- Never deploy only one side of the RPC contract change.
