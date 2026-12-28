import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225460000_seller_return_requests.sql',root),'utf8');
const buyer=readFileSync(new URL('mezoria_project/src/pages/Studio/BuyerSellerOrders.tsx',root),'utf8');
const seller=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerOrdersManager.tsx',root),'utf8');
const ledger=readFileSync(new URL('mezoria_project/supabase/migrations/20261225250000_seller_order_refund_ledger.sql',root),'utf8');
const checks=[
 ['Return requests are store/order/buyer scoped and unique per order',/store_id uuid not null/.test(sql)&&/order_id uuid not null/.test(sql)&&/buyer_user_id uuid not null/.test(sql)&&/unique\(order_id\)/.test(sql)],
 ['Return reasons and details have strict server-side validation',/reason text not null check\(reason in/.test(sql)&&/char_length\(btrim\(details\)\) between 10 and 2000/.test(sql)],
 ['RLS allows buyer and active store members to read only relevant requests',/enable row level security/.test(sql)&&/buyer_user_id=auth\.uid\(\) or private\.is_active_seller_store_member\(store_id\)/.test(sql)],
 ['Buyer submission requires completed verified order and a 30-day window',/v_order\.payment_status<>'verified' or v_order\.status<>'completed'/.test(sql)&&/completed_at<pg_catalog\.now\(\)-interval '30 days'/.test(sql)],
 ['Completion timestamp is backfilled and captured on transition',/set completed_at=updated_at/.test(sql)&&/new\.status='completed'/.test(sql)&&/before update of status/.test(sql)],
 ['Refunded orders cannot create a fresh return request',/seller_store_order_refunds/.test(sql)&&/A refunded order cannot open a new return request/.test(sql)],
 ['Only active store owners and managers can review requests',/not in\('owner','manager'\)/.test(sql)&&/review_seller_store_return_request/.test(sql)],
 ['Review decision is single-use and records reviewer and timestamp',/v_request\.status<>'submitted'/.test(sql)&&/reviewed_by=v_actor,reviewed_at=pg_catalog\.now\(\)/.test(sql)],
 ['Buyer order page shows SKU snapshots and return request status',/variant_snapshot/.test(buyer)&&/Return request/.test(buyer)&&/seller_store_return_requests/.test(buyer)],
 ['Buyer can submit a return request through the secure RPC',/submit_seller_store_return_request/.test(buyer)&&/Submit return request/.test(buyer)],
 ['Seller orders page lists and reviews buyer return requests',/seller_store_return_requests/.test(seller)&&/review_seller_store_return_request/.test(seller)&&/Approve return/.test(seller)&&/Reject return/.test(seller)],
 ['Seller refund remains a separate actual-refund ledger record',/record_seller_store_order_refund/.test(ledger)&&/it never transfers money/i.test(ledger)],
 ['Buyer cancellation is limited to unpaid awaiting-payment orders',/status<>'awaiting_payment' or v_order\.payment_status not in\('unpaid','rejected'\)/.test(sql)&&/cancel_unpaid_seller_store_order/.test(sql)],
 ['Cancellation releases only active reservations and leaves committed stock untouched',/status='released',resolved_at=pg_catalog\.now\(\)/.test(sql)&&/status='reserved'/.test(sql)],
 ['Buyer orders UI offers cancellation only for unpaid or rejected payment states',/cancel_unpaid_seller_store_order/.test(buyer)&&/o\.status==='awaiting_payment'/.test(buyer)&&/\['unpaid','rejected'\]\.includes\(o\.payment_status\)/.test(buyer)],
 ['Seller return decisions come from the actual submit button value',/name="decision" value="approved"/.test(seller)&&/name="decision" value="rejected"/.test(seller)&&/event\\.nativeEvent as SubmitEvent/.test(seller)],
 ['Seller verified order value is grouped by currency instead of mixing currencies',/verifiedTotals/.test(seller)&&/reduce<Record<string,number>>/.test(seller)&&/totalLabel/.test(seller)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller return request audit failed: '+name);
console.log('Seller return request audit passed ('+checks.length+' assertions).');
