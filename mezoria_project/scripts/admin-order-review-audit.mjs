import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');
const app=read('../src/App.tsx');
const review=read('../../supabase/functions/admin-review-order/index.ts');
const cod=read('../src/pages/Admin/CodReconciliation.tsx');
const rejection=read('../../supabase/migrations/20261229150000_restore_order_rejection_stock_release.sql');
const deliveredCodGuard=read('../../supabase/migrations/20261229170000_prevent_restock_of_delivered_cod_orders.sql');
const checks=[
 ['admin order review is invoked through the dedicated server function',app.includes("functions.invoke('admin-review-order'")],
 ['approval requires a human-entered transaction reference',/window\.prompt\('Enter the transaction reference you personally verified/.test(app)],
 ['approval requires explicit human confirmation of received funds',/window\.confirm\('Confirm the payment has actually arrived/.test(app)],
 ['review request distinguishes approve and reject decisions and sends the rejection reason',/decision:'approve'\|'reject'/.test(app)&&/payment_confirmed:decision==='approve'/.test(app)&&/rejection_reason/.test(app)&&/reject_order_payment_atomic/.test(review)],
 ['server validates the caller session before reviewing orders',/auth\.getUser\(token\)/.test(review)],
 ['server enforces admin role before using service privileges',/role\?\.role !== "admin"/.test(review)&&review.indexOf('role?.role !== "admin"')<review.indexOf('createClient(url, service)')],
 ['server validates order UUID and decision allowlist',/!\["approve", "reject"\]\.includes\(decision\)/.test(review)&&/orderId\)/.test(review)],
 ['server requires a verified payment confirmation for approval',/payment_confirmed/.test(review)&&/decision === "approve"/.test(review)],
 ['server rejects finalized orders from being reviewed again',/\["paid", "fulfilled", "cancelled", "refunded"\]\.includes\(order\.status\)/.test(review)],
 ['rejection RPC updates order and payment atomically, records reason, restores reserved stock and writes an audit event',/reject_order_payment_atomic/.test(rejection)&&/update public.orders/.test(rejection)&&/update public.payments/.test(rejection)&&/release_order_inventory_reservation/.test(rejection)&&/inventory_released/.test(rejection)&&/admin_payment_rejected/.test(rejection)&&/p_reviewed_by/.test(rejection)],
 ['rejected delivered COD orders never restore stock already shipped to customers',/fulfilment_status, 'unfulfilled'\) <> 'delivered'/.test(deliveredCodGuard)&&/release_order_inventory_reservation/.test(deliveredCodGuard)],
 ['admin order list separates pending proof, awaiting proof, verified and rejected history',/needs_review/.test(app)&&/awaiting_proof/.test(app)&&/orderFilter==='rejected'/.test(app)&&/Open full order details/.test(app)],
 ['rejected orders are removed from the pending review queue and remain visible in rejected history',/o.status==='pending'&&paymentStatus==='proof_submitted'/.test(app)&&/o.status==='failed'\|\|paymentStatus==='rejected'/.test(app)],
 ['hoodie order detail exposes customer address, size, colour, SKU, payment and delivery timeline',/details.phone/.test(app)&&/details.address/.test(app)&&/variant_label/.test(app)&&/variant_sku/.test(app)&&/Transaction reference/.test(app)&&/delivered_at/.test(app)],
 ['admin review refreshes the order queue from server-confirmed state',/functions\.invoke\('admin-review-order',\{body:\{order_id:id,decision,payment_confirmed:decision==='approve',transaction_reference,rejection_reason\}\}\)/.test(app)&&/await refreshOrders\(\)/.test(app)&&/inventory_released: rejected\.inventory_released === true/.test(review)],
 ['Verified approval and rejection write customer-scoped notifications',/notifyCustomer = async \(decision: "approve" \| "reject"\)/.test(review)&&/\.from\("user_notifications"\)\.insert/.test(review)&&/user_id: order\.user_id/.test(review)],
 ['Admin payment review displays affiliate reconciliation and notification persistence failures as separate follow-up warnings',/setShippingNotice\(data\?\.affiliate_warning/.test(app)&&/data\?\.notification_warning/.test(app)&&/customer notification needs manual follow-up/.test(app)&&/affiliate commission needs follow-up/.test(app)],
 ['Initial COD and manual payment approvals expose affiliate commission failures using the same warning contract consumed by the admin UI', (review.split('affiliate_warning:e instanceof Error?e.message').length-1)===2 && review.includes('affiliate_reconciliation_required:true') && app.includes('data?.affiliate_warning') && app.includes('Order payment is confirmed, but affiliate commission needs follow-up:')],
 ['Payment notification failure is surfaced without hiding the finalized payment decision',/notification_warning: notificationWarning/.test(review)&&/Your MÉZORIA payment is confirmed/.test(review)&&/Your MÉZORIA payment was not approved/.test(review)],
 ['Customer notifications are sent only after the payment decision succeeds',review.indexOf('const notificationWarning = await notifyCustomer("approve")')>review.indexOf('if(finalizeError||!finalized?.success)')&&review.indexOf('const notificationWarning = await notifyCustomer("reject")')>review.indexOf('if (rejectError || !rejected?.success)')],

 ['COD reconciliation surfaces successful cash collection when customer notification persistence fails',/data\?\.notification_warning/.test(cod)&&/Customer notification needs manual follow-up/.test(cod)&&/role="status"/.test(cod)],
 ['admin fulfilment transitions advance one step at a time',/allowedFulfilment:Record<string,string\[]>/.test(app)&&/allowedFulfilment\[currentFulfilment\]\?\.includes\(value\)/.test(app)],
 ['admin fulfilment selector excludes cancellation and return terminal states',/\['unfulfilled','processing','packed','shipped','delivered'\]\.map/.test(app)&&!/\['unfulfilled','processing','packed','shipped','delivered','cancelled','returned'\]\.map/.test(app)],
 ['admin fulfilment exceptions are routed to dedicated cancellation or return workflows',/dedicated cancellation or return workflow/.test(app)],
 ['paid-order reconciliation runs before the finalized-order rejection guard',review.indexOf('if (order.status === "paid" && currentPayment.status === "approved"')<review.indexOf('["paid", "fulfilled", "cancelled", "refunded"].includes(order.status)')],
 ['paid-order retry reconciles missing affiliate commissions without changing payment status',review.includes('affiliate_reconciliation_required')&&review.includes('recordAffiliateConversion()')&&review.includes('Paid order access and any eligible affiliate commission were reconciled')],
 ['admin UI offers a paid-order reconciliation action without asking for a new payment reference',app.includes('Reconcile paid order')&&app.includes("orderStatus!=='paid'")&&app.includes('Payment status will not change.')],

];
for(const [name,ok] of checks)assert.equal(ok,true,'Admin order review audit failed: '+name);
console.log('Admin order review and manual-payment authorization audit passed ('+checks.length+' assertions).');
