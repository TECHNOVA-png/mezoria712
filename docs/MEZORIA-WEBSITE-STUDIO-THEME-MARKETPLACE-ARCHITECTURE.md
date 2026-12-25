# MÉZORIA Website Studio & Theme Market
## Product architecture and staged implementation plan

Status: specification and implementation blueprint only. The builder, marketplace, hosting, billing and custom-domain flows are not yet implemented.

## Product promise

MÉZORIA becomes a multi-tenant commerce and creator platform. A customer creates a storefront, selects a free or paid theme, edits pages visually, manages products and orders, and publishes a shareable website. MÉZORIA operates a curated theme marketplace. The platform owner can publish original themes supplied by the owner; approved third-party creators can be added in a later phase.

Keep the existing MÉZORIA shop, Academy, services, affiliate programme and customer accounts intact. Website Studio is an additional product area, not a replacement for the existing public storefront.

## Product areas

### 1. Website Studio
- Store onboarding: name, unique handle, business category, country, currency, timezone and contact details.
- Theme selection with live demo and safe draft installation.
- Visual section editor with desktop, tablet and mobile previews.
- Allowlisted sections: announcement bar, header, hero, image/text, collection grid, featured products, permissioned testimonials, FAQ, rich text, newsletter and footer.
- Page manager: Home, Shop, Product, About, Contact, FAQ, Policies and Blog; custom pages later.
- Design controls: palette, typography, spacing, buttons, borders, image crop, section order and visibility.
- Store operations: products, variants, inventory, collections, discounts, orders, customers, digital delivery and manual-payment review.
- SEO basics: page title, description, social preview, clean slug, sitemap and robots rules.
- Draft preview, publish, rollback to a prior published version and activity history.

### 2. MÉZORIA Theme Market
- Curated catalogue with category, preview, demo store, compatibility, version, changelog, support policy, price and licence.
- Free and paid themes. Each theme has a stable ID and version; purchases grant a licence under clearly stated terms.
- Platform owner can upload and publish official themes.
- Third-party creator submissions are a later gated phase: creator profile, package validation, review queue, approval, revenue share, payout ledger, takedown and version updates.
- Never execute theme-supplied arbitrary JavaScript, server code, SQL or hidden tracking. Themes use an allowlisted JSON component schema and platform-rendered components.
- Theme assets are scanned, size-limited, type-checked and stored outside executable application paths.
- Disclose inclusions, supported store types, update entitlement, refund rules and licence scope before purchase.

### 3. Storefront hosting
- MVP publishing uses a MÉZORIA-owned path or subdomain, such as shop-handle.mezoria.com; final domain and DNS choice is pending.
- Custom domains come after reliable publishing: ownership verification, DNS instructions, TLS status, domain-to-store mapping, conflict prevention and disconnect flow.
- Each published site resolves to a store ID and immutable published version.
- Preview URLs are private and tokenized; unpublished drafts are never public.
- A custom domain cannot point to another tenant's content by changing a client-side store ID.

### 4. Store operations
- Digital and physical products. The first-party MÉZORIA hoodie shipping restriction remains Pakistan-only. Other tenant stores need their own validated country, legal and payment configuration.
- Manual payments remain pending until an authorized reviewer verifies proof. No automatic approval.
- Keep order status, payment status and fulfilment status separate.
- Inventory reservations and releases remain transactional and idempotent.
- Customer exports, marketing consent, refunds, deletion requests and financial retention follow platform privacy rules.

## Suggested navigation

- Public: /website-builder, /themes, /themes/:slug, /demo/:themeSlug
- Signed-in creator: /studio, /studio/stores, /studio/stores/:storeId/overview, /editor/:storeId, /studio/stores/:storeId/products, /studio/stores/:storeId/orders, /studio/stores/:storeId/settings
- Marketplace management: /admin/themes, /admin/theme-submissions, /admin/theme-licences
- Existing /shop, /academy, /services, /affiliate, /dashboard and /admin routes remain available.
- These routes are proposals and must be checked against the router before implementation.

## Data model proposal (not yet a migration)

Use explicit tenant ownership and enforce it in Postgres RLS, not only React route guards.

- stores: owner user ID, handle, name, status, country, currency, timezone and timestamps.
- store_members: store ID, user ID, role and invitation/acceptance timestamps. Roles: owner, admin, editor and fulfilment.
- store_domains: store ID, normalized domain, verification status/token hash, TLS status and verified timestamp.
- themes: publisher ID, slug, title, description, category, status, current version, preview assets, price/currency, licence and support terms.
- theme_versions: theme ID, semver, manifest JSON, asset paths, compatibility range, changelog, review status and checksum.
- store_themes: store ID, theme ID, installed version and settings JSON.
- theme_purchases: buyer ID, theme/version ID, order ID, licence status and refund/revocation metadata.
- store_pages: store ID, slug, title, page type, draft document JSON, published version ID and SEO metadata.
- store_page_versions: page ID, immutable document JSON, author and publish metadata.
- store_products, store_product_variants, store_collections and store_inventory_movements: tenant-scoped catalogue and stock.
- store_orders, store_order_items, store_payments and store_customers: tenant-scoped commerce records. Do not mix with first-party MÉZORIA orders without an explicit migration design.
- store_activity: minimal audit metadata for security-sensitive actions.
- store_subscriptions and store_usage_periods: only after pricing, billing provider and country eligibility are settled.

Before creating tables, inspect existing products, orders, payments, profiles, user_roles, storage buckets and policies. Decide whether to generalize existing commerce tables or introduce isolated tenant tables; do not create parallel commerce models casually.

## Security and isolation requirements

1. Every tenant-owned row has a non-null store_id and tenant-aware foreign keys where feasible.
2. RLS checks membership and role for every read/write. Owner-only actions include domain changes, ownership transfer and billing.
3. Public storefront reads only published snapshots and public catalogue fields. Drafts, customers, orders, payment proofs, private downloads and analytics are never public.
4. Never trust client-provided store_id, price, discount, inventory count, theme licence, payment state or role. Re-check on the server or RPC.
5. Theme documents are declarative JSON with schema validation, allowed block types, bounded nesting/text and validated asset URLs. No raw HTML/script execution.
6. Use private storage for theme source packages and merchant files; use short-lived signed URLs for authorized downloads.
7. Rate-limit store creation, publishing, domain verification, checkout, contact forms and theme downloads.
8. Record privileged actions in an append-only audit trail; do not log passwords, payment proofs, full financial details or secret tokens.
9. Add automated cross-tenant tests: user A cannot read, update, delete, export or infer user B's stores, pages, customers, orders, files or analytics.
10. Add backup/restore and rollback tests before public launch.

## Publishing model

- Editor changes save as a draft document.
- Server validates schema, theme compatibility, store ownership, assets and publication limits.
- Publish creates an immutable version record.
- Public renderer resolves host/slug to a store and published version only.
- Rollback changes the active published-version pointer; it does not delete history.
- Cache invalidation is scoped to the affected store/domain.
- Domain changes require verified ownership and explicit confirmation.

## Payments and platform monetization

Do not promise a universal payment gateway. Gateway availability, KYC, settlement currency, legal account-holder requirements and country eligibility differ by provider and country. For the first-party Pakistan setup, preserve the existing manual JazzCash/Easypaisa/bank workflow until a supported provider is verified. Marketplace theme payments and each merchant's customer payments are separate ledgers.

Potential later revenue streams: paid official MÉZORIA themes; marketplace creator commission; optional Studio plans with transparent limits; premium sections/templates; and setup services. Do not enable subscriptions or charge merchants until plan terms, cancellation, refunds, taxes, payment provider and support obligations are documented. Disclose any transaction fee before activation.

## Delivery phases and acceptance criteria

### Phase 0 — discovery and safety
- Audit routes, schema, auth, storage, RLS, product/order models and admin capabilities.
- Decide isolated tenant commerce model vs generalized shared model.
- Write threat model and migration plan. No production database changes.

### Phase 1 — store foundation
- Store create/list/rename/archive, membership roles and secure store switcher.
- RLS and automated cross-tenant tests.
- Acceptance: two test users cannot access each other's stores through UI, API, storage or guessed IDs.

### Phase 2 — theme market foundation
- Official theme catalogue, details, demo preview and free theme installation.
- Admin theme upload/review/publish workflow with manifest validation.
- Paid theme purchase/licence only after payment design is approved.
- Acceptance: only published compatible themes can be installed; untrusted packages cannot execute code.

### Phase 3 — visual editor
- Section editor, reorder/add/remove sections, text/image controls, device previews and autosave.
- Undo/redo, validation, draft preview and publish.
- Acceptance: keyboard accessible, mobile usable, no data loss on refresh and reduced-motion support.

### Phase 4 — merchant operations
- Products, variants, collections, inventory, orders, customers, discounts and reports.
- Separate manual payment verification and fulfilment workflows.
- Acceptance: server-side price/stock checks and atomic order creation; merchant data isolated.

### Phase 5 — public publishing
- MÉZORIA subdomain routing, SEO, sitemap, published snapshots, rollback and cache invalidation.
- Acceptance: only published data is public; preview tokens cannot expose drafts.

### Phase 6 — custom domains and billing
- DNS verification, TLS, domain conflict handling, plan limits, subscriptions and usage metering.
- Acceptance: tested domain lifecycle, signed/idempotent billing webhooks, cancellation and refund handling.

### Phase 7 — creator marketplace
- Third-party creator onboarding, review queue, creator analytics, commission ledger, payouts, licences, updates and takedowns.
- Acceptance: payout reconciliation and rights/licence review before creator sales are enabled.

## Operational launch checklist

- [ ] Dedicated disposable Supabase test project with no customer data.
- [ ] Schema and RLS tests for every tenant table.
- [ ] Storage policy and signed-URL tests.
- [ ] Cross-tenant API, route, export and object-key tests.
- [ ] Checkout concurrency, idempotency, cancellation and refund tests.
- [ ] Theme package scanning and renderer allowlist tests.
- [ ] Published snapshot, preview token and rollback tests.
- [ ] Mobile/tablet/desktop, keyboard, screen-reader and reduced-motion checks.
- [ ] Rate limiting, abuse reporting, moderation and incident response.
- [ ] Privacy notice, terms, seller agreement, theme licence, creator agreement, refund policy and retention schedule.
- [ ] Verified domain, CORS allowlist, Auth redirect URLs, TLS, backups and rollback plan.
- [ ] Written approval before production migrations, function deployment, DNS changes or live billing.

## Immediate next engineering task

Complete Phase 0 discovery on the existing feature branch: map router, admin navigation, product/order schema, storage buckets and RLS policies. Then propose a migration boundary and build the first isolated store foundation in a disposable test database. Do not merge the draft PR or alter production as part of discovery.