import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const migration = readFileSync(new URL('../../supabase/migrations/20261225160000_seller_earnings_and_payout_workflows.sql', import.meta.url), 'utf8');
const checkout = readFileSync(new URL('../../supabase/migrations/20261225150000_seller_checkout_workflows.sql', import.meta.url), 'utf8');
const dashboard = readFileSync(new URL('../src/pages/Studio/SellerDashboard.tsx', import.meta.url), 'utf8');

for (const token of [
  'seller_order_verified_ledger_post','seller_net','platform_fee','on conflict(idempotency_key) do nothing',
  'get_seller_store_financial_summary','create_seller_store_payout_request','review_seller_store_payout_request',
  'admin_mark_seller_store_payout_paid','payout_reserve','payout_release','payout_paid',
  'Only the active store owner can request a payout','Administrator access required',
  'Only approved payouts can be marked paid','transfer_reference'
]) assert.ok(migration.includes(token), `Missing seller finance contract: ${token}`);
assert.ok(checkout.includes('review_seller_store_payment_proof'), 'Manual payment review RPC must exist');
assert.ok(dashboard.includes('get_seller_store_financial_summary'), 'Seller dashboard must load finance summary');
assert.ok(dashboard.includes('available'), 'Seller dashboard must display available balance');
assert.ok(migration.includes("entry_type in ('payout_reserve','payout_release')"), 'Reserved balance must net releases');
console.log('Seller earnings and payout workflow audit passed.');
