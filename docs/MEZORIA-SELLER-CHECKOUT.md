# Seller checkout and manual payment review (staged)

Migration `20261225150000_seller_checkout_workflows.sql` adds authenticated single-store checkout, stock reservation and manual proof review RPCs. It is staged only and has not been applied to production.

## Order creation
- Buyer must be signed in with an account email.
- One order can contain 1–30 published products from one published seller store.
- Server reads current published product snapshots and calculates item prices; client-submitted prices are ignored.
- All products must use the same supported currency.
- Store must have an explicitly configured platform fee (basis points); NULL blocks checkout. An admin-only RPC sets the fee (0–30%) and payout minimum, with an audit event.
- Current first release sets shipping and tax to zero. It does not claim to calculate either.
- Finite inventory is reserved for 20 minutes. Product rows are locked during checkout; existing active and committed reservations are counted before accepting quantity.
- Each order item stores a published product snapshot.

## Manual payment proof
- Buyer submits a private storage object path, transaction reference, amount and currency.
- Amount and currency must exactly match the server order.
- Submission changes the order to payment review; it does not approve payment.
- Only the server-side administrator check can verify/reject a proof.
- Verification commits active inventory reservations. Rejection returns the order to awaiting payment.
- The migration creates a private 10 MB proof bucket with PNG/JPG/WEBP/PDF allowlisting. Uploads are restricted to the signed-in buyer’s active order and its unexpired reservation; cash-on-delivery uploads are blocked. Read access requires a matching submitted proof and buyer/admin/authorized seller role. The buyer upload UI, proof notifications and payment reconciliation remain separate prerequisites. Never upload proofs to a public bucket.

## Important limitations
- No guest checkout, cross-store cart, shipping/tax engine, gateway integration, COD dispatch workflow, refund processing, digital file delivery, ledger posting or payout disbursement is enabled by this migration. A read-only seller orders page is available in the staged frontend.
- Checkout uses zero shipping/tax only as a clearly constrained initial path; do not expose physical products publicly until shipping policy is implemented.
- A service-role-only cleanup RPC releases expired reservations; a trusted scheduled worker still needs to call it. Abandoned-order reconciliation remains required.
- Run disposable-database concurrency and RLS tests before any production migration.
- First-party MÉZORIA `orders`, `order_items`, `payments` and affiliate payout records are untouched.
