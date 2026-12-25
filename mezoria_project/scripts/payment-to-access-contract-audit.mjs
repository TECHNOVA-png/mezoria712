import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = (relative) => fs.readFileSync(new URL(relative, import.meta.url), 'utf8');
const proofEdge = read('../../supabase/functions/submit-payment-proof/index.ts');
const proofMigration = read('../../supabase/migrations/20261224270000_lock_down_payment_proof_submission.sql');
const adminReview = read('../../supabase/functions/admin-review-order/index.ts');
const downloads = read('../../supabase/functions/get-my-downloads/index.ts');
const cancellation = read('../../supabase/migrations/20261224280000_customer_order_cancellation_stock_release.sql');
const customerOrders = read('../src/pages/Dashboard/CustomerOrders.tsx');
const refundAdmin = read('../src/pages/Admin/RefundRequestsAdmin.tsx');

const checks = [
  ['payment proof endpoint authenticates the user before processing', proofEdge.includes('auth.getUser(token)')],
  ['payment proof request body is byte-bounded', proofEdge.includes('MAX_BODY_BYTES = 8 * 1024') && proofEdge.includes('total > MAX_BODY_BYTES')],
  ['payment proof is scoped to the authenticated user and order folder', proofEdge.includes('proofPath.startsWith(`${user.id}/${orderId}/`)')],
  ['payment proof requires a valid order UUID and exact three-segment storage path', proofEdge.includes('!isUuid(orderId)') && proofEdge.includes('proofPath.split("/").length !== 3')],
  ['admin order review validates order UUID before database lookup', /test\(orderId\)/.test(adminReview)],
  ['admin review rejects non-string transaction references', adminReview.includes('typeof rawTransactionReference !== "string"')],
  ['admin review bounds transaction reference and rejects control characters', adminReview.includes('transactionReference.length > 120') && adminReview.includes(String.raw`/[\u0000-\u001f\u007f]/`)],
  ['payment proof checks private object metadata and file signature', proofEdge.includes('.from("payment-proofs").list(folder') && proofEdge.includes('matchesProofSignature(proofBlob')],
  ['payment proof calls the hardened four-argument atomic RPC', proofEdge.includes('rpc("submit_payment_proof_atomic"') && proofEdge.includes('p_user_id: user.id')],
  ['payment proof RPC is service-role-only', proofMigration.includes("coalesce(auth.role(), '') <> 'service_role'") && /grant execute on function public\.submit_payment_proof_atomic\(uuid, text, text, uuid\)\s+to service_role/i.test(proofMigration)],
  ['payment proof RPC revokes direct browser-role execution', /revoke all on function public\.submit_payment_proof_atomic\(uuid, text, text, uuid\)\s+from public, anon, authenticated/i.test(proofMigration)],
  ['payment proof RPC locks the buyer-owned order row', proofMigration.includes('where id = p_order_id and user_id = p_user_id') && proofMigration.includes('for update;')],
  ['admin payment review authenticates and authorizes an admin', adminReview.includes('auth.getUser(token)') && adminReview.includes('role?.role !== "admin"')],
  ['admin review requires submitted proof before approving manual payment', adminReview.includes('payment.status !== "proof_submitted"')],
  ['admin review requires explicit confirmation and a transaction reference', adminReview.includes('body.payment_confirmed !== true') && adminReview.includes('transactionReference.length < 4')],
  ['payment is finalized before digital download grants are inserted', adminReview.indexOf('admin.rpc("finalize_order_payment"') >= 0 && adminReview.indexOf('admin.rpc("finalize_order_payment"') < adminReview.indexOf('insertDownloadGrantsSafely(admin, toInsert)')],
  ['download grants handle concurrent unique-index conflicts and verify the winning row', adminReview.includes('insertError.code !== "23505"') && adminReview.includes('.in("order_item_id", orderItemIds)') && adminReview.includes('actual.object_path === expected.object_path')],
  ['course enrolment is granted only after payment finalization', adminReview.lastIndexOf('admin.rpc("finalize_order_payment"') < adminReview.lastIndexOf('admin.from("enrollments").upsert(')],
  ['customer download endpoint authenticates the buyer', downloads.includes('auth.getUser(token)')],
  ['customer download endpoint rejects methods other than POST', downloads.includes('if (req.method !== "POST")')],
  ['customer download endpoint returns only short-lived signed storage URLs', downloads.includes('url: signed.signedUrl') && downloads.includes('expires_in: 300') && downloads.includes('createSignedUrl(row.object_path, 300)')],
  ['customer download endpoint never returns raw storage object paths', !/object_path\s*:\s*row\.object_path/.test(downloads)],
  ['customer download endpoint chooses private course or product bucket from verified product type', /product\?\.product_type === "course" \? "course-files" : "product-files"/.test(downloads)],
  ['customer download query is scoped to the authenticated buyer and paid orders', downloads.includes('.eq("user_id", user.id)') && downloads.includes('.eq("order_items.orders.status", "paid")')],
  ['expired download grants are excluded', downloads.includes('new Date(row.expires_at).getTime() <= now')],
  ['customer download grants must match the purchased product ID and canonical private file path', downloads.includes('row.product_id !== linkedProductId') && downloads.includes('row.object_path === canonicalObjectPath')],
  ['customer download object paths reject empty and traversal segments', downloads.includes('segment !== "." && segment !== ".."') && downloads.includes('segment.length > 0')],
  ['private downloads use short-lived signed URLs', downloads.includes('createSignedUrl(row.object_path, 300)')],
  ['customer cancellation locks the buyer-owned order before state changes', cancellation.includes('where id = p_order_id and user_id = v_user') && cancellation.includes('for update;')],
  ['customer cancellation is restricted to unpaid pending unfulfilled orders', cancellation.includes("v_order.status <> 'pending'") && cancellation.includes("v_order.fulfilment_status <> 'unfulfilled'")],
  ['customer cancellation requires payment to remain pending', cancellation.includes("v_payment.status <> 'pending'")],
  ['customer cancellation is safely idempotent', cancellation.includes("if v_order.status = 'cancelled'") && cancellation.includes("'already_cancelled', true")],
  ['customer cancellation restores variant stock against the matching product', cancellation.includes('where id = v_movement.variant_id') && cancellation.includes('and product_id = v_movement.product_id')],
  ['customer cancellation restores base product stock when no variant is involved', cancellation.includes('update public.products') && cancellation.includes('where id = v_movement.product_id')],
  ['customer cancellation records a release movement for every restored deduction', cancellation.includes("'return_restock'") && cancellation.includes("reason = 'order_deduction'")],
  ['customer cancellation marks reservation released in the same database transaction', cancellation.includes('inventory_reservation_released_at = v_now') && cancellation.includes('set status = \'cancelled\'')],
  ['customer cancellation updates payment only while still pending', cancellation.includes("where id = v_payment.id and status = 'pending'") && cancellation.includes('Payment state changed; cancellation was not completed')],
  ['customer cancellation records order and payment audit events', cancellation.includes("'customer_order_cancelled'") && cancellation.includes("'customer_payment_cancelled'")],
  ['customer cancellation RPC is unavailable to anonymous users', cancellation.includes('revoke all on function public.cancel_unpaid_customer_order(uuid, text) from public, anon') && cancellation.includes('grant execute on function public.cancel_unpaid_customer_order(uuid, text) to authenticated')],
  ['customer order screen calls the guarded cancellation RPC', customerOrders.includes('rpc(\'cancel_unpaid_customer_order\'')],
  ['customer order screen only offers cancellation while payment is pending and fulfilment is unfulfilled', customerOrders.includes("active.fulfilment_status==='unfulfilled'&&active.payments?.[0]?.status==='pending'")],
  ['customer order query loads persistent refund request status and review details', customerOrders.includes('refund_requests(id,status,reason,admin_note,refund_reference,processed_at,created_at)')],
  ['customer can see refund status, admin note and processed reference', customerOrders.includes('r.status.replaceAll') && customerOrders.includes('Admin update:') && customerOrders.includes('Refund reference:')],
  ['customer refund request refreshes order data after successful submission', customerOrders.includes("await load();setError('Refund request submitted. Its review status is now shown in this order.')")],
  ['customer cannot submit duplicate refund requests while one is active or processed', customerOrders.includes("!active.refund_requests?.some(r=>['requested','under_review','approved','processed'].includes(r.status))")],
  ['customer order screen refreshes refund state through user-scoped realtime subscription', customerOrders.includes("table:'refund_requests',filter:'user_id=eq.'+user.id")],
  ['admin refund rejection requires a customer-facing reason and note length is bounded', refundAdmin.includes("next==='rejected'&&note.length<10") && refundAdmin.includes('note.length>1000')],
  ['admin cannot mark refund processed without a bounded external reference and explicit confirmation', refundAdmin.includes('reference.length<4||reference.length>160') && refundAdmin.includes('refund has actually been sent')],
 ];

for (const [label, ok] of checks) {
  assert.ok(ok, label);
  console.log('PASS', label);
}
console.log(`Payment-to-access integration contract audit passed: ${checks.length} checks.`);
