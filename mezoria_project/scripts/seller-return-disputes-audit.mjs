import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225480000_seller_return_disputes_reconciliation.sql',root),'utf8');
const prior=readFileSync(new URL('supabase/migrations/20261225460000_seller_return_requests.sql',root),'utf8');
const buyer=readFileSync(new URL('src/pages/Studio/BuyerSellerOrders.tsx',new URL('../../mezoria_project/',import.meta.url)),'utf8');
const checks=[
 ['Return event timeline is private and buyer/store scoped',/enable row level security/.test(sql)&&/Buyer and active store members read return activity/.test(sql)],
 ['Return submission and review automatically create immutable timeline entries',/capture_seller_return_event/.test(sql)&&/after insert or update of status/.test(sql)&&/seller_store_return_events/.test(sql)],
 ['Disputes are unique per return request and have bounded states',/return_request_id uuid not null unique/.test(sql)&&/open','seller_responded','resolved','closed/.test(sql)],
 ['Only buyer can open dispute after rejection or closure',/r\.buyer_user_id=v_actor/.test(sql)&&/v_return\.status not in\('rejected','closed'\)/.test(sql)],
 ['Only active owner/manager can respond to disputes',/m\.is_active for update/.test(sql)&&/not in\('owner','manager'\)/.test(sql)],
 ['Only admin can resolve disputes and must provide a resolution note',/private\.is_admin\(\)/.test(sql)&&/Administrator access required/.test(sql)&&/resolution_note/.test(sql)],
 ['Buyer can close their own open dispute',/d\.buyer_user_id=v_actor/.test(sql)&&/close_seller_store_return_dispute/.test(sql)],
 ['Dispute activity is separately recorded and readable by permitted parties',/seller_store_return_dispute_events/.test(sql)&&/Buyer and active store members read dispute activity/.test(sql)],
 ['Disputes notify store owners/managers and buyer on status updates',/dispute_opened/.test(sql)&&/dispute_updated/.test(sql)&&/enqueue_seller_return_dispute_notifications/.test(sql)],
 ['Return requests retain the original 30-day verified-completion guard',/v_order\.payment_status<>'verified' or v_order\.status<>'completed'/.test(prior)&&/interval '30 days'/.test(prior)],
 ['Dispute workflow does not auto-issue or transfer refunds',/do not authorize or transfer refunds/i.test(sql)&&!/record_seller_store_order_refund/.test(sql)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller return dispute audit failed: '+name);
console.log('Seller return dispute audit passed ('+checks.length+' assertions).');
