import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225540000_seller_order_cancellation_null_state_guard.sql',root),'utf8');
const checks=[
 ['Missing order IDs are explicitly rejected',/p_order_id is null/.test(sql)],
 ['Order row is locked before cancellation eligibility checks',/where o\.id=p_order_id and o\.buyer_user_id=v_actor for update/.test(sql)],
 ['Only explicitly awaiting-payment orders may be cancelled',/v_order\.status is distinct from 'awaiting_payment'/.test(sql)],
 ['NULL payment state cannot pass unpaid/rejected eligibility',/v_order\.payment_status is distinct from 'unpaid' and v_order\.payment_status is distinct from 'rejected'/.test(sql)],
 ['Already-cancelled retries are idempotent',/v_order\.status='cancelled'[\s\S]*?already_cancelled/.test(sql)],
 ['Only active reservations are released',/where order_id=v_order\.id and status='reserved'/.test(sql)],
 ['Reservation release and order cancellation remain in one RPC transaction',/update public\.seller_store_inventory_reservations[\s\S]*?update public\.seller_store_orders/.test(sql)],
 ['RPC access is authenticated-only',/revoke all on function public\.cancel_unpaid_seller_store_order[\s\S]*?from public,anon/.test(sql)&&/to authenticated/.test(sql)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller cancellation null-state audit failed: '+name);
console.log('Seller cancellation null-state audit passed ('+checks.length+' assertions).');
