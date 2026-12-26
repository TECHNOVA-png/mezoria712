# MÉZORIA Launch Legal, Privacy & Security Gate

**Status:** working launch checklist — not a legal certification.  
**Scope:** Pakistan-first operations with international digital customers; physical products currently intended for Pakistan only. Confirm the actual selling countries, legal entity/operator, contact details, processors and retention periods before publishing final policy text.

## Release rule

Do not launch public checkout or collect real customer payments until the critical security checks and customer-facing policy pages below are reviewed. A checklist reduces risk; it cannot guarantee immunity from claims, regulatory action or litigation. Obtain jurisdiction-specific legal review before launch.

## A. Customer-facing policies — required before checkout

- [ ] Privacy Policy: controller/operator identity, contact route, data categories, purposes, lawful basis where applicable, recipients/processors, international transfers, retention, security, user rights and complaint route.
- [ ] Terms of Service / Terms & Conditions: eligibility, account responsibilities, acceptable use, intellectual property, service availability, liability limits where lawful, suspension/termination, governing law and dispute route.
- [ ] Refund, cancellation and return policy: distinguish digital downloads, courses/memberships, services, and Pakistan-only physical goods; explain defective/non-delivery cases, cancellation cut-offs, refund method/timing and statutory rights. Do not promise blanket no-refund terms that override mandatory law.
- [ ] Shipping, delivery and fulfilment policy for physical products: service area, estimated ranges, charges, tracking, failed delivery, damaged/incorrect parcels and COD rules.
- [ ] Cookie / tracking notice: list actual cookies and similar technologies, purposes, providers, duration and controls.
- [ ] Cookie consent mechanism where required: optional analytics/advertising tags must not fire before consent where the applicable law requires opt-in; provide reject and change-preference controls.
- [ ] Contact/support details and a working privacy/data-rights request channel.
- [ ] Affiliate disclosure and commission terms; clearly label affiliate links and sponsored endorsements.
- [ ] Academy/course terms: learning access period, certificates and eligibility, instructor/student conduct, subscription renewal/cancellation, AI-generated learning limitations.
- [ ] Digital product licence: personal/business use permitted, redistribution/resale restrictions, update/support scope and third-party asset licences.

## B. The 19-point source checklist

1. [ ] Add a privacy policy.
2. [ ] Add terms and conditions.
3. [ ] Add a refund policy.
4. [ ] Add a cookie policy.
5. [ ] Add a cookie consent banner/preferences.
6. [ ] Minimise collection of unnecessary personal data.
7. [ ] Inventory and review every third-party SDK, script, API and embedded service.
8. [ ] Remove dark patterns; consent and cancellation choices must be clear and equally accessible.
9. [ ] Disclose all mandatory fees before payment; no hidden charges.
10. [ ] Remove fabricated reviews, testimonials, ratings and earnings claims; obtain permission for real testimonials.
11. [ ] Remove unsupported or unsubstantiated claims (including guaranteed income, outcomes, security or AI capability claims).
12. [ ] Add meaningful alt text to informative images; decorative images should be ignored by assistive technology.
13. [ ] Test colour contrast against WCAG 2.2 AA targets.
14. [ ] Ensure keyboard access, visible focus, logical order, labels and accessible dialogs/menus.
15. [ ] Display accurate operator/business identity and contact details required for each target market.
16. [ ] If collecting children's data, establish applicable age rules, parental consent/verification and a child-safety process; preferably do not knowingly collect children's data until designed and reviewed.
17. [ ] Include unsubscribe controls in marketing emails and honour opt-outs; identify the sender.
18. [ ] Verify commercial licences and permissions for fonts, photos, illustrations, icons, music, video, templates and AI-generated assets with third-party components.
19. [ ] Provide a data access, correction, export and deletion request route, subject to lawful retention obligations.

## C. MÉZORIA application security gate

### Identity and access
- [ ] Verify email confirmation, password reset, session expiry and logout/revocation behaviour.
- [ ] Enforce server-side admin authorization on every privileged Edge Function and RPC; never rely on hidden UI controls.
- [ ] Review role assignment and prevent users from granting themselves admin/teacher/support roles.
- [ ] Test IDOR/BOLA across orders, payments, downloads, certificates, enrolments, support tickets, affiliate records and uploaded files.
- [ ] Apply least privilege to Supabase grants, RLS policies, service-role usage and storage policies.

### Commerce, payments and inventory
- [ ] Run disposable-database concurrency tests for last-item checkout, idempotent retry, reservation expiry, customer cancellation, admin rejection and payment approval races.
- [ ] Ensure payment status is confirmed server-side before issuing downloads, course access or affiliate commission.
- [ ] Verify COD reconciliation only after delivery and actual cash collection.
- [ ] Verify refunds are audited and never represented as completed before funds are actually returned.
- [ ] Verify stock restoration is exactly-once for base products and hoodie variants.
- [ ] Keep payment proof files private; validate ownership, path, MIME, size and file signature; prevent public bucket access.
- [ ] Ensure download URLs are short-lived and only issued for paid orders owned by the caller.

### Application and infrastructure
- [ ] Validate and bound every request body; validate types, lengths, enums, UUIDs and content types server-side.
- [ ] Prevent SQL injection, XSS, CSRF where relevant, open redirects, SSRF, path traversal and unsafe file uploads.
- [ ] Apply rate limits/abuse controls to login, reset, AI tutor, contact, checkout, proof uploads and public forms.
- [ ] Keep service-role keys, API secrets and private credentials out of browser bundles, logs and Git history; rotate exposed credentials.
- [ ] Configure HTTPS, secure headers, CSP, HSTS, frame protection, MIME sniffing protection and a restrictive Permissions-Policy.
- [ ] Review CORS origins, webhook signature verification, replay protection and secret rotation.
- [ ] Add dependency/SCA scanning, lockfile review, secret scanning and vulnerability patch process.
- [ ] Add backups, restore drills, migration preflight, audit logs, monitoring and incident-response contacts.
- [ ] Ensure logs avoid passwords, access tokens, full payment details, private proof contents and unnecessary personal data.

## D. Third-party SDK / processor register

Create and maintain a live register before enabling any integration. For each entry record: provider, purpose, data sent, countries/regions, cookies/storage used, retention, DPA/terms link, security owner, opt-in requirement and disable procedure.

Initial items to verify against the actual production build and environment:
- Supabase (Auth, database, Storage, Edge Functions, Realtime)
- Google/Firebase services, if still enabled
- Analytics, pixels, ad tags and session replay, if any
- Email delivery and transactional messaging providers
- Payment/manual transfer evidence workflows and any payment gateway
- AI model/API providers and the prompts/data sent to them
- Video, maps, chat, CAPTCHA, social embeds and affiliate tracking
- Vercel hosting, DNS/CDN, error reporting and monitoring
- Shopify or other commerce tools only if actually connected to the live customer journey

Do not assume an SDK is present merely because a dependency exists. Inspect runtime imports, built assets, network requests and production environment settings.

## E. Release evidence required

- [ ] Policy pages reviewed, dated, versioned and linked in footer and relevant checkout/signup screens.
- [ ] Consent choices tested; optional trackers remain off until permitted consent.
- [ ] Accessibility tests: keyboard-only, screen reader spot-check, contrast, zoom/reflow and form errors.
- [ ] Security tests: unauthenticated, customer A, customer B, admin and expired-session scenarios.
- [ ] Commerce tests in disposable Supabase project; never test destructive stock/payment cases on production.
- [ ] Build, type checks, regression audits and browser tests all pass on the exact release commit.
- [ ] Production secrets, RLS, storage buckets, RPC grants and Edge Function versions reviewed separately from branch code.
- [ ] Backup restore and incident response contacts verified.
- [ ] Final policy review by qualified counsel for Pakistan and each market actively targeted.

## F. Known branch/live distinction at checklist creation

The feature branch contains payment-proof hardening and customer cancellation/stock-release migrations, but the live Supabase project was observed on 2026-12-24 still exposing the older authenticated three-argument `submit_payment_proof_atomic(uuid,text,text)` RPC. The hardened four-argument service-role-only migration is not deployed. The live cancellation RPC also does not restore reserved inventory. Do not treat branch migrations as production protection until they are tested against a disposable project, reviewed, and deliberately deployed.

A fresh GitHub Actions run for release candidate `c96560dc90c7eafb0a2a84c56d87eb569dbe9d0a` completed successfully (32/32 steps), including production build, bundle credential audit, route smoke tests, Chromium responsive/browser smoke tests, CORS tests, type checks, and application regression audits. This validates the branch CI only; it does not certify production configuration or database state.

The live Supabase Security Advisor also reports four authenticated-executable SECURITY DEFINER functions: `admin_adjust_product_stock`, `cancel_unpaid_customer_order`, `request_order_refund`, and the legacy `submit_payment_proof_atomic`. Review each function's authorization logic and intended caller before changing grants; do not blindly revoke customer/admin workflows. Leaked-password protection is currently disabled and should be enabled in Supabase Auth settings after confirming the intended password policy.

All 12 branch Edge Functions are wrapped with an origin allowlist, but the production `ALLOWED_ORIGINS` secret has not been verified/configured. Set it to the exact approved production origin(s), plus only the necessary trusted preview/development origins, before deploying those functions. The final domain is not yet confirmed, so the allowlist cannot yet be completed.

## G. Live Supabase RLS and column-access snapshot (read-only review, 2026-12-25)

- All inspected public base tables had RLS enabled and at least one policy; the catalog query found no public base table with zero policies. This is a useful baseline, not proof that every policy is correct.
- Orders, order items, payments, downloads, enrolments, memberships, profiles and user roles have owner-scoped read policies plus admin-only mutation policies in the inspected live catalog. Affiliate click/conversion/commission/payout records likewise have affiliate-owner read rules and admin-only writes.
- Private storage policy review showed payment proofs restricted to the uploading user's UID folder for customer read/upload, with admin read/delete. Private product/course file buckets are admin-managed. Public product/site media has public read access.
- The public `site_settings` read policy is limited by key to `brand_settings`, `homepage_settings`, and `payment_settings`. The observed payment settings object includes public payment-method enablement and contact/account display fields; keep secrets, API credentials and private operational settings out of these public JSON values.
- **Column-level concern:** the live `payments` table contains a `raw_event` JSONB column. `authenticated` has both table-level SELECT/INSERT/UPDATE/DELETE grants and column-level SELECT/INSERT/UPDATE grants on `raw_event`. A read-only aggregate query (no values or customer identifiers retrieved) found 4 payment rows, 3 with non-empty `raw_event`; observed top-level keys were `manual_verification`, `proof_path`, `reference`, `transaction_reference`, `verified_at`, and `verified_by`. This suggests current contents are application verification metadata rather than a full gateway webhook dump, but references, private object paths and verifier IDs remain sensitive. The customer read policy is row-scoped to payments belonging to the caller's own order, so this is not cross-customer access under the observed policy. Important: revoking only the `raw_event` column grant will NOT protect it while authenticated retains table-level SELECT. A proper least-privilege migration must revoke the broad authenticated table grants, then grant only the exact safe columns and operations needed by browser clients; keep sensitive columns and all payment writes server-side. `PaymentAuditLog.tsx` and `CustomerOrders.tsx` use explicit safe nested payment selections; order-review Edge Functions use service-role access and select only the payment fields they need. Before changing grants, audit every remaining client query and test customer order history, admin finance monitor, payment approval, audit history and exports in a disposable project. Do not apply a production grant change without that full regression.
- Authenticated has broad table-level CRUD grants on many public tables, but RLS policies are the effective row gate in the inspected catalog. Continue reviewing both grants and policies together; do not assume RLS alone validates every writable field or workflow transition.
- This is a live catalog snapshot, not a penetration test. It does not test real user A/B/admin sessions, every RPC, storage object access, edge-function secrets, or production browser traffic.

## H. Final sign-off

Record the release commit, policy version/date, markets enabled, SDK register revision, test evidence, unresolved risks, reviewer and approval date. Any material change to payment providers, analytics, AI processing, shipping countries or data collection requires a fresh review.


## I. Payment data minimisation follow-up (read-only review, 2026-12-25)

- Read-only aggregate inspection of the live `payments.raw_event` column found 4 rows, 3 non-empty, and only the top-level key names recorded above; no JSON values, transaction references, file paths, customer identifiers or proof contents were retrieved in that query.
- The branch admin financial monitor requests explicit nested payment columns (`id`, `provider`, `status`, `amount`, `currency`, `provider_payment_id`, `created_at`) and does not select `raw_event`. The customer orders panel requests `id`, `status`, `provider`, `amount`, `currency`, `created_at` and likewise does not select `raw_event`. The COD reconciliation panel requests only nested `payments(status)`. The order-review Edge Function uses the service-role client and selects only `id`, `status`, `amount`, and `currency` (or only `id` where appropriate).
- The current customer-facing payment flow writes proof path/reference through the server-side payment-proof Edge Function and the service-role-only RPC migration. The live database is still on the legacy authenticated RPC until that migration is safely tested and deployed.
- Proposed least-privilege change: remove authenticated table-level CRUD on `payments`, then grant only the exact safe SELECT columns required for nested customer/admin reads; keep INSERT/UPDATE/DELETE and `raw_event` restricted to service-role/server workflows. Column-level revocation alone is ineffective while table-level SELECT remains. Validate PostgREST relationship selection, customer history, admin finance/COD panels, payment approval, audit history and exports in a disposable project before any production grant change.

## J. Browser payment column-grant hardening — staged, not deployed (2026-12-25)

- Added branch migration `20261224320000_payments_authenticated_column_least_privilege.sql`. It revokes table-level grants from `PUBLIC`, `anon` and `authenticated`, then grants the authenticated browser role column-level SELECT only for `id`, `order_id`, `provider`, `status`, `amount`, `currency`, `provider_payment_id` and `created_at`. It does not grant browser INSERT/UPDATE/DELETE or access to `raw_event`.
- The migration is deliberately forward-only and has **not** been applied to the production project. First apply it to a disposable Supabase project and verify PostgREST nested relationship reads, RLS behaviour, customer order history, admin finance monitor, COD reconciliation, payment proof submission, approval/rejection, refunds, and order cancellation.
- Added `mezoria_project/scripts/payments-access-regression-audit.mjs` and a CI step to guard the migration's grant shape and the known customer/admin payment query paths. The audit is static regression evidence; it does not replace disposable-database integration tests or a full repository-wide runtime query audit.
- Current status: the latest PR workflow completed successfully, but disposable-project integration evidence is still missing. Do not merge, deploy, or apply this migration to production until database-level tests are reviewed.


## K. Fresh production payment-permission and RPC verification (read-only, 2026-12-25)

- Rechecked effective privileges with PostgreSQL `has_table_privilege` and `has_column_privilege`: the live `authenticated` role still has table SELECT, INSERT, UPDATE and DELETE on `public.payments`, plus SELECT/INSERT/UPDATE on `raw_event`. The live policies include customer-own-payment SELECT and admin-only INSERT/UPDATE/DELETE. The broad grants therefore remain an actual production exposure; the branch migration has not taken effect.
- The live `payments` table currently has four policies: customer-own-payment SELECT and admin-only INSERT, UPDATE and DELETE. These RLS policies do not replace least-privilege column grants.
- Inspected live function ACLs and definitions. The legacy three-argument `submit_payment_proof_atomic(uuid,text,text)` remains executable by `authenticated` and is SECURITY DEFINER. It checks order ownership and order/payment states, but directly writes the proof path/reference and payment state; it does not itself perform the Edge Function's private-storage file signature/MIME/size validation. The branch migration drops this legacy signature and replaces it with a four-argument service-role-only RPC called by the validating Edge Function.
- The live `cancel_unpaid_customer_order(uuid,text)` remains SECURITY DEFINER and executable by `authenticated`. Its current live definition cancels pending order/payment state but does not restore inventory reservations. The branch cancellation migration adds transactional restoration for base and variant inventory movements, exactly-once release tracking and audit records.
- Live ACL review also confirmed authenticated execution for `admin_adjust_product_stock` and `request_order_refund`. Their inspected function bodies perform admin authorization or owner/order-state checks respectively; do not revoke these blindly without testing the intended workflows.
- The live migration history currently ends at `20261223190003`; the branch migrations `20261224270000`, `20261224280000` and `20261224320000` are not recorded as applied in production.
- The latest PR #2 head at review time is `f74407a1955391fb2a83bc5a631662c989179373`. Its GitHub Actions run `51654617413` completed successfully, including the payment least-privilege regression audit, checkout/auth checks, notification/dashboard/privacy/accessibility/security audits, production build, bundle credential audit, preview smoke test and responsive Chromium browser tests. CI validates the branch code and static checks, not production database permissions or integration behaviour.
- Only the production `Mezoria` Supabase project is currently connected/listed in the selected Supabase account; no disposable test project is available. Do not use production for destructive checkout, payment, proof-resubmission or stock-race tests. Create/select a separate test project before applying the staged migrations there.
- **Release blocker:** do not enable public checkout or process real customer payments until the payment grants and legacy RPC are hardened, cancellation stock release is tested, and the migrations/Edge Function versions are deliberately deployed with post-deployment verification.

## L. Latest CI follow-up (2026-12-25)

- Corrected a false-negative in `mezoria_project/scripts/launch-readiness-audit.mjs`: the short-lived download URL assertion was over-escaped and did not match the actual `createSignedUrl(row.object_path, 300)` implementation. The assertion now matches the source expression directly.
- Follow-up commit: `8d9aac52e1a0c1e896882828cc6b8897165397c9`.
- GitHub Actions run `51656165337` has completed the CORS test, all listed Edge Function type-checks, route/import integrity, commerce/payment/auth/dashboard/privacy/accessibility regression audits, production build, bundle credential audit and preview route smoke test successfully.
- At the time of this note, the final responsive/application Chromium browser smoke step was still running. Do not describe the full workflow as green until the run reaches a completed success conclusion.
- This CI run does not resolve the release blockers in sections F, J and K: the hardened payment/cancellation migrations remain staged, no disposable Supabase integration project is available, production CORS origins are unverified, and domain/deployment configuration is not confirmed.


## M. Fresh live storage and Edge Function inventory (read-only, 2026-12-25)

- Rechecked live Storage buckets: `course-files`, `product-files`, and `payment-proofs` are private; `product-images` and `site-media` are public with image MIME allowlists. Payment proofs have a 10 MiB bucket limit and allow JPEG, PNG, WebP and PDF. Course/product private buckets currently have a 100 MiB limit and no bucket-level MIME allowlist; server-side upload/download validation must remain authoritative.
- Storage object policies currently allow customers to upload/read only within their own UID folder in `payment-proofs`; admins can read/delete payment proofs. Private product/course files are admin-managed. Public media is publicly readable and admin-managed.
- Live Edge Function inventory returned 25 ACTIVE functions. Six legacy integration functions remain deployed: `printify-admin`, `printify-connection-test`, `whop-checkout`, `whop-catalog-sync`, `whop-product-sync`, and `whop-webhook`. This is inconsistent with the project direction to remove Printify/Whop dependencies. Do not disable them until frontend calls, database references, webhooks and secrets have been checked; then remove in a controlled release.
- Five live functions have `verify_jwt=false`: `whop-checkout`, `mezoria-assistant`, `affiliate-track-click`, `whop-webhook`, and `verify-course-certificate`. Some may intentionally be public/webhook endpoints; verify per-function request authentication, rate limiting and signature checks. Do not enable JWT blindly on webhook or public tracking/verification endpoints.
- Documentation drift found: the earlier checklist described the live Edge Function inventory as 12 functions. The latest live listing returned 25 ACTIVE functions. Reconcile inventory before release.
- This inventory is read-only evidence; no functions, buckets, policies, secrets or customer files were changed.


### N. Follow-up production privilege and RPC verification (read-only, 2026-12-25)

- Production still exposes the legacy three-argument `submit_payment_proof_atomic(uuid,text,text)` as SECURITY DEFINER, with `search_path=public, pg_temp` and EXECUTE granted to `authenticated`. The hardened four-argument service-role-only RPC in branch migration `20261224270000` is not live. Treat this as a release blocker; do not submit proof through the old RPC after the Edge Function has been switched. Apply only after disposable-project regression tests.
- Production `payments` still has authenticated column-level INSERT and UPDATE grants across payment fields, including `raw_event`; it also has SELECT. The staged migration `20261224320000` revokes browser write access and grants a limited read-column list. Validate all nested PostgREST reads and the manual payment lifecycle before applying.
- Production `cancel_unpaid_customer_order(uuid,text)` is SECURITY DEFINER with an empty search path and authenticated EXECUTE; this is consistent with the customer-owned cancellation RPC design. The branch version adds transactional stock restoration and idempotent inventory release; it remains unapplied and requires checkout/cancellation/expiry concurrency tests.
- Branch AI tutor quota migration `20261223120000` adds service-role-only quota storage and a bounded quota RPC. Branch Edge Function expects `AI_TUTOR_QUOTA_HMAC_SECRET`; verify this secret is configured in the target environment before deploying that function. Do not expose or log secret values.
- No production grants, functions, migrations, orders, payment rows or inventory were changed during this verification.
