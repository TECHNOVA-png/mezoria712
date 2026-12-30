import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const migration = readFileSync(new URL('../../supabase/migrations/20261225160000_seller_earnings_and_payout_workflows.sql', import.meta.url), 'utf8');
const checkout = readFileSync(new URL('../../supabase/migrations/20261225150000_seller_checkout_workflows.sql', import.meta.url), 'utf8');
const dashboard = readFileSync(new URL('../src/pages/Studio/SellerDashboard.tsx', import.meta.url), 'utf8');
const nullInputGuards = readFileSync(new URL('../../supabase/migrations/20261230124000_reject_null_course_and_payout_review_inputs.sql', import.meta.url), 'utf8');
const enumInputGuards = readFileSync(new URL('../../supabase/migrations/20261230127000_reject_null_admin_and_course_checkout_inputs.sql', import.meta.url), 'utf8');

for (const token of [
  'seller_order_verified_ledger_post','seller_net','platform_fee','on conflict(idempotency_key) do nothing',
  'get_seller_store_financial_summary','create_seller_store_payout_request','review_seller_store_payout_request',
  'admin_mark_seller_store_payout_paid','admin_list_seller_store_payout_requests','payout_reserve','payout_release','payout_paid',
  'Only the active store owner can request a payout','Administrator access required',
  'Only approved payouts can be marked paid','transfer_reference'
]) assert.ok(migration.includes(token), `Missing seller finance contract: ${token}`);
assert.ok(checkout.includes('review_seller_store_payment_proof'), 'Manual payment review RPC must exist');
assert.ok(dashboard.includes('get_seller_store_financial_summary'), 'Seller dashboard must load finance summary');
assert.ok(dashboard.includes('available'), 'Seller dashboard must display available balance');
assert.ok(migration.includes("entry_type in ('payout_reserve','payout_release')"), 'Reserved balance must net releases');
assert.ok(migration.includes('if v_order.platform_fee_amount > 0 then'), 'Zero platform fees must not violate non-zero ledger constraint');
assert.ok(migration.includes("p_decision='reject' and char_length(btrim(coalesce(p_note,'')))<3"), 'Reject RPC must require a reason server-side');
assert.ok(nullInputGuards.includes("p_decision is null or p_decision not in ('approve','reject')"), 'Payout review RPC must reject NULL decisions explicitly');
assert.ok(enumInputGuards.includes("p_review_status is null or p_review_status not in('investigating','reconciled','exception')"), 'Payout reconciliation RPC must reject NULL statuses explicitly');
assert.ok(enumInputGuards.includes("p_currency is null or p_currency not in ('PKR','USD')"), 'Seller payout requests must reject NULL currencies explicitly');
const adminPayout = readFileSync(new URL('../src/pages/Admin/AdminSellerPayoutReview.tsx', import.meta.url), 'utf8');
const sellerPayout = readFileSync(new URL('../src/pages/Studio/SellerPayoutRequest.tsx', import.meta.url), 'utf8');
assert.ok(adminPayout.includes('admin_list_seller_store_payout_requests') && adminPayout.includes('admin_mark_seller_store_payout_paid'), 'Admin payout screen must use secured queue and paid RPCs');
assert.ok(sellerPayout.includes('create_seller_store_payout_request'), 'Seller screen must use server payout request RPC');
console.log('Seller earnings and payout workflow audit passed.');
