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
- [x] Add device-local wishlist/favourites persistence on product detail pages.\n- [ ] Sync wishlist/favourites to signed-in customer accounts.
- [x] Add recently viewed products using a device-local history (latest 12 IDs; show up to 4 previous items).
- [ ] Confirm image fallback, responsive crop, lazy loading and alt text for every asset.
- [ ] Visual QA on small Android, tablet and desktop widths.

## Batch 2 — Cart, checkout and post-purchase
- [x] Existing cart, checkout and order journey have dedicated regression coverage.
- [x] Atomic stock reservation and reservation release migrations exist on the feature branch.
- [x] Variant-aware checkout and stock handling have feature-branch audit coverage.
- [x] Manual payment review and payment-to-access contract audits exist.
- [x] Persist cart across refresh and ignore malformed local-storage entries during hydration.\n- [ ] Merge guest cart safely with any account-synced cart after sign-in.
- [ ] Verify quantity controls, remove/restore, duplicate line consolidation and per-variant line identity.
- [ ] Verify price/discount/stock revalidation on server at checkout; never trust browser totals.
- [x] Display separate digital and hoodie subtotals plus a combined checkout total.\n- [ ] Verify mixed physical/digital cart rules, server-authoritative currency conversion and shipping eligibility.
- [ ] Verify hoodie orders are Pakistan-only and digital products are available internationally only where supported.
- [ ] Verify COD/advance rules for eligible Pakistan hoodie orders; manual JazzCash/Easypaisa/bank proof for supported flows.
- [ ] Verify proof upload validation, private storage, admin approval and no access before approval.
- [ ] Verify order confirmation, order history, cancellation, return/refund state, fulfilment and tracking.
- [ ] Verify email is not a launch dependency while no paid SMTP/provider is configured.
- [ ] End-to-end browser tests for guest/authenticated, success/failure, duplicate and concurrent checkout paths.

## Batch 3 — Admin catalogue, inventory and operations
- [x] Variant-aware stock administration and stock movement history exist on the branch.
- [x] Low-stock variant visibility and SKU display exist.
- [x] Supplier/purchase-order, returns/refund, CRM and seller commerce modules have branch audit coverage.
- [ ] Confirm a first-party MÉZORIA admin product editor exists for add/edit/draft/publish/archive; do not assume seller marketplace tooling is the same as the platform's own catalogue manager.
- [x] Add product cover and gallery uploads with JPG/PNG/WEBP validation, 8 MB per-image limits and cleanup for failed uploads.\n- [x] Add per-image alt text editing, gallery reordering and removal in the admin product editor.
- [ ] Confirm product fields: title, slug, type, category, description, price, sale price, currency, labels, SEO, status and download asset.
- [ ] Confirm hoodie fields: size, colour, SKU, variant price, stock, low-stock threshold and Pakistan-only shipping restriction.
- [ ] Confirm digital delivery fields use private object paths and signed/authorized download access.
- [ ] Confirm stock adjustments are reason-coded, auditable and never overwrite historical movement records.
- [ ] Confirm order review, payment proof, fulfilment, cancellation, return and refund screens are permission-gated.
- [ ] Confirm admin activity log captures product, price, inventory and order changes.
- [ ] Confirm CSV import/export has preview, validation, duplicate detection and rollback plan before enabling.
- [ ] Confirm backups and restore procedure before production migration.

## Release gates / known constraints
1. Feature-branch SQL is not production schema. Production migration history is materially different; never apply all branch migrations blindly.
2. Product variants and inventory reservation correctness require paired, reviewed SQL and Edge Function deployment. Do not enable variant stock claims until the production schema and functions are deployed and verified.
3. Payment-proof hardening is branch-only until the release migration and Edge Function are deployed and tested in staging/production.
4. International Academy checkout is separate from digital shop product delivery and remains a known country/payment constraint.
5. No production data, payment settings, secrets, or catalogue assets may be changed as part of this checklist without explicit approval.
6. No live-preview URL should be advertised until a preview deployment exists and its URL is verified.

## Current verification
- A customer-shop static contract audit was added to GitHub Actions as `audit:customer-shop`.
- CI must pass before any item is marked verified by automation.
- Static source audits do not replace real checkout, payment, inventory concurrency, accessibility or visual browser testing.
