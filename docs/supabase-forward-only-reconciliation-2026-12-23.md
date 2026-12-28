# Supabase migration reconciliation runbook — 2026-12-23 (refreshed 2026-12-24)

Read-only production preflight. This document does not authorize or perform a database change.

## Current verified state

- Read-only refresh on 2026-12-24: linked project migration history includes `20261223190003` (`atomic_payment_proof_submission`); 12 other branch migrations remain pending.
- Repository contains `20261223190003_atomic_payment_proof_submission.sql` and `20261223113000_membership_lifecycle.sql`; the payment-proof RPC migration is now recorded live, while the membership lifecycle migration remains pending.
- Live catalog **does contain** `public.submit_payment_proof_atomic(uuid,text,text)`. The read-only privilege check returned `authenticated=true`, `anon=false`, and `service_role=false`; the function derives ownership from `auth.uid()`.
- Live catalog still does not contain `public.expire_memberships(timestamptz)` or `public.memberships_due_for_renewal`; the membership lifecycle migration remains pending.
- Live `submit-payment-proof` Edge Function is version 6. It still reads the order and payment, then updates them in separate requests; a partial update is possible. The existence of the atomic RPC does not make the deployed v6 endpoint atomic.
- Repository `submit-payment-proof` validates the stored object and file signature, then calls `submit_payment_proof_atomic`. Before deploying it, re-verify the live RPC definition/grants and run disposable-order integration tests.
- Membership schema already contains `user_id`, `plan_id`, `status`, `ends_at`, and `updated_at`. Its status CHECK permits `expired`. `audit_logs` contains all fields referenced by the lifecycle migration.
- No migrations or Edge Functions were changed in production during this audit.

## Do not do this

- Do not run an unreviewed bulk `supabase db push`.
- Do not mark version `20261223113000` or any other pending version applied just to silence the migration diff. Confirm the exact live objects before considering a ledger repair.
- Do not deploy the repository payment-proof Edge Function until its RPC has been installed and verified.
- Do not rewrite or delete live migration history as a shortcut.

## Read-only verification SQL

Run these statements in the linked project's SQL editor before preparing a migration. They are read-only.

```sql
-- 1. Confirm the migration-critical objects.
select
  to_regprocedure('public.submit_payment_proof_atomic(uuid,text,text)') as payment_proof_rpc,
  to_regprocedure('public.expire_memberships(timestamp with time zone)') as membership_expiry_rpc,
  to_regclass('public.memberships_due_for_renewal') as membership_renewal_view;

-- 2. Confirm lifecycle columns and status constraint.
select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'memberships'
  and column_name in ('user_id','plan_id','status','ends_at','updated_at')
order by column_name;

select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.memberships'::regclass
  and conname = 'memberships_status_check';

-- 3. Confirm audit-log columns used by expire_memberships.
select column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name = 'audit_logs'
  and column_name in ('actor_user_id','action','entity_type','entity_id','details');

-- 4. Confirm payment-proof columns.
select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
  and table_name in ('orders','payments','payment_audit_log')
order by table_name, ordinal_position;

-- 5. Inspect the live audit event-source constraint.
select conname, pg_get_constraintdef(oid)
from pg_constraint
where conrelid = 'public.payment_audit_log'::regclass;
```

## Controlled reconciliation sequence

1. Export a recoverable database backup and capture the current migration history.
2. Compare the full live schema, function definitions, grants, policies, triggers and indexes against both missing migration files. Do not rely on table/column presence alone.
3. Decide explicitly whether to repair migration history or author a new forward-only migration. The decision must account for the already-applied versions through `20261223115730`, the separately recorded `20261223190003`, and every pending repository migration.
4. For payment proof, re-verify the already-recorded atomic RPC definition and grants first. Test a disposable order and confirm order, payment and audit rows commit together or all roll back. Only then deploy the hardened Edge Function and test a valid proof plus invalid MIME, signature, size and ownership cases.
5. For memberships, install expiry RPC and renewal view only after confirming the exact function body and service-role-only grants. Test against disposable membership rows and a fixed `p_as_of` timestamp.
6. Re-run the read-only checks and application smoke tests. Keep production deployment and PR merge as separate explicit approvals.

## Rollback and data preservation

- The currently deployed payment-proof v6 function still updates order/payment state in separate requests. Do not describe production proof submission as atomic until the repository Edge Function is deployed after the RPC integration test. If a deployment fails, revert the Edge Function only after confirming the live RPC state; do not remove a function still referenced by deployed code.
- Membership expiry is an update to real membership state and writes audit rows. Test with disposable rows before scheduling it.
- Preserve all existing orders, payments, memberships, audit records, and the existing migration ledger.


## Payment proof Edge Function hardening update

The repository endpoint now requires a JSON object and reads the request body through a bounded stream (8 KiB maximum), including requests without a declared Content-Length. It cancels oversized streams, rejects unsupported content types with HTTP 415, returns HTTP 413 for oversized payloads, and avoids exposing raw RPC/parser messages to the browser. Server logs retain the RPC error code and mapped status for diagnosis. GitHub Actions runs Deno type checks for both the quiz and payment-proof Edge Functions, followed by the security smoke checks and frontend production build.

This is repository-side hardening only. The live `submit-payment-proof` v6 endpoint remains unchanged and non-atomic until the payment RPC migration is reconciled and explicitly approved. Before rollout, integration-test: valid owned proof; invalid/oversized JSON; unsupported media type; missing or expired bearer token; another user's order/path; wrong MIME/signature; missing object; and a paid/closed order. Confirm that rejected/failed orders can resubmit only under the intended business rule and that the order, payment and audit row commit or roll back together.


## Fresh production read-only verification — 2026-12-25

The linked project `fwnhmhxwraxaitsiehtf` was checked again through read-only catalog queries on 2026-12-25. Project status was `ACTIVE_HEALTHY`.

Observed RPC signatures and grants:

| RPC | anon | authenticated | service_role |
|---|---:|---:|---:|
| `submit_payment_proof_atomic(uuid,text,text)` | false | **true** | false |
| `finalize_order_payment(...)` | false | false | true |
| `cancel_unpaid_customer_order(uuid,text)` | false | true | false |

The hardened four-argument `submit_payment_proof_atomic(uuid,text,text,uuid)` signature was not present in the catalog result. Therefore the old three-argument browser-executable RPC remains a confirmed production blocker. The repository migration `20261224270000_lock_down_payment_proof_submission.sql` has not been applied to production.

The cancellation RPC is also executable by authenticated users; its function body, ownership predicate, stock restoration semantics and audit behaviour must be independently reviewed before treating it as safe. This catalog query confirms grants only, not the correctness of its body.

### Required pre-deployment gates

1. Test the payment-proof migration and all dependent checkout/cancellation migrations against a disposable Supabase database with seeded test users/orders. Include parallel requests, duplicate submissions, rejected proof resubmission, paid/closed order rejection, and rollback assertions.
2. Review the live definitions and grants for all payment/order RPCs, including `cancel_unpaid_customer_order`, before changing privileges.
3. Confirm the exact production, www, local-development and trusted preview origins. Configure `ALLOWED_ORIGINS` in the Supabase Edge Function environment before deploying any of the 12 CORS-wrapped functions. The secret's current configured value was not inspected in this read-only catalog check.
4. Apply reviewed forward-only migrations in a controlled maintenance window, then verify function signatures and grants from the live catalog before deploying the matching Edge Function code.
5. Re-run the payment proof flow and browser CORS tests against a staging project first. Keep the public checkout disabled until the old authenticated three-argument RPC is no longer executable and the new service-role-only path is confirmed.

No production SQL, migration, Edge Function, order, payment, or storage data was changed during this verification.


## Production-to-branch migration ledger comparison — 2026-12-26

A fresh read-only comparison was performed against the linked production project's migration ledger and the current feature branch.

- Production migration ledger: **42** recorded versions; latest recorded version is `20261223190003`.
- Feature branch: **93** SQL migration files.
- Exact version overlap: **1** (`20261223190003`).
- Feature-branch migration filenames not recorded in production: **92**.
- Production ledger versions with no same-version SQL file in this branch: **41**.

This is a migration-history reconciliation issue, not proof that every one of the 92 branch files is independently safe or necessary to apply. Some production migrations may have equivalent or superseding schema changes under different filenames, and some branch migrations depend on earlier schema objects. Do not bulk-apply the 92 files, mark versions applied to silence drift, or rewrite the production ledger.

### Required next action before any live backend rollout

1. Recover or reconstruct the exact SQL source for the 41 production-recorded versions that are absent from this branch, using a trusted repository history/backup—not guessed replacements.
2. Compare production schema, RLS policies, grants, triggers, indexes, RPC definitions and Edge Function versions against the feature branch.
3. Create a clean staging Supabase project or disposable branch database from a verified baseline, then replay the reconciled migration sequence there.
4. Test checkout, proof submission, approval/rejection, stock reservation/release, downloads, course enrolment, affiliate conversion/payout, refunds, fulfilment, support and notification workflows with disposable test users/orders.
5. Only after the staging replay and tests pass, prepare a reviewed forward-only production rollout plan. Production deployment remains a separate explicit approval.

### Confirmed launch-critical production warning

The production catalog previously showed the legacy three-argument `submit_payment_proof_atomic(uuid,text,text)` executable by authenticated users, while the branch's later lockdown migration is not recorded as applied. Keep public paid checkout disabled until the reconciled rollout removes the browser-callable path and the matching hardened Edge Function is deployed and verified together.


## Production security catalog snapshot — 2026-12-26

A read-only catalog check found row-level security enabled on all **50/50** public base tables. This is a positive baseline, but it does not prove each policy is correctly scoped or that every RPC is safe.

The live catalog also showed these SECURITY DEFINER functions executable by `authenticated`:

- `public.admin_adjust_product_stock(uuid,integer,text,text)`
- `public.cancel_unpaid_customer_order(uuid,text)`
- `public.request_order_refund(uuid,text)`
- `public.submit_payment_proof_atomic(uuid,text,text)`

The `private.is_admin()` helper is executable by anon and authenticated because it is used in RLS expressions. Do not treat it as equivalent to a state-changing RPC.

The four authenticated-executable SECURITY DEFINER functions require individual source/grant review. In particular, confirm the function body checks the caller's identity and ownership/admin role internally, not only in the UI. Do not blanket-revoke privileges: cancellation/refund/customer flows may depend on these signatures. The payment-proof RPC is separately launch-blocking until the hardened service-role-only replacement and matching Edge Function are deployed together.

The public catalog query returned **50 RLS-enabled tables and 0 RLS-disabled tables**. Policy review must still inspect command type, role targets, `USING`, and `WITH CHECK` expressions, especially for sensitive order/payment/profile/affiliate data.


## Live RPC and trigger body review — 2026-12-26

Read-only `pg_get_functiondef` inspection was completed for the four authenticated-executable SECURITY DEFINER functions.

- `admin_adjust_product_stock` checks `auth.uid()` and `private.is_admin()` inside the function, restricts changes to tracked physical products, locks the product row, prevents negative stock, and writes an inventory movement. Its authenticated grant is intentional only if this exact body remains in force.
- `cancel_unpaid_customer_order` checks the caller's own order, requires pending order + unfulfilled/pending fulfilment + pending payment, then updates order and payment. The inspected function body does not itself restore reserved stock. Production has an `AFTER UPDATE OF status` inventory deduction trigger, but no cancellation/release trigger was present in the inspected order trigger list. Verify whether production checkout actually reserves stock and whether cancellation releases it before accepting physical orders.
- `request_order_refund` checks ownership, paid/processing/fulfilled status and reason length, then creates a refund request and notifies admins. Its current function body is owner-scoped; notification delivery is a separate concern.
- `submit_payment_proof_atomic(uuid,text,text)` checks auth identity and order ownership, but because authenticated users can execute it directly, it cannot prove that the referenced storage object exists or has a valid MIME/signature. A caller can bypass the Edge Function's storage-object validation by calling the RPC directly. This is a confirmed reason to keep paid checkout disabled until the service-role-only replacement is installed and the matching Edge Function is deployed.

Read-only trigger inventory on production showed order triggers for fulfilment transition guard, order/payment audit, paid-order inventory deduction, affiliate commission and order notifications. It did not show a cancellation stock-release trigger. Do not assume the cancellation migration's behavior exists in production merely because the feature branch contains that migration.

No production data, grants, functions, triggers, migrations or Edge Functions were modified.


## Production checkout and hoodie-variant schema comparison — 2026-12-26

A read-only production catalog comparison against the branch's atomic checkout and variant migrations found these concrete differences:

- Production `orders` does not yet have `checkout_request_id`, `inventory_reserved_until`, or `inventory_reservation_released_at`.
- Production has no `public.product_variants` table.
- Production `inventory_movements` has no `variant_id` column.
- Production `inventory_movements` currently has a reason CHECK limited to `manual_adjustment`, `restock`, `correction`, `order_deduction`, and `return_restock`.
- The branch's checkout and cancellation SQL relies on those reservation fields and variant structures, and records stock release with `return_restock`.

Therefore, the production cancellation RPC currently inspected is not equivalent to the branch's cancellation implementation. The branch migration `20261224230000_hoodie_product_variants.sql` introduces variant-aware reservation release, and `20261224280000_customer_order_cancellation_stock_release.sql` restores either product-level or variant-level stock while recording audit movements. These migrations have not been recorded in the production ledger.

### Launch implications

1. Do not enable physical hoodie checkout or promise size/colour inventory accuracy on production until the reconciled variant + atomic checkout + cancellation migrations and matching Edge Functions are deployed together.
2. Do not apply the cancellation migration alone: its `variant_id` references depend on the preceding hoodie variant migration.
3. Before rollout, test one product-level stock cancellation, one size/colour variant cancellation, idempotent repeated cancellation, expired reservation cancellation, proof-submitted cancellation rejection, and concurrent last-unit checkouts in staging.
4. Confirm the inventory movement reason constraint and all dependent triggers/indexes are compatible after the complete migration sequence.
5. Preserve existing order and inventory history; do not rewrite old movement rows to fabricate variant identities.

This is a production schema gap, not a frontend-only issue. No production schema or data was changed during this inspection.


## Production Edge Function inventory versus feature branch — 2026-12-26

A read-only comparison of deployed Edge Function names with the current branch found:

- Production: **25** active Edge Functions.
- Feature branch: **21** Edge Function entrypoints.
- Present on the branch but not deployed: `admin-activate-seller-store-domain`, `admin-update-fulfilment-status`, `archive-course-certificate`, `lesson-resource-url`, `reapply-course-certificate`, `resolve-seller-store-domain`, `verify-seller-store-domain`.
- Deployed but absent from the branch: `affiliate-payout-request`, `admin-affiliate-data`, `whop-checkout`, `whop-webhook`, `whop-catalog-sync`, `admin-upload-product-file`, `whop-product-sync`, `admin-review-affiliate-payout`, `printify-admin`, `printify-connection-test`, `affiliate-dashboard`.

The live project therefore has a material Edge Function source/deployment drift. In particular, legacy Whop and Printify endpoints remain deployed even though the current branch is moving to manual payments and manual hoodie fulfilment. Do not delete or disable these functions blindly: first search database references, frontend callers, webhooks, secrets, scheduled jobs and live records; then plan a tested decommission. Do not assume a branch function is live just because its source exists in GitHub.

The deployed function inventory also shows `create-order` v14, `submit-payment-proof` v7 and `admin-review-order` v16. Version numbers alone do not prove source parity with the feature branch. Compare deployed hashes/source where available and deploy matching Edge Functions only after the reconciled database migration sequence passes staging tests.

### Required Edge Function release matrix

For each production-critical function, record branch commit/hash, deployed version/hash, required DB migration versions, JWT mode, secrets, callers and smoke-test result. Include checkout, payment proof, admin review, downloads, course checkout/quiz/certificate resources, affiliate application/click/payout, seller domain and fulfilment. Any missing or mismatched dependency blocks live paid checkout.


## Academy international checkout requirement gap — 2026-12-26

The current branch Edge Function `supabase/functions/create-course-order/index.ts` explicitly rejects every `country_code` other than `PK`. It only offers JazzCash, Easypaisa and bank transfer, converts course prices into PKR, and the current atomic course-order migration stores currency/country as PKR/PK. This conflicts with the agreed global digital-products direction if Academy courses are intended to be purchasable internationally.

The general product checkout already has a separate international Payoneer path and USD currency handling, while physical products and COD remain Pakistan-only. Course checkout needs the same country-aware digital-payment model, subject to a configured international Payoneer instruction/reference workflow and server-verified currency conversion.

### Required implementation before claiming global Academy sales

1. Add country-aware course checkout: Pakistan methods in PKR; supported international manual Payoneer method in USD.
2. Extend the atomic course-order RPC with explicit currency/country/payment method inputs, validating the course's canonical price and exchange-rate direction server-side. Store the true country/currency in order, payment and metadata.
3. Keep manual proof submission and admin approval mandatory before enrolment.
4. Ensure course affiliate commissions use the final order currency and do not duplicate on approval retries.
5. Add regression tests for Pakistan JazzCash/Easypaisa/bank transfer, international Payoneer, currency tampering, country spoofing, duplicate retries, existing pending orders and proof/approval/enrolment.
6. Keep international physical-product purchases and COD rejected.

Do not remove the Pakistan restriction from the Edge Function alone: the current SQL RPC hardcodes PKR/PK, so both layers must be updated atomically in a new forward-only migration and tested together.


## Production duplicate customer support notifications — 2026-12-26

Read-only inspection of production triggers and function bodies found two AFTER INSERT triggers on `public.support_messages` that both create a customer notification when an admin replies:

- `support_notify_customer_reply_after_message` calls `public.support_notify_customer_reply()`.
- `trg_notify_customer_on_admin_support_reply` calls `public.notify_customer_on_admin_support_reply()`.

Both functions insert into `public.user_notifications` for the same ticket/message and same customer. This can create duplicate in-app alerts for one admin reply. The branch forward-only migration `20261226010000_dedupe_customer_support_reply_notifications.sql` removes the legacy `support_notify_customer_reply_after_message` trigger and its now-unused function, retaining `trg_notify_customer_on_admin_support_reply` as the single canonical handler.

The new `audit:support-notification-deduplication` check is included in `audit:release`. This branch migration has not been applied to production. Before rollout, verify the canonical trigger remains enabled and run a single admin-reply smoke test confirming exactly one customer notification is inserted.

## Fresh Shop and Affiliate production preflight — 2026-12-28

A new read-only comparison was completed against the active linked MÉZORIA Supabase project and the current feature branch. No production migration, SQL write, Edge Function deployment, or data change was performed.

### Migration ledger

- Production ledger: **42** recorded migrations; latest is `20261223190003`.
- Current feature branch: **132** SQL migration files.
- Exact migration-version overlap: **1** (`20261223190003`).
- Branch migration files not recorded in production: **131**.
- Production migration versions without a same-version SQL file in this branch: **41**.

This is continued migration-history drift, not authorization to apply all 131 files. The existing 41 production-only migrations and the full live schema/function/policy/trigger state must be reconciled against the branch before a staged replay. Do not bulk-push, mark versions applied, or rewrite the live ledger.

### Shop and Affiliate objects confirmed absent in production

Read-only catalog inspection found no:

- `public.customer_carts`
- `public.product_variants`
- `public.affiliate_payout_commissions`
- `public.affiliate_commission_events`
- `public.save_customer_cart(bigint,jsonb)`
- `public.request_affiliate_payout()`

The branch now includes the customer-cart revision/CAS migration and a forward-only server-side guard that validates cart item identity, 20 units per product/variant, 30 distinct lines and 100 total items. These are branch-only until the migration sequence is reconciled and applied to a disposable staging database.

### Affiliate RPC signature drift

The live catalog currently exposes `public.admin_reverse_affiliate_commission(p_commission_id uuid, p_admin_id uuid)`. The feature branch's hardened review endpoint calls the three-argument form `(p_commission_id uuid, p_admin_user_id uuid, p_reason text)`, introduced by the branch's serialized reversal migration. Do not deploy that branch Edge Function against the current live database until the matching RPC is installed and verified in staging.

### Legacy provider endpoints

The live project still has active Whop and Printify Edge Functions. The branch product manager is configured for MÉZORIA-managed manual fulfilment, but legacy deployed endpoints must not be deleted or disabled until database references, frontend callers, webhooks, secrets and scheduled jobs are inventoried and the migration plan is approved.

### Required next steps

1. Reconstruct and reconcile the 41 production-only migration sources with trusted history or backups.
2. Create a disposable/staging Supabase database from a verified baseline and replay the reconciled migration sequence in dependency order.
3. Verify the cart, variant inventory, atomic checkout, payment-proof, affiliate conversion, commission reservation, payout, reversal and refund workflows with disposable test accounts and orders, including concurrency and rollback cases.
4. Compare deployed Edge Function source/version and database RPC signatures before any function rollout.
5. Keep production migrations, Edge Function deployment, and website deployment as separate approval gates.

No production schema, migration ledger, Edge Function, order, payment, affiliate record or storage object was changed during this preflight.
