# MÉZORIA staging release acceptance

This checklist is for a disposable Supabase staging project and a non-production Vercel preview. It is not permission to deploy to production.

## Hard safety rules

- Never run negative-path checkout, payment, cancellation, refund, inventory, or account-deletion tests against production.
- Use synthetic users, synthetic products/courses, and test-only payment references. Do not copy customer records, payment proofs, secrets, or private course files from production.
- Keep payment methods in manual-review mode. No test should trigger a real money transfer.
- Do not enable real customer checkout until the database migrations and Edge Function versions below are deployed as one compatible release and all acceptance cases pass.
- Record the Git commit SHA, migration versions, Edge Function versions, test account IDs (staging only), and evidence for every case.

## Deployment sequence in staging

1. Create a disposable Supabase project with the required extensions and a sanitized schema/fixture set.
2. Review the SQL diff, then apply the branch migrations in timestamp order. Do not cherry-pick later migrations ahead of their dependencies.
3. Verify the resulting RPC signatures and grants directly in staging. In particular:
   - `submit_payment_proof_atomic(uuid, text, text, uuid)` is the hardened service-role-only contract.
   - `create_order_atomic` and `expire_checkout_inventory_reservations` exist with the signatures expected by the branch `create-order` function.
   - `create_course_order_atomic` exists with the signature expected by the branch `create-course-order` function.
   - Browser roles cannot execute service-only RPCs.
4. Deploy the matching branch Edge Functions only after their database dependencies exist:
   - `submit-payment-proof`
   - `create-order`
   - `create-course-order`
   - `admin-review-order`
   - `get-my-downloads`
5. Set server-side secrets and exact staging `ALLOWED_ORIGINS`; never place service-role credentials in frontend variables.
6. Deploy the matching frontend commit to a preview environment and record its SHA.
7. Run the acceptance matrix below. Any failed or unverified critical case blocks production release.

## Critical acceptance matrix

| ID | Flow | Test | Expected result |
|---|---|---|---|
| PAY-01 | Payment proof | Signed-in buyer submits a valid, bounded test proof for their own unpaid order | Proof metadata is recorded against that buyer and order; no payment is auto-approved |
| PAY-02 | Payment proof | Submit malformed JSON, oversized body, invalid MIME, invalid signature, or another user's object path | Request is rejected; no proof/payment state is changed |
| PAY-03 | Payment proof | Attempt direct browser execution of the service-only proof RPC | Permission denied |
| PAY-04 | Admin review | Non-admin attempts to approve a payment | Denied; order remains unpaid |
| PAY-05 | Admin review | Admin reviews proof and explicitly approves a valid test payment | Payment finalizes once; duplicate approval is idempotent or safely rejected |
| ACCESS-01 | Digital access | Buyer requests download before approval | Denied; no usable signed URL |
| ACCESS-02 | Digital access | Buyer requests download after successful manual approval | Only owned, paid order assets are returned with short-lived signed URLs |
| ACCESS-03 | Digital access | Another buyer requests the same order's download | Denied |
| STORE-01 | Store checkout | Buyer checks out an available product/variant | One order is created atomically and inventory is reserved once |
| STORE-02 | Store checkout | Repeat the same idempotency key | No duplicate order or duplicate reservation |
| STORE-03 | Store checkout | Competing buyers attempt to reserve the last unit | At most one reservation succeeds; stock never goes negative |
| STORE-04 | Store checkout | Expire or reject an unpaid test order | Only its active reservation is released; unrelated reservations remain |
| COURSE-01 | Course checkout | Buyer purchases a published course | One order/payment record is created atomically using server-side course price |
| COURSE-02 | Course checkout | Repeat the same idempotency key | No duplicate course order or payment |
| COURSE-03 | Course checkout | Attempt purchase of unpublished course or already-active enrollment | Rejected without duplicate enrollment or charge |
| COURSE-04 | Course access | Buyer requests private course resources before enrollment | Denied |
| COURSE-05 | Course access | Buyer requests private resources after confirmed enrollment | Access limited to enrolled course resources |
| AUTH-01 | Authorization | Ordinary user calls admin review or admin-only domain activation | Denied |
| AUTH-02 | Ownership | Buyer attempts to read or mutate another buyer's order, proof, or download | Denied |
| REG-01 | Regression | Registration, login, reset, logout, session expiry, mobile navigation and deep links | No regression; no secrets in browser/network responses |

## Evidence required for each critical case

For each row capture:
- pass/fail and UTC timestamp;
- staging commit SHA and migration versions;
- deployed Edge Function version(s);
- sanitized request/response or test assertion output;
- database state before/after, excluding personal data and secrets.

A screenshot alone is not sufficient for authorization or atomicity tests; retain the relevant database assertion or automated test output.

## Production go/no-go

Production release remains **NO-GO** until all of the following are true:

- CI is green for the exact release commit.
- All database migrations have passed in disposable staging and the live production schema has been rechecked for drift.
- RPC signatures, ownership checks, grants and RLS match the deployed Edge Functions.
- Payment proof, admin approval, paid-order download, store inventory reservation, expiry/release, and course enrollment all pass the staging matrix.
- Auth redirect URLs, CORS origins, storage policies, secrets, domain TLS and rollback plan are verified.
- Security advisor findings are individually reviewed and either remediated or explicitly accepted with documented rationale.
- The owner explicitly approves production deployment.

Frontend rollback does not reverse database migrations. Prefer reviewed forward fixes; use database restore only under the documented recovery plan.

See also [Vercel and Supabase release runbook](./VERCEL-SUPABASE-RELEASE-RUNBOOK.md).
