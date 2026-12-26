import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const sql=readFileSync(new URL('../../supabase/migrations/20261225140000_seller_commerce_foundation.sql',import.meta.url),'utf8');
const checks=[
['seller order table is separate',/create table if not exists public\.seller_store_orders/.test(sql)],
['seller order items preserve product snapshots',/seller_store_order_items[\s\S]*?product_snapshot jsonb not null/.test(sql)],
['manual payment states do not auto-approve',/payment_status text not null default 'unpaid'[\s\S]*?'proof_submitted'[\s\S]*?'under_review'[\s\S]*?'verified'/.test(sql)],
['inventory holds have expiry and lifecycle',/seller_store_inventory_reservations[\s\S]*?expires_at timestamptz not null[\s\S]*?'reserved'[\s\S]*?'committed'[\s\S]*?'released'[\s\S]*?'expired'/.test(sql)],
['fee is configurable and null blocks checkout',/platform_fee_bps integer/.test(sql)&&/NULL fee blocks checkout/.test(sql)],
['ledger has idempotency keys',/idempotency_key text not null unique/.test(sql)],
['ledger entries are immutable',/before update or delete on public\.seller_store_ledger_entries/.test(sql)&&/append a compensating entry/.test(sql)],
['payouts have explicit review states',/seller_store_payout_requests[\s\S]*?'requested'[\s\S]*?'under_review'[\s\S]*?'approved'[\s\S]*?'paid'/.test(sql)],
['browser roles receive no direct write grants',/revoke all on public\.seller_store_orders[\s\S]*?from public,anon,authenticated/.test(sql)],
['seller order reads are tenant scoped',/Seller team reads store orders[\s\S]*?m\.store_id = seller_store_orders\.store_id/.test(sql)],
['first-party order tables are not altered',!/alter table public\.(orders|order_items|payments)\b/i.test(sql)],
['service role is the only table writer',/grant all on public\.seller_store_orders[\s\S]*?to service_role/.test(sql)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller commerce audit failed: '+name);
console.log('Seller commerce foundation audit passed ('+checks.length+' assertions).');
