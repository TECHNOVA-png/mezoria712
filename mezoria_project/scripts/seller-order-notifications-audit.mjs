import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225470000_seller_order_notifications.sql',root),'utf8');
const inbox=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerStoreNotificationInbox.tsx',root),'utf8');
const buyer=readFileSync(new URL('mezoria_project/src/pages/Studio/BuyerSellerOrders.tsx',root),'utf8');
const seller=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerOrdersManager.tsx',root),'utf8');
const checks=[
 ['Notification inbox is private to its recipient',/enable row level security/.test(sql)&&/recipient_user_id=auth\.uid\(\)/.test(sql)],
 ['Only read timestamp can be updated by signed-in recipients',/grant update\(read_at\)/.test(sql)&&/Recipients mark their seller notifications read/.test(sql)],
 ['Inbox is indexed for recipient and unread lookups',/seller_store_notifications_inbox_idx/.test(sql)&&/seller_store_notifications_unread_idx/.test(sql)],
 ['New orders and status/payment changes create in-app notifications',/enqueue_seller_order_notifications/.test(sql)&&/order_placed/.test(sql)&&/order_status_changed/.test(sql)&&/payment_status_changed/.test(sql)],
 ['Order notifications go only to buyer and active store owners/managers',/m\.is_active and m\.role in\('owner','manager'\)/.test(sql)&&/v_buyer/.test(sql)],
 ['Return submission and review create notifications',/enqueue_seller_return_notifications/.test(sql)&&/return_submitted/.test(sql)&&/return_reviewed/.test(sql)],
 ['Recorded refunds notify the buyer without transferring money',/enqueue_seller_refund_notification/.test(sql)&&/after insert on public\.seller_store_order_refunds/.test(sql)],
 ['Inbox marks a recipient notification read through restricted update',/update\(\{read_at:new Date\(\)\.toISOString\(\)\}\)/.test(inbox)&&/seller_store_notifications/.test(inbox)],
 ['Buyer order page displays their cross-store notifications',/SellerStoreNotificationInbox/.test(buyer)],
 ['Seller order page displays store-scoped notifications',/SellerStoreNotificationInbox storeId=\{storeId\}/.test(seller)],
 ['Seller order workspace shows status/payment activity timeline',/seller_store_order_status_events/.test(seller)&&/Order activity/.test(seller)&&/event\.new_payment_status/.test(seller)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller notification audit failed: '+name);
const inbox = readFileSync(new URL('../src/pages/Studio/SellerStoreNotificationInbox.tsx',import.meta.url),'utf8');
assert.ok(inbox.includes('const storeId=storeIdProp||routeParams.storeId'));
assert.ok(inbox.includes("query=query.eq('store_id',storeId)") || inbox.includes('query.eq("store_id",storeId)'));
console.log('Seller order notification audit passed ('+checks.length+' assertions).');
