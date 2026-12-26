# MÉZORIA — Vercel and Supabase Release Runbook

This runbook is a controlled release checklist. It does not deploy the site, change DNS, apply database migrations, or alter production secrets.

## 1. Vercel project

- Import repository: `TECHNOVA-png/mezoria712`.
- Select the reviewed feature branch only after its pull request is approved and merged; do not deploy an unreviewed branch as production.
- Root Directory: `mezoria_project`.
- Framework preset: Vite.
- Install command: `npm ci` (requires the committed lockfile).
- Build command: `npm run build`.
- Output directory: `dist`.
- Use Node.js 22 LTS or the currently supported Vercel Node runtime compatible with the lockfile and Vite 8.
- Configure Preview and Production environments separately. Never copy production secrets into Preview.

## 2. Frontend environment variables

The checked-in `.env.example` currently documents only these Vite variables:

- `VITE_SUPABASE_URL`: Supabase project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: Supabase publishable/anon client key appropriate to the project.

These values are exposed to the browser by design. They are not secrets. Never add a service-role key, database password, SMTP credential, payment credential, Gemini secret, or private API token to any `VITE_*` variable or frontend source.

Set values in Vercel Project → Settings → Environment Variables, with the correct Preview/Production scope. Redeploy after changing them.

## 3. Supabase Edge Function secrets and CORS

Configure secrets only in the intended Supabase project / Edge Function secret store. Do not commit secret values.

- `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`: use the project-provided server-side values; service role must remain server-side only.
- `ALLOWED_ORIGINS`: comma-separated exact trusted origins for the production site, including the actual apex and `www` origins only if both are configured. Add Preview origins only when explicitly needed; avoid wildcard origins for authenticated requests.
- Add other provider-specific secrets only after confirming the corresponding function is enabled and the provider account is configured. Never guess names or values; inspect each function's `Deno.env.get(...)` references before configuring it.

Verify CORS preflight and authenticated requests from the deployed origin after DNS is active.

## 4. Database release gate — DO NOT SKIP

The current production database was inspected separately. The following branch migrations are not confirmed as applied to production and must not be applied blindly. The checkout/payment critical path includes at minimum:

1. `20261224220000_atomic_checkout_inventory_reservation.sql` — adds checkout idempotency and reservation fields; creates service-role-only store checkout, expiry, and rejection RPCs.
2. `20261224270000_lock_down_payment_proof_submission.sql` — replaces the legacy three-argument payment-proof RPC with the four-argument service-role-only contract used by the branch Edge Function.
3. `20261224280000_customer_order_cancellation_stock_release.sql` — customer cancellation and reserved-stock release hardening.
4. `20261224320000_payments_authenticated_column_least_privilege.sql` — payment-column privilege tightening; validate frontend and Edge Function access before rollout.
5. `20261225050000_atomic_course_checkout.sql` — creates the service-role-only course checkout RPC and relies on the shared `orders.checkout_request_id` column/index introduced by the store checkout migration.

Apply and test in timestamp order, not by selecting only the migration that fixes the first visible error. Before applying any later migration, inspect its complete SQL and dependency objects against the disposable project's actual schema. Also inventory the remaining 24–25 December migrations for seller tenancy, storefronts, affiliate payouts, custom domains and asset storage; those are separate feature gates and are not automatically required to open the core MÉZORIA shop.

Before any production migration:
1. Create or select a disposable Supabase test project with matching extensions/schema and no production customer data.
2. Restore a sanitized schema/fixture set; never copy customer payment proofs or secrets.
3. Apply migrations in timestamp order using the Supabase CLI and inspect the SQL diff.
4. Run payment proof validation, atomic checkout, duplicate cancellation, inventory restoration, course checkout idempotency, active-enrollment rejection, and payment-column privilege tests.
5. Verify the exact RPC signatures and grants with catalog queries: `create_order_atomic`, `expire_checkout_inventory_reservations`, `create_course_order_atomic`, and `submit_payment_proof_atomic(uuid,text,text,uuid)`. Confirm the legacy three-argument proof RPC no longer exists and browser roles cannot execute the new RPC.
6. Deploy the matching Edge Functions only after the database contract is present: `create-order`, `create-course-order`, and `submit-payment-proof`. Then test with staging accounts and private test files; do not test against real customers or production stock.
5. Confirm rollback/forward-repair procedures and take a verified production backup.
6. Obtain explicit release approval before applying to production.

Do not use production to test failed payments, stock reservation, cancellation, deletion, or refund paths.

## 5. Supabase Auth and storage settings

- Confirm the production site URL and exact redirect URLs before changing Auth URL configuration.
- Add only the required production and trusted preview redirect URLs; avoid broad wildcards.
- Review email confirmation and password reset flows from the real domain.
- Enable leaked-password protection after reviewing the intended password policy and Supabase plan support.
- Keep purchased files, lesson resources, payment proofs, and certificate archives in private buckets. Verify signed URL expiry and owner/admin policies.
- Confirm public buckets contain only deliberately public assets.

## 6. Custom domain and DNS

1. Add the exact purchased domain in Vercel Project → Settings → Domains.
2. Copy the exact A / CNAME / TXT records Vercel displays for this project; do not use generic values from an old tutorial.
3. Preserve existing MX, SPF, DKIM, DMARC and other email-related DNS records.
4. Verify apex and `www` separately, then choose one canonical host and configure a single redirect.
5. Wait for Vercel domain verification and automatic TLS certificate issuance.
6. Test HTTPS, redirect loops, certificate validity and SPA deep links.

Domain name, registrar, DNS provider and current records are not yet confirmed in this runbook.

## 7. Production smoke tests

After an approved deployment and DNS verification, test using dedicated test accounts:

- Home, Shop, product details, blog, Academy, Services, legal pages and privacy request route.
- Registration, email confirmation, login, logout, password reset and session expiry.
- Cart and checkout without placing a real customer charge.
- Manual payment proof upload with invalid MIME, oversized file and valid test file; admin approval only after manual review.
- Download access before approval (must deny) and after approval (must allow with short-lived signed URL).
- Course enrolment and private lesson resource access, including non-enrolled denial.
- Hoodie country restriction and stock/variant availability.
- Admin role denial for ordinary users; customer ownership checks for orders, downloads and privacy requests.
- Mobile, tablet and desktop navigation; keyboard focus, accessible labels, loading, empty and error states.
- Browser console, network failures, CORS, broken links and redirect behavior.

Do not create real orders, issue refunds, delete accounts or alter live inventory during smoke tests.

## 8. Rollback and launch approval

- Keep the last known-good Vercel deployment available for instant rollback.
- Record the deployed commit SHA and migration versions.
- Frontend rollback does not reverse database migrations. Use a reviewed forward-fix or documented database restore plan.
- Launch only after CI is green for the exact production commit, database tests pass in a disposable project, secrets and Auth URLs are verified, domain TLS is active, and the owner explicitly approves release.

## Verified production snapshot — 25 December 2026

Read-only inspection of Supabase project `fwnhmhxwraxaitsiehtf` found the following. This is a point-in-time snapshot; re-check immediately before release.

### Migration history

The latest migration recorded in production is `20261223190003_atomic_payment_proof_submission`. The branch migrations dated 24–25 December are not recorded as applied, including:

- `20261224220000_atomic_checkout_inventory_reservation.sql`
- `20261224270000_lock_down_payment_proof_submission.sql`
- `20261225050000_atomic_course_checkout.sql`
- Seller tenancy, store checkout, payout, storefront, custom-domain and asset-storage migrations dated 25 December.

### Critical RPC mismatch

A read-only `pg_proc` inspection found:

- `submit_payment_proof_atomic(uuid, text, text)` exists in production.
- The branch Edge Function calls the hardened four-argument signature, adding the authenticated user ID.
- `create_order_atomic`, `expire_checkout_inventory_reservations`, and `create_course_order_atomic` were not found in the inspected production function list.
- `next_mezoria_affiliate_id()` exists in production.

The Supabase security advisor also reports that authenticated users can execute the old three-argument `submit_payment_proof_atomic` SECURITY DEFINER function. The branch lockdown migration revokes the old signature and replaces it with a service-role-only four-argument function. Treat this as a release-blocking security issue until the migration is tested and applied through an approved release.

### Production Edge Function inventory

The production project currently lists active `create-order`, `create-course-order`, `submit-payment-proof`, `admin-review-order`, and `get-my-downloads` functions, among others. An active Edge Function does not prove that its required database RPC exists or that its deployed source matches the branch. Verify each deployed source/version and its database dependencies before launch.

Source inspection of the currently deployed versions found additional drift: `submit-payment-proof` version 7 calls the legacy three-argument RPC through the user client; `create-order` version 14 creates orders/items/payments through separate table writes rather than the branch atomic checkout RPC; and `create-course-order` version 2 likewise creates course orders through separate writes rather than `create_course_order_atomic`. The branch contains newer implementations, but they are not live merely because they exist in GitHub. Do not accept real payments until the approved database migrations and matching Edge Function versions have been deployed and tested together.

### Security advisor findings

The production security advisor reports:

- Leaked-password protection is disabled.
- Four SECURITY DEFINER functions are executable by authenticated users: `admin_adjust_product_stock`, `cancel_unpaid_customer_order`, `request_order_refund`, and the legacy three-argument `submit_payment_proof_atomic`.

Review each function's intended access model. Do not blanket-revoke or change these functions without tracing the current UI and workflow dependencies. The payment-proof RPC mismatch is specifically a launch blocker; the remaining findings require documented review and remediation or an explicit risk decision.

## Current status

- GitHub PR #2 remains draft, open and unmerged.
- No Vercel production deployment or custom domain is verified.
- No production migration or Edge Function deployment is performed by this runbook.
- Production `ALLOWED_ORIGINS` and Auth redirect URLs still need exact domain details.
