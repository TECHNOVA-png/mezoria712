# MÉZORIA Shop & Product Section — A-to-Z Completion Plan
Date: 2026-12-26
Branch: feature/mezoria-chatbot-panels-20261221

## Scope
This is the single completion checklist for the MÉZORIA customer-facing Shop, product detail, cart, checkout, catalogue administration, stock, fulfilment and post-purchase experience. It does not authorize production database changes or deployment. Existing customer/order/product records must be preserved. Product/course catalogue content and final hoodie/PDF image population remain deferred to the consolidated final content-upload pass.

## Batch 1 — Customer storefront
- [x] Published catalogue query and active category loading.
- [x] Search by product title and short description.
- [x] Physical / hoodie / digital type filters.
- [x] Category filter and featured/latest/price sorting.
- [x] Empty search state and clear-filter recovery.
- [x] Product stock-aware card state and sold-out label.
- [x] Live product and variant catalogue refresh.
- [x] Product detail route, image gallery and related products.
- [x] Hoodie size/colour selection, SKU display and unavailable variant handling.
- [x] Persist filter/search/sort state in shareable URL parameters and restore it on URL navigation.
- [x] Add explicit availability filter (in stock / sold out) and accessible filter reset.
- [x] Add device-local wishlist/favourites persistence on product detail pages.
- [x] Sync device-local wishlist/favourites with a private owner-scoped account table when signed in.
- [x] Add recently viewed products using a device-local history (latest 12 IDs; show up to 4 previous items).
- [x] Add branded fallbacks for missing and broken image URLs; retain responsive crop, lazy loading and descriptive alt text for storefront imagery. Final catalogue asset QA remains deferred.
- [ ] Human visual QA on a real small Android phone, tablet and desktop. (CI responsive browser smoke tests pass, but this is not a substitute for checking actual devices.)

## Batch 2 — Cart, checkout and post-purchase
- [x] Existing cart, checkout and order journey have dedicated regression coverage.
- [x] Atomic stock reservation and reservation release migrations exist on the feature branch.
- [x] Variant-aware checkout and stock handling have feature-branch audit coverage.
- [x] Manual payment review and payment-to-access contract audits exist.
- [x] Persist cart across refresh and ignore malformed local-storage entries during hydration.
- [x] Merge guest cart safely with an account-synced cart after sign-in; protect account switching, stale auth responses and same-account cache replay (covered by customer-shop regression audit).
- [x] Verify cart quantity controls, one-unit removal, grouped duplicate lines and per-variant line identity.
- [x] Verify server-side product status, current price, variant ownership/availability, download readiness and stock reservation at checkout.
- [x] Display separate digital and hoodie subtotals plus a combined checkout total.
- [x] Verify mixed physical/digital cart rules, server-authoritative currency conversion, separate subtotals and physical-only Pakistan shipping.
- [x] Verify hoodie orders are Pakistan-only and digital products can use supported international checkout methods.
- [x] Verify COD is limited to Pakistan physical-only orders; manual JazzCash/Easypaisa/bank/Payoneer payment flows require proof and admin review.
- [x] Verify proof type/size/reference validation, private storage, admin review and no digital access before approval.
- [x] Verify order confirmation/history, guarded cancellation, refund requests/review, fulfilment status and tracking fields.
- [x] Keep email outside the launch-critical purchase flow while no paid SMTP/provider is configured.
- [x] Feature-branch checkout contract, payment guardrail, duplicate-request/idempotency, stock-reservation, checkout-to-delivery and responsive browser smoke audits pass in CI.\n- [ ] Live staging payment success/failure, duplicate submission and concurrent stock contention tests require a provisioned staging database and payment test setup; no live payment has been represented as tested.

## Batch 3 — Admin catalogue, inventory and operations
- [x] Variant-aware stock administration and stock movement history exist on the branch.
- [x] Low-stock variant visibility and SKU display exist.
- [x] Supplier/purchase-order, returns/refund, CRM and seller commerce modules have branch audit coverage.
- [x] Confirm the first-party MÉZORIA admin product editor supports add/edit/draft/publish/archive.
- [x] Add product cover and gallery uploads with JPG/PNG/WEBP validation, 8 MB per-image limits and cleanup for failed uploads.
- [x] Add per-image alt text editing, gallery reordering and removal in the admin product editor.
- [x] Confirm product fields: title, slug, type, category, description, price, sale price, currency, labels, SEO, status and private download asset.
- [x] Confirm hoodie fields: size, colour, SKU, variant price, stock, low-stock threshold and Pakistan-only server-side shipping restriction.
- [x] Confirm digital delivery uses private object paths and short-lived signed, buyer-authorized download URLs.
- [x] Confirm stock adjustments are reason-coded, recorded through admin RPCs and visible in movement history with before/after quantities.
- [x] Confirm admin order/payment review and fulfilment/refund actions are permission-gated by existing admin contract audits.
- [x] Extend persistent admin activity logging to order status, fulfilment and tracking events (product, inventory, payment review and refund decisions are also recorded in the admin-only append-only log).
- [x] Add admin product CSV export.\n- [x] Add CSV import preview with quoted-field parsing, required-column and field validation, active-category checks, duplicate-slug detection and draft-only bulk import.\n- [ ] Run a staging import/rollback rehearsal before enabling bulk catalogue uploads.
- [ ] Confirm backups and restore procedure before production migration.

## Release gates / known constraints
1. Feature-branch SQL is not production schema. Production migration history is materially different; never apply all branch migrations blindly.
2. Product variants and inventory reservation correctness require paired, reviewed SQL and Edge Function deployment. Do not enable variant stock claims until the production schema and functions are deployed and verified.
3. Payment-proof hardening is branch-only until the release migration and Edge Function are deployed and tested in staging/production.
4. International Academy checkout is separate from digital shop product delivery and remains a known country/payment constraint.
5. No production data, payment settings, secrets, or catalogue assets may be changed as part of this checklist without explicit approval.
6. No live-preview URL should be advertised until a preview deployment exists and its URL is verified.

## Current verification
- A customer-shop static contract audit is included in GitHub Actions as `audit:customer-shop`.\n- Latest verified feature-branch run: `51925524841` — success. TypeScript, customer Shop, checkout journey, checkout guardrails, mobile polish, production build, preview route smoke, responsive/application browser smoke and seller commerce audits all completed successfully.\n- CI evidence is branch-only; it does not deploy migrations, configure payment providers, perform a live money transfer, or validate a real device visually.
- CI must pass before any item is marked verified by automation.
- Static source audits do not replace real checkout, payment, inventory concurrency, accessibility or visual browser testing.


## Final Shop sign-off boundary — 26 Dec 2026

- The branch includes customer Shop, cart/checkout, admin catalogue/inventory, fulfilment, cancellation/refund contracts and responsive browser smoke audits. CI success is source/build/contract evidence only.
- Shop is not marked production-complete until isolated staging rehearsals prove payment success/failure, duplicate checkout idempotency, concurrent stock reservation, cancellation/refund and CSV import rollback; backup/restore and real-device visual/accessibility QA are also release gates.
- Do not enable the new variant/inventory/payment paths in production until the drifted production schema has a reviewed, ordered migration plan and paired Edge Function release.
