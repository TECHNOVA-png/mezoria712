import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const orders = readFileSync(new URL('../src/pages/Dashboard/CustomerOrders.tsx', import.meta.url), 'utf8');
const checks = [
  ['Checkout accepts legacy deployed order confirmations with omitted zero-shipping field', /const serverShipping=json\.shipping_amount===undefined\|\|json\.shipping_amount===null\?0:Number\(json\.shipping_amount\)/.test(app) && !/physical&&typeof json\.shipping_amount!=='number'/.test(app)],

  ['Empty checkout has a clear recovery path to the shop', /if\(!items\.length&&!order\)return[\s\S]*?Your cart is empty\.[\s\S]*?to="\/shop"/.test(app) && app.indexOf("const {user}=useAuth()") < app.indexOf("if(!items.length&&!order)return")],
  ['Checkout requires a signed-in customer before order creation', /if\(!user\)return setMsg\('Please sign in before checkout\.'\)/.test(app)],
  ['Checkout order creation uses a persistent idempotency request key', /checkoutRequestId\.current=requestId/.test(app) && /checkout_request_id:requestId/.test(app)],
  ['Physical products are restricted to Pakistan delivery', /physical\&\&\(country!=='PK'/.test(app)],
  ['Manual proof submission validates file type and size', /Only PNG, JPG, WEBP or PDF payment proof files are accepted/.test(app) && /file\.size>10\*1024\*1024/.test(app)],
  ['Payment proof is submitted through the protected Edge Function', /functions\/v1\/submit-payment-proof/.test(app)],
  ['Customer order history is scoped to the signed-in owner', /\.eq\('user_id',user\.id\)/.test(orders)],
  ['Order tracking refreshes on order changes', /customer-orders-live-/.test(orders) && /table:'orders'/.test(orders)],
  ['Checkout empty state has mobile-friendly full-width recovery action', /checkout-empty-state/.test(css) && /\.checkout-empty-state \.pill-button\{width:100%/.test(css)],
  ['Mobile checkout fields fit narrow viewports', /\.checkout-page-panel :where\(input,select\)\{min-width:0;max-width:100%;width:100%\}/.test(css)],
];
for (const [name, passed] of checks) {
  console.log(`${passed ? 'PASS' : 'FAIL'} ${name}`);
  assert.ok(passed, name);
}
console.log(`Customer checkout journey: ${checks.length}/${checks.length} checks passed.`);
