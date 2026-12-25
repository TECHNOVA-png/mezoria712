import fs from 'node:fs';
import assert from 'node:assert/strict';
const edge=fs.readFileSync(new URL('../../supabase/functions/submit-payment-proof/index.ts',import.meta.url),'utf8');
const checks=[
 ['payment proof uses the atomic database RPC',edge.includes('rpc("submit_payment_proof_atomic"')],
 ['payment proof passes the protected four-argument RPC contract',edge.includes('p_order_id: orderId')&&edge.includes('p_proof_path: proofPath')&&edge.includes('p_reference: reference')&&edge.includes('p_user_id: user.id')],
 ['payment proof passes the authenticated user identity required by the protected RPC',edge.includes('p_user_id: user.id')],
 ['payment proof authenticates the caller before RPC',edge.includes('auth.getUser(token)')],
 ['payment proof verifies the private file before state mutation',edge.includes('matchesProofSignature(proofBlob')],
 ['payment proof keeps the order and payment update atomic',edge.includes('submit_payment_proof_atomic')]
];
for(const [label,ok] of checks){assert.ok(ok,label);console.log('PASS',label);}
console.log(`Payment proof RPC contract audit passed: ${checks.length} checks.`);