# MÉZORIA Native Commerce & Store Builder — Integration Policy

**Decision:** MÉZORIA is an independent commerce platform. Shopify, eBay and Etsy are product references for feature discovery and UX patterns only. They are not runtime dependencies, vendors, marketplaces or connected sales channels.

## Explicit non-goals
- Do not require Shopify, eBay or Etsy accounts to create or operate a MÉZORIA store.
- Do not request, store or rotate Shopify/eBay/Etsy API keys, OAuth tokens or webhooks.
- Do not proxy checkout, inventory, customer records, payouts or storefront rendering through those platforms.
- Do not describe the platform as connected to any of them.

## First-party capabilities
- MÉZORIA Shop: product catalogue, product detail, variants/SKUs, cart, checkout, manual payment review, digital delivery, Pakistan-only physical shipping rules, order history and customer support.
- MÉZORIA Shop Manager: product editor, CSV import/export, stock movements, low-stock alerts, supplier purchasing, order fulfilment, returns/refunds, coupons, CRM, analytics, finance and activity history.
- MÉZORIA Website Studio: store creation, storefront editor, themes/theme market, navigation and custom pages, preview/publishing, SEO, domain settings, version history, store analytics and backups/restore workflows.
- Platform foundation: Supabase-backed first-party data, authenticated role boundaries, server-side checkout and stock validation, private file storage and audit logs.

## Data ownership and security
- MÉZORIA database and storage remain the source of truth.
- Store and customer data must be tenant-scoped and protected by RLS/server-side authorization.
- Never expose service-role credentials or payment secrets in browser bundles.
- Payment proof is reviewed by an authorized admin; no automatic approval or false claim of money transfer.
- A refund record is not a payment transfer. Admins must confirm the real refund before recording it.
- External payment providers, courier services, DNS and email services are optional provider-specific integrations and must be separately configured. They are not Shopify/eBay/Etsy dependencies.

## Acceptance criteria
1. A user can create and manage a MÉZORIA store without a third-party marketplace account.
2. Product, inventory, customer, order and theme data are stored in MÉZORIA-owned tables.
3. Buyer checkout and seller/admin operations run through MÉZORIA routes and secured server functions.
4. No Shopify/eBay/Etsy API credentials or endpoints are required in environment configuration.
5. Marketing copy and UI must not imply an external connection that has not been explicitly configured and verified.

## Release note
Existing branch features are not automatically production-ready. Review migration history and schema drift, take verified backups, rehearse migrations/import rollback in staging, and validate real payment/stock workflows before production release.
