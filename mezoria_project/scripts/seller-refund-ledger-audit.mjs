import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const root = new URL('../', import.meta.url);
const refund = readFileSync(new URL('../supabase/migrations/20261225250000_seller_order_refund_ledger.sql', import.meta.url), 'utf8');
const finance = readFileSync(new URL('../supabase/migrations/20261225160000_seller_earnings_and_payout_workflows.sql', import.meta.url), 'utf8');
const fix = readFileSync(new URL('../supabase/migrations/20261225260000_seller_refund_ledger_balance_fix.sql', import.meta.url), 'utf8');
const guide = readFileSync(new URL('../../PAYMENT_PROVIDER_ONBOARDING_GUIDE.md', import.meta.url), 'utf8');

for (const token of [
  "'refund_debit'", "'seller-refund:'||new.id::text", "where r.order_id=new.order_id",
  'v_seller_net:=v_order.total-coalesce(v_order.platform_fee_amount,0)',
  "'refund_debit','payout_release'", "set status='refunded',payment_status='refunded'",
  'after insert on public.seller_store_order_refunds'
]) assert.ok(fix.includes(token), `Missing refund-ledger safeguard: ${token}`);
assert.ok(refund.includes('Only payment-verified orders can be refunded'), 'Refunds must require verified payment');
assert.ok(finance.includes('on conflict(idempotency_key) do nothing'), 'Order ledger must be idempotent');
for (const token of [
  'A parent\'s permission alone does not override', 'international Visa/Mastercard',
  'marketplace split payments', 'Do not promise global checkout or USD settlement',
  'parent/guardian', 'Never use fake country, fake company, borrowed identity'
]) assert.ok(guide.includes(token), `Missing provider onboarding guidance: ${token}`);
console.log('Refund ledger and global payment readiness audit passed.');
