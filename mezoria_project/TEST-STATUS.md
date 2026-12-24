# MÉZORIA — latest feature-branch verification (24 December 2026)

**Latest verified branch head before this documentation update:** `56dc1f2903d8433f9527d1545ab80bcc45c9b0ae`  
**GitHub Actions run:** [#51532555634](https://github.com/TECHNOVA-png/mezoria712/actions/runs/51532555634) — **success**.  
**Branch:** `feature/mezoria-chatbot-panels-20261221`  
**PR:** [#2](https://github.com/TECHNOVA-png/mezoria712/pull/2) remains open and draft.

## Exact CI result

The latest run's single `build` job completed successfully. All 30 numbered workflow steps passed, including:

- 9 Supabase Edge Function Deno type-checks (quiz, payment proof, admin order review, course order, private downloads, certificate archive, certificate verification, certificate reapplication and private lesson resource URL).
- Route/import integrity, commerce security, checkout/auth, authentication, admin notifications, customer dashboard, launch/accessibility baseline, application flow/access, keyboard/accessibility and external-link safety audits.
- Production build and production bundle credential-exposure audit.
- Production preview route smoke test.
- Pinned Playwright browser runner installation, Chromium installation, and responsive/application browser smoke tests.

This result applies to the exact branch head above. The documentation commit that adds this section will create a new branch head and may trigger another workflow; check that new run separately before calling the updated head verified.

## Release boundaries still open

- CI success is not a production deployment and does not verify real payments, authenticated customer/admin journeys, or production visual QA.
- The live Supabase preflight previously found 12 pending feature-branch migrations; reconcile each against the current live schema before applying anything. No production migrations were applied in this work.
- Leaked-password protection and SECURITY DEFINER advisor warnings remain review items; no auth/security setting was changed.
- ESLint is not a green CI gate and must not be described as passing.
- PR #2 is not merged. No production deployment was performed.
- The manual authenticated and visual checklist remains in `BROWSER-QA-MATRIX.md`.

---

# MÉZORIA repair and test status — 7 December 2026

## Repaired in this project package
- Restored the empty Shop page, Product Details page, product service and Product type module.
- Shop fetches only `published` products and shows database errors distinctly from an empty catalogue.
- Product details show loading, unavailable and backend-error states instead of staying on a false loading message.
- Digital products without a private customer download file cannot be added to cart.
- Checkout now sends country, the payment method accepted by the backend, and the saved affiliate referral code. It validates the transaction reference, handles upload/function errors and shows server-returned payment instructions.
- Added referral click tracking from `?ref=CODE` and a dedicated `/downloads` page using short-lived signed URLs.
- Preserved an existing download object path when an admin edits a draft without replacing its file.
- Added `.env.local` for this connected project using only the public Supabase publishable key.
- Supabase `create-order` Edge Function deployed as version 7. It checks payment methods against the configured payment settings, validates every digital product's private file before creating an order, passes approved referral metadata through to the order and returns payment instructions.

## Checks actually performed
- Supabase project database queried: 19 products total (16 draft, 3 published); none of the 3 published digital products has a download object path.
- Storage queried: `product-files` currently has 0 objects; `payment-proofs` has 4 objects.
- Existing `admin-review-order` is active at version 6. It checks admin role, uploaded payment proof, verified transaction reference and existence of every digital product file before creating download rows and setting the order paid.
- Existing `get-my-downloads` is active at version 2 and creates 5-minute signed URLs.
- Existing affiliate click function is active at version 4. Database trigger `record_mezoria_affiliate_commission()` records commission when an eligible referred order transitions to `paid`.
- TypeScript/TSX syntax transpilation check: 43 source files, 0 syntax errors.

## Not yet verified / blockers
- A full `npm ci`, `npm run build`, `npm run lint`, Vite browser run and responsive visual QA could not be completed in this environment: npm dependency download timed out and the container cannot resolve the Supabase hostname directly. Install dependencies locally and run the commands in README.
- Authenticated customer/admin end-to-end tests require actual test accounts and a real manual-payment verification. No fake payment or approval was performed.
- The three currently published digital products have no private download files. They are deliberately blocked from cart/checkout until the files are uploaded.
- The cute bear sticker product is still draft and its customer ZIP is not uploaded to the private `product-files` bucket. Do not publish it until that upload is completed.
- Bank transfer / Payoneer payment instructions are not fully configured in site settings; the order endpoint returns the configured message, and checkout displays it. Confirm the payment destination details before accepting payment.
- Do not deploy the frontend publicly until local build and the manual payment/download flow have been tested.


## Current feature-branch verification — 24 December 2026
- GitHub Actions workflow **MÉZORIA build verification**, run **#968**, completed with conclusion **success** for commit `1fb8a6d186816387e50cc6f43edc5e1ab318b902`.
- The workflow includes dependency installation, two Supabase Edge Function type checks, route/security/auth/checkout/notification/dashboard/launch/application-flow/accessibility/link audits, production build, bundle credential scan and production-preview route smoke test.
- This is CI verification for the feature branch, not proof of authenticated browser E2E, responsive visual QA, real payment processing or production deployment.
- Pull request #2 remains open and draft. No merge or deployment has been performed.
- The manual browser checklist is maintained in `BROWSER-QA-MATRIX.md`; complete it with dedicated test accounts before release.
- Historical checks and blockers below are retained as a dated record from 7 December 2026 and must not be interpreted as a fresh 24 December production audit.

## Feature-branch verification — 24 December 2026 (latest)
- GitHub Actions workflow run **#1018** (`51484889927`) completed successfully for commit `2333166e20003f3a755baf9d4c618fa7b7ced89f`.
- The single `build` job completed with **success**; all 23 numbered workflow steps completed successfully, including quiz/payment-proof Edge Function type checks, route/import integrity, commerce security, checkout/auth, notification/dashboard, launch/accessibility/link audits, production build, bundle credential scan, preview route smoke test and Playwright responsive/application browser smoke tests.
- This verifies the exact commit above in CI. It does not prove live Supabase migration state, real payment processing, authenticated production customer journeys, or production deployment.
- PR #2 remains open and draft; no merge or deployment has been performed.

## Atomic checkout and inventory reservation — 24 December 2026
- Feature-branch commit `741198cc2c94fd92565d9002f010f24bd524e229` passed GitHub Actions push run **#1311** (`51542187314`) with **35/35 steps successful**.
- The successful run includes Deno type-checking for the new store order Edge Function, commerce security smoke checks, checkout/auth and application-flow regression audits, production build, bundle credential scan, preview smoke test, and Playwright browser tests.
- Browser smoke verification passed for **31 routes and 4 responsive viewports**.
- Checkout now uses a persisted idempotency key; order, order items, payment record and tracked-stock deduction are designed to commit in one database transaction.
- New migration `20261224220000_atomic_checkout_inventory_reservation.sql` adds checkout idempotency, row-locked stock reservation, inventory movement entries, expiry/release helpers, and atomic admin rejection/restock.
- **Production gate:** the migration has not been applied and the Edge Functions have not been deployed. Test it first in a disposable Supabase database with concurrent last-unit, retry, expiry, proof-submitted and admin-rejection scenarios.
- Reservation expiry currently runs lazily when a new checkout starts; no scheduled `pg_cron` job is configured. Manual payment proofs remain reserved until admin review; COD holds expire after 72 hours only while fulfilment remains unfulfilled.
- This CI result does not validate live database migration execution, real payment processing, or production deployment. PR #2 remains unmerged; no production changes were made.


## Latest verification — 25 December 2026

- Verified feature branch head before this documentation update: `b764f64ff2e73ab72ccee97949b414d8e4ad7b10`.
- GitHub Actions workflow run **#1675** (`51657368472`) completed with **success**. All 36 numbered workflow steps passed.
- The run includes TypeScript checks; Deno type checks for the listed Edge Functions; CORS, route/import, commerce security, payment least-privilege, privacy, checkout/auth, authentication, notifications, dashboard, launch/accessibility, app-flow and external-link audits; production build; bundle credential scan; preview route smoke test; and responsive Chromium browser smoke tests.
- The ESLint baseline step is explicitly **non-blocking** while legacy lint debt is remediated. Do not interpret its successful workflow step as a clean lint report; the known baseline is 132 legacy issues.
- PR #2 remains open, draft and unmerged. The PR base comparison at this check reports the feature branch **911 commits ahead and 0 behind** the current base, with GitHub reporting the PR as mergeable.
- This is feature-branch CI evidence only. It does not validate production database migrations, live payment workflows, production secrets/CORS/Auth redirects, custom-domain TLS, or deployment.
- No production migration, Edge Function deployment, DNS change, Vercel deployment, merge, or live payment/order action was performed.
- Release blockers remain: disposable Supabase integration testing for staged payment/cancellation/least-privilege migrations; confirmation of the exact production domain and origins; production Auth/CORS/secrets review; final policy/operator details; and owner approval.
