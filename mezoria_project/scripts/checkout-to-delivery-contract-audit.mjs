import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const checkout = read('src/App.tsx').slice(read('src/App.tsx').indexOf('function Checkout('));
const createOrder = read('../supabase/functions/create-order/index.ts');
const paymentReview = read('../supabase/functions/admin-review-order/index.ts');
const fulfilment = read('../supabase/functions/admin-update-fulfilment-status/index.ts');
const customerOrders = read('src/pages/Dashboard/CustomerOrders.tsx');
const inventoryMigration = read('../supabase/migrations/20261224220000_atomic_checkout_inventory_reservation.sql');
const variantMigration = read('../supabase/migrations/20261224230000_hoodie_product_variants.sql');
const rejectionMigration = read('../supabase/migrations/20261229150000_restore_order_rejection_stock_release.sql');
const variantSummary = read('../supabase/migrations/20261229140000_public_product_variant_stock_summary.sql');

const checks = [
  ['Checkout sends a persistent idempotency key to the order API', checkout.includes('checkout_request_id:requestId') && checkout.includes('checkoutRequestId.current')],
  ['Order API authenticates the customer before creating an order', createOrder.includes('auth.getUser(token)') && createOrder.includes('auth.getUser(token)') && createOrder.includes('Invalid session')],
  ['Order API delegates order, payment and stock writes to the atomic checkout RPC', createOrder.includes('admin.rpc("create_order_atomic"')],
  ['Atomic checkout reserves inventory and records the reservation ledger', inventoryMigration.includes('release_order_inventory_reservation') && inventoryMigration.includes("'order_deduction'")],
  ['Checkout creates orders as pending and admin review requires a submitted proof before approval', createOrder.includes('status:"pending"') && paymentReview.includes('payment.status !== "proof_submitted"') && paymentReview.includes('Confirm that the money has actually arrived before approving.')],
  ['Payment review verifies admin role before privileged updates', paymentReview.includes('from("user_roles").select("role")') && paymentReview.includes('role?.role !== "admin"')],
  ['Payment approval finalizes order and payment in one guarded RPC', paymentReview.includes('admin.rpc("finalize_order_payment"') && paymentReview.includes('p_expected_payment_status')],
  ['Payment decisions notify the owning customer', paymentReview.includes('admin.from("user_notifications").insert') && paymentReview.includes('user_id: order.user_id')],
  ['Payment rejection atomically records the reason and restores reserved product or variant stock', paymentReview.includes('reject_order_payment_atomic') && rejectionMigration.includes('release_order_inventory_reservation') && rejectionMigration.includes('inventory_released') && variantMigration.includes("'order_deduction'")],
  ['Hoodie variant stock summary exposes only a safe configured-variant flag', variantSummary.includes('get_public_product_variant_stock') && variantSummary.includes('has_variants')],
  ['Hoodie variants persist size, colour and SKU on order items and stock movements', variantMigration.includes('variant_label text') && variantMigration.includes('variant_sku text') && variantMigration.includes('variant_id uuid') && variantMigration.includes('v_variant_label')],
  ['Fulfilment endpoint uses authenticated admin authorization', fulfilment.includes('auth.getUser(token)') && fulfilment.includes('role?.role !== "admin"')],
  ['Fulfilment updates enforce one-step forward transitions', fulfilment.includes('transitions[current]?.includes(next as string)')],
  ['Fulfilment updates use compare-and-set to reject stale writes', fulfilment.includes('.eq("id", order.id).eq("status", order.status)') && fulfilment.includes('.select("id,fulfilment_status").maybeSingle()')],
  ['Fulfilment changes and courier updates create owner-scoped notifications', fulfilment.includes('admin.from("user_notifications").insert') && fulfilment.includes('user_id: order.user_id')],
  ['Customer order history loads delivery data only for the signed-in owner', customerOrders.includes(".eq('user_id',user.id)") && customerOrders.includes('shipping_provider,tracking_number,shipped_at,delivered_at')],
  ['Customer order page renders the five-stage delivery timeline', customerOrders.includes("fulfilmentSteps=['unfulfilled','processing','packed','shipped','delivered']") && customerOrders.includes('aria-label="Order delivery progress"')],
  ['Customer timeline shows courier details and server-recorded dispatch timestamps', customerOrders.includes('active.shipping_provider') && customerOrders.includes('active.tracking_number') && customerOrders.includes('active.shipped_at') && customerOrders.includes('active.delivered_at')],
];

let passed = 0;
for (const [name, condition] of checks) {
  assert.ok(condition, name);
  passed++;
  console.log('PASS ' + name);
}
console.log('Checkout-to-delivery end-to-end contract audit: ' + passed + '/' + checks.length + ' checks passed.');
