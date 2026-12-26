import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ui=readFileSync(new URL('../src/pages/Admin/AdminSellerPaymentReview.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const sql=readFileSync(new URL('../../supabase/migrations/20261225150000_seller_checkout_workflows.sql',import.meta.url),'utf8');
const checks=[
['admin payment review is mounted inside seller admin section',app.includes('<AdminSellerPaymentReview/>')&&app.includes('AdminSellerManagement')],
['queue uses admin-only RPC',ui.includes("rpc('admin_list_seller_store_payment_proofs')")&&sql.includes('private.is_admin()')],
['proof files use short-lived signed URLs',ui.includes('createSignedUrl(proof.object_path,300)')],
['verification and rejection use server review RPC',ui.includes("p_decision:decision")&&ui.includes("review_seller_store_payment_proof")],
['rejection requires an explanation',ui.includes("decision==='reject'&&!message")],
['proof link failure blocks approval',ui.includes('disabled={Boolean(busy)||!proof.signedUrl}')],
['queue never updates seller order or payment tables directly',!ui.includes("from('seller_store_orders').update")&&!ui.includes("from('seller_store_payment_proofs').update")],
['admin list RPC returns only pending review proofs',sql.includes('admin_list_seller_store_payment_proofs')&&sql.includes("proof.status in ('submitted','under_review')")&&sql.includes("orders.status='payment_review'")]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Admin seller payment review audit failed: '+name);
console.log('Admin seller payment review audit passed ('+checks.length+' assertions).');
