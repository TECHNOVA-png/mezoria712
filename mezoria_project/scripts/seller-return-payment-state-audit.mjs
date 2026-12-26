import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const migration=readFileSync(new URL('supabase/migrations/20261225520000_seller_return_payment_state_guard.sql',root),'utf8');
const prior=readFileSync(new URL('supabase/migrations/20261225460000_seller_return_requests.sql',root),'utf8');
const checks=[
 ['return payment status uses null-safe verified comparison',/payment_status is distinct from 'verified'/.test(migration)],
 ['order completion status uses null-safe completed comparison',/status is distinct from 'completed'/.test(migration)],
 ['return submission rejects missing order IDs',/p_order_id is null/.test(migration)],
 ['return reason remains allow-listed',/damaged','wrong_item','missing_item','not_as_described','other/.test(migration)],
 ['return details are trimmed and bounded',/char_length\(btrim\(coalesce\(p_details,''\)\)\) not between 10 and 2000/.test(migration)],
 ['order row is locked before eligibility checks',/buyer_user_id=v_actor for update/.test(migration)],
 ['30-day completion window remains enforced',/completed_at<pg_catalog\.now\(\)-interval '30 days'/.test(migration)],
 ['refunded orders remain ineligible',/seller_store_order_refunds/.test(migration)],
 ['RPC permissions remain authenticated-only',/revoke all on function public\.submit_seller_store_return_request\(uuid,text,text\) from public,anon/.test(migration)&&/grant execute on function public\.submit_seller_store_return_request\(uuid,text,text\) to authenticated/.test(migration)],
 ['original return workflow had a nullable-comparison edge case',/v_order\.payment_status<>'verified' or v_order\.status<>'completed'/.test(prior)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Return payment-state guard audit failed: '+name);
console.log('Seller return payment-state guard audit passed ('+checks.length+' assertions).');
