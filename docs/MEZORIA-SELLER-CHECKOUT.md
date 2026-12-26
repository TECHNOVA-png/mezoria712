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

## Seller earnings and manual payouts (staged)
Migration `20261225160000_seller_earnings_and_payout_workflows.sql` adds:
- Atomic, idempotent ledger posting when an admin verifies a seller-store payment. It records gross order value, the fee snapshot and seller net as immutable audit entries. Seller available balance is based on seller net, payout reserves/releases/paid transfers and explicit adjustments; gross and fee rows are informational and are not double-counted.
- A seller finance summary RPC, shown on the seller workspace for owner/manager/analyst roles.
- Owner-only payout requests with a sanitized destination snapshot (bank transfer, JazzCash, Easypaisa or Payoneer), configured minimum and atomic balance reservation.
- Admin approve/reject workflow. Rejection releases reserved funds. Marking an approved request paid requires a manual transfer reference; the paired release/paid entries keep the available balance correct.
- Payout requests and ledger rows remain separate from MÉZORIA affiliate commissions and first-party payments.

No money is transferred by this workflow. The platform operator must complete the transfer outside the application and record its reference. Destination details are sensitive and must not be logged or exposed publicly. The new migration is staged only; no production migration or payout is executed. Run the new `audit:seller-earnings-payouts` check and disposable-database concurrency/RLS tests before release.

## Seller withdrawal screens
The seller workspace now shows the financial summary and, for published-store owners, a withdrawal request form. The admin seller section includes a payout queue with approve/reject and a separate manual paid confirmation requiring a transfer reference. The admin queue exposes destination snapshots only through an admin-only RPC. Rejected requests release the reserved amount; a paid confirmation records the manual transfer and clears the reserve. The application does not initiate transfers.

## Hosting preparation: AWS Amplify
The repository now contains a root `amplify.yml` for the Vite app in `mezoria_project`. It installs from the lockfile, runs the production build, and publishes `dist`. When creating an Amplify Hosting app, connect the GitHub repository, select the feature/release branch only when ready, and confirm the app root is `mezoria_project`.
Set these build environment variables in the Amplify console (never commit real values):
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
The publishable/anon client key is intended for browser use; database security must come from Supabase RLS and RPC authorization. Never put a Supabase service-role key, Gemini secret, SMTP password, or other server secret in a `VITE_*` variable.
For React Router history fallback, configure an Amplify rewrite from app routes to `/index.html` with status 200, while leaving real asset paths untouched. Add the custom domain only after the production branch, environment variables, auth redirect URLs, and Supabase allowed origins are verified.
Before enabling any paid AWS service, check the selected Amplify plan and its allowance model in the AWS console, create an AWS Budget alert, and confirm that the chosen plan pauses at limits or that overages are disabled. AWS plan limits and billing products can change; do not assume every AWS service is included in Amplify's free allowance.


## Buyer storefront checkout and order tracking
- Public route `/store/:slug` now renders the buyer storefront experience with product bag, delivery form, and checkout.
- Buyer must be signed in with a verified email before an order can be created.
- Checkout sends product IDs and quantities only; the database RPC calculates current prices, validates stock, enforces one currency per order, and creates the order snapshot.
- Backend currently accepts physical products only. Digital product checkout is intentionally blocked until secure digital fulfilment/download entitlement is implemented.
- Delivery fields are required and validated server-side: recipient, phone, address, city, region and country.
- Payment methods currently exposed: manual wallet and bank transfer only. Cash on delivery is intentionally disabled until a separate COD cash-collection verification and seller-ledger workflow exists. Seller payment destination details are not stored in the seller profile yet; buyers must obtain transfer details directly from the seller before paying.
- Payment receipt uploads go to the private `seller-payment-proofs` bucket (PNG/JPEG/WEBP/PDF, 10 MB maximum). The client submits the object path and transaction reference to the buyer-owned RPC. No public object URL is created.
- Order confirmation links to `/my-store-orders`, where buyers can see their own order, payment proof status and delivery status.
- Migration `20261225170000_seller_order_fulfillment_tracking.sql` adds owner/manager-only fulfilment updates. The server enforces verified payment and the sequence paid → processing → shipped → completed. Sellers may add a courier reference, HTTPS tracking URL and buyer note.
- Courier integrations are not automatic. The seller enters a courier link; the buyer can open it from order history.
- COD is a manual seller fulfilment workflow; it is not an online payment capture.


## Seller payment instructions
- Migration `20261225180000_seller_store_payment_settings.sql` creates a separate seller payment-instructions table; it does not reuse MÉZORIA first-party payment contacts.
- The active store owner can configure JazzCash, Easypaisa, another mobile wallet, and/or bank-transfer instructions from `/seller-dashboard/:storeId/payments`.
- The published storefront exposes only the configured transfer details to visitors. Draft/unpublished stores' instructions are not publicly readable.
- A database trigger rejects seller orders if the selected payment method has not been configured/enabled for that store. The UI also hides disabled methods.
- These are public payment destinations, not private credentials. Never store PINs, OTPs, passwords, card security codes or online banking login details.
- Seller remains responsible for reconciling incoming transfers. MÉZORIA admin still verifies submitted payment proof before earnings/fulfilment workflows proceed.


## Seller shipping configuration
- Migration `20261225190000_seller_shipping_settings.sql` adds seller-configured flat shipping fee, fee currency (PKR or USD), optional free-shipping threshold and optional ISO-3166 alpha-2 allowed-country list.
- Active store owners configure these values at `/seller-dashboard/:storeId/shipping`.
- Empty country list means worldwide delivery. A non-empty list restricts checkout even when the order qualifies for free shipping.
- Checkout RPC calculates the shipping fee on the server and snapshots it as `seller_store_orders.shipping_fee`; the buyer UI displays the estimate and then the authoritative order subtotal, shipping fee and total returned by the RPC.
- Shipping fee currency must match the product currency in that order. One store has one configured shipping-fee currency at a time; stores selling both PKR and USD items must choose one currency for shipping or maintain separate storefronts until multi-currency shipping profiles are implemented.
- No carrier label, courier rate lookup, delivery ETA, tax calculation or automated shipping booking is included.


## Seller Business Manager (staged)
Migration `20261225200000_seller_business_manager.sql` adds the first seller operations suite, separate from first-party MÉZORIA commerce:
- Private per-store inventory records with quantity on hand, unit purchase cost, SKU, barcode and low-stock threshold.
- Append-only stock movement history for opening stock, stock-in, stock-out/adjustments, POS sales and committed online orders.
- Customer book created/updated from POS customer details.
- Operating expense records by category and currency.
- Separate offline POS sales and line items with payment method, discount, tax field and immutable per-item cost snapshots.
- Automatic order/payment status timeline for online seller orders.
- A reporting RPC for revenue, cost of goods, gross profit, expenses, platform fees and net profit by currency.
- Seller route `/seller-dashboard/:storeId/business` with Overview, POS sale, Inventory, Expenses, Customers, Orders & tracking, and Profit reports sections. Owner/manager roles can write operational records; analyst is read-only.
- Online checkout now consults the new business inventory when a stock record exists. It reserves quantities and commits/decrements stock only after payment verification. POS decrements the same stock table. Stock adjustment cannot reduce quantity below active online reservations.
- Online order items snapshot unit cost when the order is created if the seller has configured an inventory cost. Historical or uncosted online sales are explicitly flagged; the dashboard does not present an inaccurate net-profit figure when cost data is missing.

### Business calculation definitions
- Revenue: verified online order product subtotal less discounts, plus paid POS subtotal less discounts. Shipping and tax are not counted as sales revenue.
- Cost of goods sold (COGS): recorded per-unit purchase cost multiplied by sold quantity.
- Gross profit: revenue minus COGS.
- Net operating profit: gross profit minus recorded expenses and MÉZORIA platform fees.
- Taxes are not included in the net-profit formula; tax reporting and jurisdiction-specific tax calculations are not implemented.
- PKR and USD are reported separately and are never added together.
- A report is marked incomplete when online product costs were not recorded at order time. Add unit costs before new sales; past missing costs cannot be reconstructed automatically.

### Current scope limits
- POS currently records one distinct product per sale form; database RPC accepts up to 50 distinct products and rejects duplicate product rows. A multi-line visual cart, barcode camera scanning, Bluetooth receipt printing, invoice PDF, returns/refunds, supplier purchase orders, multi-location stock, automatic accounting/tax filing and offline sync remain future work.
- Barcode/SKU values can be recorded; the current quick lookup supports keyboard-wedge barcode scanners that type into the field. It does not yet request camera permission or scan using the camera.
- Inventory is initially populated by seller stock adjustments. Existing published catalogue inventory values are not automatically imported into the new inventory table.
- These migrations and screens remain branch-only. No production database migration, live checkout activation, deployment or money movement is performed here.


## Custom apparel work orders
Migration `20261225210000_seller_custom_work_orders.sql` adds an optional apparel and made-to-order workflow for sellers:
- Create a work order for hoodies, stitching, alterations or other custom garments with customer name/phone, due date, currency, total price and advance payment.
- Capture common measurements (length, shoulder, sleeve, chest, waist, hem, collar, trouser measurements) plus fabric, design and notes as a bounded JSON snapshot.
- Track pending → in progress → ready → completed status, with outstanding balance calculated by the database.
- Record advance and later collection transactions in a separate payment history.
- Completion requires the full balance to be collected. A paid work order cannot be cancelled until a refund workflow exists.
- UI route: `/seller-dashboard/:storeId/work-orders`, linked from Business Manager. Only active store owners and managers can create/update work orders; store members can read the work-order records under RLS.
- This module is for seller-created custom apparel/work orders and is separate from online storefront orders, online seller revenue and POS sales. Do not double-count custom work-order payments in the existing net-profit report until a dedicated reconciliation is added.


## Seller business type
Migration `20261225220000_seller_business_types.sql` adds owner-controlled business type selection: Mixed / General Store, Clothing & Apparel, Digital Products & Templates, Services & Freelancing, Courses & Education, and Handmade & Custom Goods. The selection is saved on the seller store and is intended to guide which tools are shown; it does not by itself enable digital checkout, payment methods or regulated business features.
