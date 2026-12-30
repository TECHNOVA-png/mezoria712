import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (relative) => readFileSync(new URL(relative, import.meta.url), 'utf8');
const app = read('../src/App.tsx');
const checkoutStart = app.indexOf('function Checkout(');
const dashboardStart = app.indexOf('function Dashboard(', checkoutStart);
assert.ok(checkoutStart >= 0 && dashboardStart > checkoutStart, 'Checkout component boundaries must remain discoverable.');
const checkout = app.slice(checkoutStart, dashboardStart);
const createOrder = read('../../supabase/functions/create-order/index.ts');

const checks = [
  ['Checkout sends product and variant identifiers with quantities, not browser-calculated prices', /product_id:p\.id,variant_id:p\.selected_variant_id\|\|null,quantity:/.test(checkout) && !/JSON\.stringify\(\{[^}]*\b(?:unit_price|total):/.test(checkout)],
  ['Checkout deduplicates cart lines by product and selected variant', /cartLineKey\(p\)/.test(checkout) && /new Map\(items\.map\(p=>\[cartLineKey\(p\),p\]\)\)/.test(checkout)],
  ['Checkout quantity is derived from matching cart lines', /items\.filter\(item=>cartLineKey\(item\)===cartLineKey\(p\)\)\.length/.test(checkout)],
  ['Order creation requires an authenticated customer session', /if\(!user\)return setMsg\('Please sign in before checkout\.'\)/.test(checkout) && createOrder.includes('auth.getUser(token)')],
  ['Order creation delegates authoritative totals and writes to the atomic server RPC', createOrder.includes('admin.rpc("create_order_atomic"')],
  ['Idempotency key is persisted against the customer and exact cart composition', /mezoria:checkout:\$\{user\.id\}:\$\{items\.map\(p=>cartLineKey\(p\)\)/.test(checkout) && /checkout_request_id:requestId/.test(checkout)],
  ['Idempotency key is reset when the cart composition changes', /useEffect\(\(\)=>\{checkoutRequestId\.current=null\},\[checkoutStorageKey\]\)/.test(checkout)],
  ['Order creation blocks repeat clicks while an order is being created or already exists', /if\(busy\|\|order\)return/.test(checkout)],
  ['Failed order attempts retain the same idempotency key and show a safe retry message', checkout.includes('checkoutRequestId.current=requestId') && checkout.includes('We could not confirm checkout. Check My Orders before retrying') && !checkout.includes('setMsg(e.message||\'Could not create order.\')')],
  ['COD is offered only when every cart item is a physical product', /items\.length>0&&items\.every\(p=>p\.product_type==='physical'\)/.test(checkout)],
  ['COD cannot submit a payment proof', /if\(busy\|\|orderMethod==='cod'\)return/.test(checkout)],
  ['COD confirmation clearly states payment is collected by courier without an advance proof', checkout.includes('Pay the courier in cash when your parcel arrives') && checkout.includes('No advance payment or payment screenshot is required')],
  ['Physical checkout requires Pakistan and complete delivery details', /physical&&\(country!=='PK'/.test(checkout) && checkout.includes('Complete your Pakistan delivery name, phone, street address and city.')],
  ['Digital-only checkout identifies delivery as non-shipping', checkout.includes('Digital — no shipping')],
  ['Payment proof accepts only PNG, JPEG, WEBP and PDF up to 10 MB', checkout.includes("['image/png','image/jpeg','image/webp','application/pdf']") && checkout.includes('file.size>10*1024*1024')],
  ['Payment proof requires a bounded transaction reference', checkout.includes('reference.trim().length<4||reference.trim().length>120')],
  ['Uploaded proof path is scoped to the signed-in user and created order', /const path=\x60\$\{user\.id\}\/\$\{order\}\//.test(checkout)],
  ['Uncertain proof submission outcomes retain the private upload for reconciliation', checkout.includes('Payment proof submission outcome is uncertain; retaining the private upload for reconciliation.')],
  ['Customer is told that access waits for admin verification', checkout.includes('Your order will unlock only after admin verifies the payment.')],
];

for (const [label, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'} ${label}`);
  assert.ok(passed, label);
}
console.log(`Checkout guardrails regression audit: ${checks.length}/${checks.length} checks passed.`);
