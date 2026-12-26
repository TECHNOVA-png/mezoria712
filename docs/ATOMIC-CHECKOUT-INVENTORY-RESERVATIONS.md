# Atomic checkout and inventory reservation

## What changed

- The checkout UI creates one UUID request key and reuses it while retrying the same mounted checkout.
- The Edge Function checks for an existing order by that key before reading catalogue data, so a lost response does not create a second order.
- Order, order items, payment row, stock deduction, and inventory movement are created in one Postgres transaction through `create_order_atomic`.
- Product rows are locked in UUID order before stock is checked and decremented. Concurrent checkouts cannot both reserve the same last unit.
- The database verifies the current product price against the checkout payload while the product row is locked.
- Tracked physical products are deducted only when inventory tracking is enabled.
- Stock deductions are recorded as `order_deduction` inventory movements.
- Admin rejection uses `reject_order_and_release_inventory` so payment rejection and stock restoration happen in one transaction.
- Manual-payment reservations expire after 30 minutes. COD reservations expire after 72 hours while the order remains unfulfilled.
- A payment proof in `proof_submitted` state is excluded from automatic expiry.
- Expired reservations are released lazily when the next checkout invokes `expire_checkout_inventory_reservations`.

## Operational limitations and launch gates

1. The migration is present on the feature branch only. It has **not** been applied to production.
2. The Edge Functions have **not** been deployed.
3. Expiry is currently lazy (runs at checkout time); no scheduled pg_cron job has been configured. If the store has no new checkout activity, expired stock can remain unavailable until the next checkout request.
4. A manual payment proof submission keeps its stock hold until admin review. Rejected orders release stock atomically.
5. COD stock holds last up to 72 hours while fulfilment remains `unfulfilled`. Once an order moves to processing, packed, shipped, or delivered, expiry will not release it.
6. Refund and physical-return restocking remain a separate admin workflow; paid orders are not automatically restocked.
7. Before production rollout, apply the migration in a disposable Supabase branch, run concurrent last-unit checkout tests, idempotent retry tests, expiry tests, rejection/restock tests, and then review production schema drift.
8. Do not run `supabase db push` or bulk-apply pending migrations to production. Reconcile the full pending migration list first.

## Suggested disposable-database scenarios

- Two different users request the last tracked hoodie unit concurrently: exactly one checkout succeeds.
- The same user retries the same checkout request UUID: the same order ID is returned and stock is deducted once.
- A different user reuses an existing UUID: the request is rejected.
- A manual checkout expires without proof: the order becomes failed, payment becomes expired, and stock is restored.
- A proof-submitted order is not expired by the checkout cleanup function.
- Admin rejects a pending or proof-submitted order: order/payment status and stock restoration commit together.
- A product price changes between catalogue read and row lock: checkout is rejected and asks the customer to refresh.
