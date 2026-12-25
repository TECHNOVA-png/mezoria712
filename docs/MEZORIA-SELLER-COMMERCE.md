# MÉZORIA Seller Marketplace Commerce Foundation

Status: staged only. Migration `20261225140000_seller_commerce_foundation.sql` has NOT been applied to production.

## Isolated seller commerce domain
- `seller_store_orders` and `seller_store_order_items` are separate from first-party `orders`, `order_items` and `payments`.
- Order items retain a product snapshot so later catalogue edits do not rewrite an existing order.
- Initial order/payment states explicitly include unpaid, proof submitted, under review, verified, rejected and refunded. A submitted proof is not treated as payment approval.
- Inventory reservation rows model expiring holds and committed/released/expired states. The transactional reserve/commit/release RPC and checkout Edge Function are not implemented in this migration.
- `seller_store_commerce_settings.platform_fee_bps` is nullable. A NULL value means checkout must remain disabled until an administrator configures a fee. No take rate is invented or hardcoded.
- `seller_store_ledger_entries` uses unique idempotency keys and blocks UPDATE/DELETE. Corrections require compensating entries.
- `seller_store_payout_requests` models review and payout states. It does not transfer money or enable withdrawals.

## Security boundary
Browser roles have SELECT only; direct browser writes are revoked. Seller order, item, inventory, finance and payout reads are tenant-scoped through active memberships and role checks. Service-role access is intended for reviewed server workflows only. No service-role key may be exposed to a browser.

## Not enabled yet
This foundation does not implement public checkout, cart, payment-proof uploads, payment verification, seller shipping/tax calculation, digital delivery, refunds, inventory mutation, fee calculation, balance aggregation, payout approval or disbursement. These require separate transactional RPCs/Edge Functions, tests against a disposable database, and a reviewed UI workflow.

## Required preflight
1. Apply the entire staged seller migration chain to a disposable database matching production roles and helper functions.
2. Test tenant isolation with two unrelated sellers, multiple staff roles, an admin, anon and service role.
3. Test order totals, item snapshots, idempotency, concurrent inventory reservations, reservation expiry and rollback.
4. Test manual payment proof visibility and ensure only authorized review can mark payment verified.
5. Reconcile ledger balances against order, fee, refund and payout scenarios; verify append-only enforcement.
6. Review payout destination privacy and manual disbursement controls.
7. Obtain explicit approval before production migration application.
