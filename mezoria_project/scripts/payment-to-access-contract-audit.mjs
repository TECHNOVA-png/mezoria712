import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = (relative) => fs.readFileSync(new URL(relative, import.meta.url), 'utf8');
const proofEdge = read('../../supabase/functions/submit-payment-proof/index.ts');
const proofMigration = read('../../supabase/migrations/20261224270000_lock_down_payment_proof_submission.sql');
const adminReview = read('../../supabase/functions/admin-review-order/index.ts');
const downloads = read('../../supabase/functions/get-my-downloads/index.ts');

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
  ['customer download query is scoped to the authenticated buyer and paid orders', downloads.includes('.eq("user_id", user.id)') && downloads.includes('.eq("order_items.orders.status", "paid")')],
  ['expired download grants are excluded', downloads.includes('new Date(row.expires_at).getTime() <= now')],
  ['customer download grants must match the purchased product ID and canonical private file path', downloads.includes('row.product_id !== linkedProductId') && downloads.includes('row.object_path === canonicalObjectPath')],
  ['customer download object paths reject empty and traversal segments', downloads.includes('segment !== "." && segment !== ".."') && downloads.includes('segment.length > 0')],
  ['private downloads use short-lived signed URLs', downloads.includes('createSignedUrl(row.object_path, 300)')]
];

for (const [label, ok] of checks) {
  assert.ok(ok, label);
  console.log('PASS', label);
}
console.log(`Payment-to-access integration contract audit passed: ${checks.length} checks.`);
