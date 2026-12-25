import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225480000_seller_return_disputes_reconciliation.sql',root),'utf8');
const prior=readFileSync(new URL('supabase/migrations/20261225460000_seller_return_requests.sql',root),'utf8');
const buyer=readFileSync(new URL('../src/pages/Studio/BuyerSellerOrders.tsx',import.meta.url),'utf8');
const seller=readFileSync(new URL('../src/pages/Studio/SellerOrdersManager.tsx',import.meta.url),'utf8');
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
 ['Dispute workflow does not auto-issue or transfer refunds',/do not authorize or transfer refunds/i.test(sql)&&!/record_seller_store_order_refund/.test(sql)],
 ['Buyer UI displays return activity and can open or close disputes',/Return activity/.test(buyer)&&/open_seller_store_return_dispute/.test(buyer)&&/close_seller_store_return_dispute/.test(buyer)],
 ['Seller UI displays return history and can respond to disputes',/returnActivity/.test(seller)&&/respond_seller_store_return_dispute/.test(seller)&&/Send dispute response/.test(seller)],
 ['Admin can read disputes and dispute event timelines',/Buyer store members and admins read return disputes/.test(sql)&&/Buyer store members and admins read dispute activity/.test(sql)]
];
checks.push(
 ['Expanded notification constraint preserves every pre-existing order, return and refund event type',/order_placed/.test(sql)&&/order_status_changed/.test(sql)&&/payment_status_changed/.test(sql)&&/return_submitted/.test(sql)&&/return_reviewed/.test(sql)&&/refund_recorded/.test(sql)&&/dispute_opened/.test(sql)&&/dispute_updated/.test(sql)],
 ['Dispute notification trigger fires only for insert or status changes',/after insert or update of status on public\\.seller_store_return_disputes/.test(sql)],
 ['Notification trigger is security-definer with an empty search path',/enqueue_seller_return_dispute_notifications\\(\\)[\\s\\S]*?security definer set search_path=''/i.test(sql)],
 ['Dispute-open notifications target active store owners and managers',/m\\.is_active and m\\.role in\\('owner','manager'\\)/.test(sql)],
 ['Status-update notifications are sent to the dispute buyer',/values\\(new\\.buyer_user_id,new\\.store_id,new\\.order_id,'dispute_updated'/.test(sql)]
);
for(const [name,ok] of checks)assert.equal(ok,true,'Seller return dispute audit failed: '+name);
console.log('Seller return dispute audit passed ('+checks.length+' assertions).');
