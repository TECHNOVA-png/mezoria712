# MÉZORIA core launch scope — 26 December 2026

## Launch objective

Launch a working, customer-facing MÉZORIA storefront and partner acquisition funnel. The first release is intentionally focused on four business lines that can generate orders, customers, course enrolments, and referral-led reach:

1. Hoodies / physical products
2. Digital products
3. Affiliate / partner applications and referral tracking
4. Academy courses using normal course pages and enrolment (no AI tutor dependency)

This is a scope decision, not a claim that every item is production-ready. Each launch gate must pass against the actual production schema and deployed Edge Function versions before the relevant live transaction is enabled.

## P0 — required for first public launch

### A. Hoodies
- Published product catalogue, product detail, image gallery, price and product availability.
- Physical products are purchasable only when delivery country is Pakistan.
- Cart and checkout collect recipient name, phone, street address and city.
- Free standard delivery is shown consistently where configured.
- COD is offered only for Pakistan-only physical orders; mixed/digital orders must not offer COD.
- Manual payment options are shown only when enabled and configured.
- Customer order history and admin order review/fulfilment workflow.
- Variant size/colour selection and stock must be enabled only when production schema, checkout reservation, cancellation and matching Edge Functions are released as one verified set. Otherwise do not expose unsupported variant stock claims.

### B. Digital products
- Published digital catalogue and product detail.
- Digital products can be ordered internationally; physical products remain Pakistan-only.
- Currency and country totals are server-validated; never trust browser-calculated totals.
- Manual payment proof and transaction reference are submitted through the secure Edge Function.
- Private download access is granted only after admin payment approval, using short-lived signed URLs.
- A failed payment verification or download lookup must not grant access.

### C. Affiliate / partner acquisition
- Public programme page and authenticated application.
- Application requires an audience count of at least 500 plus a public profile/proof URL; admin verifies eligibility before approval.
- Referral links activate only for approved affiliates.
- Track referral clicks and eligible conversions without self-referral.
- Affiliate dashboard shows attributable clicks, conversions, commissions and payout history.
- Commission rates and eligible product/service/course categories come from active campaign/admin settings, not hard-coded public promises.
- Payout requests go to admin review. The platform must not claim to transfer money automatically.

### D. Academy — normal courses for launch
- Public published course catalogue and course detail.
- Normal course enrolment checkout using configured manual payment methods.
- Admin verifies payment before enrolment/access is activated.
- My Learning, lesson/resource access and progress features required for published launch courses.
- AI Tutor, AI-generated teaching workflows and advanced AI Academy experiences are explicitly post-launch enhancements, not launch blockers.

## P1 — continue after launch without changing the domain\n\n- International Academy checkout is a planned extension, not currently enabled. It requires paired server-side country/currency/price validation, a reviewed atomic checkout RPC, idempotency and manual approval/access tests. Do not represent the current Pakistan-only course checkout as global.

- Full Shopify-style Shop Manager workflow: richer product creation/editing, image uploads/gallery management, bulk editing, SKU/barcode scanning, supplier/purchase workflows, detailed stock analytics, low-stock automation and advanced inventory views.
- Advanced product variant/inventory operations can be enabled incrementally after production schema/function parity checks.
- Academy AI Tutor, voice narration and advanced learning automation.
- Generic order/payment notification retry outbox and provider-backed email delivery.
- Membership/subscription expansion, advanced service workflows and further automations.

Existing admin product and inventory capabilities may remain available where already verified; this deferral means they are not allowed to delay the core storefront launch. Do not remove or destructively simplify existing product/inventory data.

## Release safety rules

- Keep the current production database and customer/auth records intact.
- Do not replay branch migrations blindly. Reconcile branch migrations against live schema and migration history first.
- Do not deploy the payment-proof lockdown migration or Edge Function separately; test and release them as a coordinated pair.
- Do not expose a feature in the UI merely because a component or migration exists on the feature branch.
- Deploy only from a reviewed release commit after CI, route, checkout, access-control and mobile browser tests pass.
- Local development and preview deployments must not mutate production orders, payment records, products or user data.
- Product catalogue assets and course content remain reserved for the final consolidated content-publishing phase.

## First-launch acceptance checklist

- [ ] Hoodie: Pakistan-only checkout; COD only for physical-only Pakistan cart.
- [ ] Hoodie: manual payment order, admin approval and customer order visibility.
- [ ] Digital: international checkout, correct currency/country and server-side pricing.
- [ ] Digital: invalid/missing proof cannot be accepted; no download before admin approval.
- [ ] Affiliate: application, 500+ threshold, admin approval, referral link and click attribution.
- [ ] Affiliate: eligible course/digital/hoodie conversion attribution and commission review.
- [ ] Academy: course catalogue, course detail, normal enrolment and admin-approved access.\n- [ ] Current limitation disclosed: Academy checkout is Pakistan-only until its paired international checkout SQL + Edge Function implementation is reviewed and released. Global digital-product checkout remains a separate supported path.
- [ ] Customer auth, dashboard, orders, downloads and admin permissions.
- [ ] CI and responsive browser tests green on the exact release SHA.
- [ ] Production schema and deployed Edge Functions match the release assumptions.