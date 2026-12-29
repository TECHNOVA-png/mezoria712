import fs from 'node:fs';
import assert from 'node:assert/strict';
const edge=fs.readFileSync(new URL('../../supabase/functions/submit-payment-proof/index.ts',import.meta.url),'utf8');
const migration=fs.readFileSync(new URL('../../supabase/migrations/20261224270000_lock_down_payment_proof_submission.sql',import.meta.url),'utf8');
const compatibility=fs.readFileSync(new URL('../../supabase/migrations/20261229231000_restore_payment_proof_edge_compatibility.sql',import.meta.url),'utf8');
const customerOrders=fs.readFileSync(new URL('../src/pages/Dashboard/CustomerOrders.tsx',import.meta.url),'utf8');
const checks=[
 ['payment proof uses the atomic database RPC',edge.includes('rpc("submit_payment_proof_atomic"')],
 ['Edge Function passes all four arguments in the staged RPC contract',edge.includes('p_order_id: orderId')&&edge.includes('p_proof_path: proofPath')&&edge.includes('p_reference: reference')&&edge.includes('p_user_id: user.id')],
 ['staged migration defines the matching four-argument RPC',/create (?:or replace )?function public\.submit_payment_proof_atomic\(\s*p_order_id uuid,\s*p_proof_path text,\s*p_reference text,\s*p_user_id uuid\s*\)/i.test(migration)],
 ['staged RPC requires service-role execution',migration.includes("coalesce(auth.role(), '') <> 'service_role'")],
 ['staged RPC binds the order to the supplied authenticated user identity',migration.includes('where id = p_order_id and user_id = p_user_id')],
 ['browser roles cannot invoke the state-changing RPC directly',/revoke all on function public\.submit_payment_proof_atomic\(uuid, text, text, uuid\)\s+from public, anon, authenticated/i.test(migration)],
 ['only service role receives RPC execution permission',/grant execute on function public\.submit_payment_proof_atomic\(uuid, text, text, uuid\)\s+to service_role/i.test(migration)],
 ['legacy RPC is retained temporarily for deployed Edge Function compatibility',migration.includes("to_regprocedure('public.submit_payment_proof_atomic(uuid,text,text)')")&&!migration.includes('drop function if exists public.submit_payment_proof_atomic(uuid, text, text)')],
 ['legacy RPC compatibility is temporarily retained for the deployed v7 user-client caller',compatibility.includes('grant execute on function public.submit_payment_proof_atomic(uuid, text, text)')&&compatibility.includes('to authenticated')&&compatibility.includes('set search_path = public')],
 ['payment proof authenticates the caller before privileged work',edge.includes('auth.getUser(token)')],
 ['payment proof verifies the private file signature before state mutation',edge.includes('matchesProofSignature(proofBlob')],
 ['payment proof verifies private storage object size and MIME metadata',edge.includes('storedSize > 10 * 1024 * 1024')&&edge.includes('allowedTypes.has(storedMime || "")')],
 ['payment proof RPC keeps order and payment changes atomic',edge.includes('submit_payment_proof_atomic')],
 ['customer order UI submits proof through the validating Edge Function',customerOrders.includes('/functions/v1/submit-payment-proof')],
 ['customer order UI does not call the privileged proof RPC directly',!customerOrders.includes('rpc(\'submit_payment_proof_atomic\'')&&!customerOrders.includes('rpc("submit_payment_proof_atomic"')],
  ['privileged RPC pins an empty search_path',migration.includes('security definer')&&migration.includes("set search_path = ''")],
  ['Edge Function accepts POST only',edge.includes('if (req.method !== "POST")')],
  ['request JSON body has a hard byte limit',edge.includes('const MAX_BODY_BYTES = 8 * 1024')&&edge.includes('total > MAX_BODY_BYTES')],
  ['proof object is checked in the private payment-proofs bucket',edge.includes('.from("payment-proofs").list')&&edge.includes('.from("payment-proofs").download')],
  ['proof object must match the exact requested filename',edge.includes('file.id !== null && file.name === fileName')],
  ['proof MIME and object size are allowlisted before download',edge.includes('allowedTypes.has(storedMime || "")')&&edge.includes('storedSize > 10 * 1024 * 1024')],
  ['downloaded proof bytes must match stored metadata size',edge.includes('proofBlob.size !== storedSize')],
  ['proof bytes are signature-checked before atomic RPC call',edge.indexOf('matchesProofSignature(proofBlob') < edge.indexOf('admin.rpc("submit_payment_proof_atomic"')],
];
for(const [label,ok] of checks){assert.ok(ok,label);console.log('PASS',label);}
console.log(`Payment proof RPC contract audit passed: ${checks.length} checks.`);
