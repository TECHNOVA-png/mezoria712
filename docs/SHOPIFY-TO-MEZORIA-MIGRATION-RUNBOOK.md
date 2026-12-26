# MÉZORIA — Shopify to custom-platform migration runbook

**Purpose:** Keep Shopify as the temporary commerce storefront while the React + Supabase MÉZORIA platform is completed. This runbook is a controlled migration plan, not permission to import or alter production data.

## 1. Source-of-truth rules

- Keep the domain registered in the owner's independent Hostinger or Namecheap account. Shopify is a connected storefront, not the domain owner.
- During the temporary period, Shopify is authoritative for orders actually placed on Shopify. The custom platform remains authoritative for its existing Supabase records.
- Do not create duplicate live orders by importing Shopify history as new payable orders.
- Keep the original Shopify order ID, product ID, variant ID and customer ID in a migration crosswalk. Preserve the original values for traceability.
- Do not import card data, payment credentials, passwords, private payment proofs, or Shopify access tokens into MÉZORIA.
- Do not automatically mark imported Shopify orders as paid in the new system. Import historical orders into a clearly labelled read-only/history path unless an approved reconciliation process is implemented.
- Do not import marketing consent unless the exported consent status and timestamp demonstrate the customer's permission.

## 2. Exports to retain

Before migration, download and store dated, access-controlled copies of:

1. Products and product variants (CSV).
2. Customers (CSV), including marketing-consent fields where present.
3. Orders (CSV), including line items, discounts, taxes, shipping and fulfilment status.
4. Inventory snapshot by variant/SKU.
5. Discount codes and relevant promotion rules.
6. Blog posts, pages, navigation and policy text.
7. Product media and other owned assets.
8. Any affiliate, course, subscription or other app-specific export that is actually used.

Keep the raw exports unchanged. Work from copies and record export date, store timezone, currency and row counts.

## 3. MÉZORIA destination mapping

| Shopify source | MÉZORIA destination / handling |
| --- | --- |
| Product | Existing `public.products` catalogue after live schema inspection |
| Variant / SKU | Product variant and SKU mapping; inspect the current schema before import |
| Physical product | `product_type = physical`; hoodie availability remains Pakistan-only |
| Digital product | `product_type = digital`; require a private deliverable file before enabling checkout |
| Customer | Existing authenticated profile only after identity matching; do not create duplicate accounts from email alone |
| Order | Existing `public.orders` history only through a dedicated import/reconciliation path |
| Payment | Historical reference only; never import card credentials or mark paid without evidence |
| Inventory | Current stock snapshot plus auditable opening-balance movement |
| Blog/page | Recreate or import after checking slug collisions and SEO redirects |
| Affiliate/app data | Separate reviewed export/import; do not assume Shopify exports cover it |
| Course/class | Recreate as MÉZORIA courses and enrolments; reconcile each learner identity first |

The table is a planning map. Confirm exact column names, constraints, triggers, RLS policies and foreign keys against the live database before writing any importer.

## 4. Import order

1. Back up the current Supabase project and record migration history.
2. Inspect the live schema and RLS policies; resolve pending migrations separately.
3. Normalize currency codes, timestamps, SKUs, handles and variant options.
4. Match existing products by stable SKU first, then reviewed product/variant mapping. Never match by title alone.
5. Import product catalogue as draft/unpublished first.
6. Upload product images and private digital deliverables to their correct storage locations.
7. Verify physical inventory quantities and record opening balances through the approved stock workflow.
8. Match customers to existing accounts using a controlled identity process; invite unmatched customers to register/reset access.
9. Import historic orders into a non-payable history path with original Shopify IDs.
10. Reconcile totals, line items, discounts, shipping, taxes, refunds and statuses.
11. Rebuild course enrolments and affiliate balances only from verified source records.
12. Run duplicate, orphan-reference, currency and row-count checks before enabling migrated catalogue items.

## 5. Validation gates

Migration is not complete until all checks pass:

- Export row counts reconcile with imported and intentionally skipped rows.
- Every imported SKU and variant has a unique, reviewed mapping.
- No customer has been duplicated or attached to another person's account.
- Historical orders cannot trigger checkout, fulfilment, commission or payment side effects.
- No imported order is automatically treated as a newly payable order.
- Digital products have private files and signed-download access tests.
- Hoodie inventory matches the approved stock snapshot.
- Affiliate commissions and payout balances reconcile independently.
- Redirects preserve important public product and article URLs.
- A rollback copy and migration log exist.

## 6. Cutover

- Freeze Shopify catalogue/stock/order writes for the agreed cutover window.
- Export a final delta for orders, customers, stock and content created since the first export.
- Import and reconcile the delta, then run smoke tests for signup, manual payment proof, order review, digital downloads, hoodie checkout and admin fulfilment.
- Point the existing domain's DNS to the custom host only after the custom site has passed the release checklist.
- Keep Shopify active until the new site has processed verified test orders and the owner approves cancellation.
- Preserve Shopify exports and invoices according to the business's record-retention needs.

## 7. Explicit non-goals

This runbook does not authorize production SQL, migrations, data imports, payment changes, domain/DNS changes, Shopify cancellation, PR merge or deployment. Each production action requires a separate review and explicit approval.
