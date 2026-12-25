# MÉZORIA Seller Portal — 45-Step Implementation Track

Status: discovery and implementation sequencing. This document is not a claim that seller stores, seller billing, a ledger, or payouts are implemented.

Branch: `feature/mezoria-chatbot-panels-20261221`
PR: #2 (draft/open; merge and deployment are separate approval gates).

## Verified repository facts

- The application is React + TypeScript + Vite with Supabase.
- The main route table is in `mezoria_project/src/App.tsx`.
- Existing routes include customer dashboard, orders, membership, affiliate and a single administrator area. No seller portal, store switcher, website editor, theme market or tenant storefront route is currently registered in the inspected route table.
- The `/admin` page checks the signed-in user's `user_roles.role === 'admin'` before rendering administrator functions.
- Existing `MembershipCentre` and `MembershipManager` use `membership_plans` and `memberships`. These are existing customer membership records and must not be silently repurposed as seller subscriptions.
- Existing order/payment flow is designed around MÉZORIA's own products and manual payment review. It is not yet a verified multi-merchant marketplace settlement system.
- Existing migrations include atomic customer shop checkout, payment-proof hardening, privacy request controls, least-privilege payment reads and atomic Academy checkout. The branch contains migrations that have not been approved/applied to production.
- Existing app auth is Supabase Auth. Seller and store access must be checked server-side and through RLS; hiding a route in React is not authorization.
- Current proposed plan names Explorer, Starter, Growth, Pro and Partner/Creator are product concepts only. No seller price, commission or withdrawal charge is approved or active.

## Architecture boundaries

1. Keep the first-party MÉZORIA shop and its customer order/payment flow intact.
2. Keep customer memberships separate from seller subscriptions.
3. Keep seller sale proceeds, theme creator proceeds and MÉZORIA first-party revenue as separate accounting domains.
4. Never treat a browser-supplied balance, fee, order total, seller ID, store ID or payout status as authoritative.
5. Use integer minor units and an immutable, idempotent ledger.
6. Start with a no-money demo/simulation. Do not collect a subscription, deduct a commission or initiate a payout until provider, legal, tax and test-environment gates are cleared.
7. The seller dashboard must be useful without pretending that payout rails or marketplace settlement are available in every country.
8. Do not create or charge a paid Supabase test branch until the owner explicitly approves the previously disclosed $0.01344/hour cost.

## The 45-step track

### A. Repository and access foundation

1. Reconfirm PR head SHA and branch before every write.
2. Check latest push and pull-request workflow runs; record pending/failure/success accurately.
3. Inventory the current route table and identify route ownership.
4. Confirm the existing admin role gate and preserve it.
5. Define seller eligibility separately from administrator and customer roles.
6. Define store owner, store member and platform administrator permissions.
7. Add server-side authorization contracts for every seller mutation.
8. Define tenant isolation test cases before creating tenant tables.

### B. Store and seller foundation

9. Design the `stores` record with owner, slug, status, locale and timestamps.
10. Design `store_members` with explicit roles and invitation lifecycle.
11. Design store slug reservation and collision handling.
12. Design store status transitions: draft, review, published, suspended and archived.
13. Define a store switcher data contract that returns only stores the current user may access.
14. Define store settings and public storefront metadata.
15. Define tenant-scoped activity events and audit retention.
16. Define a safe public storefront resolver that never accepts arbitrary table names or tenant ownership from the browser.

### C. Theme and page foundation

17. Define a versioned, allowlisted JSON component schema for themes and pages.
18. Define theme metadata, preview assets, compatibility version and licence terms.
19. Define theme submission and administrator review states.
20. Define theme purchase/licence records separately from merchant sales.
21. Define immutable published page snapshots and rollback metadata.
22. Define editor autosave/version conflict behaviour.
23. Define a mobile-first preview contract.
24. Prohibit arbitrary uploaded JavaScript, executable HTML and unreviewed server code in themes.

### D. Seller plans and transparent monetization

25. Create a seller-specific plan catalogue; do not reuse `membership_plans`.
26. Define seller subscription lifecycle and cancellation/renewal terms.
27. Define versioned platform fee schedules with effective dates and approval metadata.
28. Define fee disclosure acceptance before seller activation and before fee changes take effect.
29. Define commission basis for captured/verified eligible sales, discounts, refunds and partial refunds.
30. Define separate theme creator revenue-share accounting.
31. Define country/currency eligibility only after provider and legal review.
32. Keep all proposed rates and plan prices inactive until explicit owner approval.

### E. Ledger and withdrawal controls

33. Design immutable double-entry or balanced debit/credit ledger records in integer minor units.
34. Add idempotency keys and unique source references to prevent duplicate credits/debits.
35. Define pending, reserved, available and paid-out balance calculations from ledger entries.
36. Define payout destination verification, masking and change cooldown.
37. Define withdrawal request preview with gross amount, every fee, net amount and destination.
38. Define manual review states, two-person approval thresholds and reconciliation evidence.
39. Define payout failure/reversal handling with compensating ledger entries; never edit historical entries.
40. Define seller CSV exports that omit secrets and other tenants' data.

### F. Quality, launch and operations

41. Add RLS tests proving Seller A cannot read or mutate Seller B's stores, pages, orders, ledger or payout data.
42. Add server/RPC tests proving clients cannot set fees, balances, payment verification or payout status.
43. Add concurrency, idempotency, refund, rounding and failed-payout regression tests.
44. Run the release audit, build, route audit, browser smoke tests and manual-payment regression tests in a disposable environment.
45. Launch only a no-money preview first; require explicit approval for any production migration, billing activation, provider connection, payout or deployment.

## Immediate next engineering actions

- Inspect the base schema and all relevant RLS policies for profiles, user_roles, orders, order_items, payments, memberships and audit_logs.
- Decide whether existing first-party products/orders can be safely generalized or whether tenant commerce needs separate tables. Do not duplicate or repurpose existing records by assumption.
- Build the seller portal shell and store switcher only after the access contract and data model are reviewed.
- Build demo ledger fixtures with a visible DEMO label before any real money integration.
- Keep the existing first-party shop, Academy checkout and manual payment verification regression suite green.

## Approval gates

- No merge or deployment without explicit approval.
- No production migration or Edge Function deployment without explicit approval.
- No live seller charges, commissions, subscriptions or payouts without explicit approval and provider/legal review.
- No paid test branch creation without explicit approval of its hourly cost.


## Read-only production schema discovery (checked 2026-12-25)

The connected production database was inspected read-only. No SQL writes, migrations, function deployments, or data changes were made during this inspection.

- `public.user_roles.role` currently permits only `admin`, `customer` and `affiliate`. There is no seller role in the current check constraint. Seller authorization therefore needs a deliberate, reviewed design; do not add a client-editable role or trust profile/user metadata.
- `public.membership_plans` and `public.memberships` are the existing customer membership system. The plans contain Whop-related legacy columns and manual verification fields. Keep these separate from seller subscription plans.
- `public.orders` and `public.order_items` represent the first-party MÉZORIA checkout and course/product line items. `orders.user_id` is the customer owner; no store/merchant ownership field exists in the inspected live schema.
- `public.payments` is linked to first-party orders and contains provider/status/amount/currency plus raw event metadata. It is not a seller payout ledger.
- Existing affiliate tables (`affiliates`, `affiliate_commissions`, `affiliate_payouts`, `affiliate_recovery_ledger`) have their own affiliate-specific ownership and policies. They must not be reused as seller accounts or merchant balances.
- The inspected key tables have RLS enabled. Current policies show customer ownership for orders/order items/payments/memberships, admin-only writes for membership plans and core order/payment records, and affiliate-owned reads for affiliate records. These policies do not yet implement multi-store tenant access.
- The production migration history currently ends at `20261223190003 atomic_payment_proof_submission` in the retrieved migration list. Branch-only migrations must not be assumed live.

### Architecture decision from this discovery

Create a distinct seller/store domain with explicit membership records and RLS, rather than converting customer `memberships`, first-party `orders`, or affiliate payout tables into marketplace records. The seller domain should initially be isolated from real payment settlement. Any eventual bridge to provider payments must be an explicit server-side integration with verified order ownership, provider settlement evidence, idempotent ledger posting and reconciliation.

This discovery is a snapshot of the connected production schema at the time stated. Re-check before writing migrations; do not use it as a substitute for disposable-environment testing.


## Preview implementation update (2026-12-25)

A non-transactional UI preview has now been added on the feature branch:

- `/website-builder` introduces the MÉZORIA Website Studio and Theme Market concept.
- `/seller-studio` introduces a clearly labelled seller workspace preview with an empty store switcher, no live balance, and illustrative plan tiers.
- The primary navigation and footer link to Website Studio.
- The preview does not create stores, accept seller applications, write database records, collect subscriptions, calculate live commissions, or initiate withdrawals.
- The component intentionally displays no fabricated seller metrics. Plan prices and fees remain unannounced/inactive.

Files: `mezoria_project/src/pages/Studio/StudioPreview.tsx`, `mezoria_project/src/App.tsx`, and `mezoria_project/src/components/layout/SiteShell.tsx`.

Verification status: GitHub Actions returned no workflow runs for the latest feature-branch commit when checked. No local build was run in this environment. Treat TypeScript/build and mobile browser checks as pending. PR #2 remains draft/open and must not be merged or deployed without approval.
