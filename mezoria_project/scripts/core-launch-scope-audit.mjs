import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const app = read('src/App.tsx');
const affiliate = read('src/pages/Affiliate/Affiliate.tsx');
const affiliateAdmin = read('src/pages/Admin/AffiliateAdmin.tsx');
const academy = read('src/pages/Academy/Academy.tsx');
const courseCheckout = read('src/pages/Academy/CourseCheckout.tsx');
const customerOrders = read('src/pages/Dashboard/CustomerOrders.tsx');
const checkoutStart = app.indexOf('function Checkout(');
const dashboardStart = app.indexOf('function Dashboard()', checkoutStart);
const checkout = app.slice(checkoutStart, dashboardStart);
const createOrder = read('../supabase/functions/create-order/index.ts');
const courseOrder = read('../supabase/functions/create-course-order/index.ts');
const proofFunction = read('../supabase/functions/submit-payment-proof/index.ts');
const downloads = read('../supabase/functions/get-my-downloads/index.ts');

const checks = [
  ['Core storefront, product, cart and checkout routes are registered', ['/shop','/product/:slug','/cart','/checkout'].every((route) => app.includes('path="' + route + '"'))],
  ['Affiliate public application route is registered', app.includes('path="/affiliate"')],
  ['Academy catalogue, course detail and enrolment routes are registered', app.includes('path="/academy"') && app.includes('path="/academy/:slug"') && app.includes('path="/academy/:slug/enrol"')],
  ['Hoodie checkout requires Pakistan delivery details', checkout.includes("physical&&(country!=='PK'") && checkout.includes('details.address.trim().length<5') && checkout.includes('details.city.trim().length<2')],
  ['COD is restricted to physical-only carts in Pakistan', checkout.includes("items.every(p=>p.product_type==='physical')") && checkout.includes("country==='PK'")],
  ['Checkout submits proof through the Edge Function, not a browser RPC', checkout.includes('/functions/v1/submit-payment-proof') && !checkout.includes('rpc("submit_payment_proof_atomic"')],
  ['Checkout sends a stable idempotency key to order creation', checkout.includes('checkout_request_id:requestId')],
  ['Order creation resolves product records server-side', createOrder.includes('from("products")') && createOrder.includes('.in("id",ids)')],
  ['Order creation enforces Pakistan-only physical product rules', /product_type\\s*===\\s*["']physical["']/.test(createOrder) && /country\\s*!==\\s*["']PK["']/.test(createOrder)],
  ['Order creation validates payment method against configured methods', createOrder.includes('allowed.includes(method)')],
  ['Affiliate application enforces the minimum 500 audience threshold', affiliate.includes('followerCount<500')],
  ['Affiliate application requires a public audience-proof URL', affiliate.includes("key==='follower_proof_url'") && affiliate.includes('Add a public profile or audience-proof URL.')],
  ['Affiliate referral link is not activated before admin approval', affiliate.includes('Your referral link will activate after admin approval.')],
  ['Affiliate admin has approval and rejection review actions', /approve|reject/.test(affiliateAdmin)],
  ['Affiliate reporting loads clicks, conversions, commissions and payouts', ['affiliate_clicks','affiliate_conversions','affiliate_commissions','affiliate_payouts'].every((table) => affiliate.includes("from('" + table + "')"))],
  ['Affiliate referral attribution is passed into course checkout', courseCheckout.includes('referral_code: referralCode')],
  ['Course checkout explicitly identifies current Pakistan-only limitation', courseCheckout.includes("country_code: 'PK'") && courseOrder.includes('if (country !== "PK")')],
  ['Course enrolment requires a verified authenticated session', courseOrder.includes('auth.getUser(token)')],
  ['Course price is loaded from the published course record on the server', courseOrder.includes('from("courses").select("id,title,price,currency,status")') && courseOrder.includes('course.status !== "published"')],
  ['Course access is deferred until admin payment verification', courseCheckout.includes('only after admin verifies your payment')],
  ['Payment proof Edge Function verifies auth and order-scoped user path', proofFunction.includes('auth.getUser(token)') && proofFunction.includes('proofPath.startsWith')],
  ['Payment proof Edge Function checks stored MIME, size and file signature', proofFunction.includes('allowedTypes.has(storedMime') && proofFunction.includes('storedSize > 10 * 1024 * 1024') && proofFunction.includes('matchesProofSignature')],
  ['Payment proof uses privileged atomic RPC with authenticated user ID', proofFunction.includes('p_user_id: user.id') && proofFunction.includes('submit_payment_proof_atomic')],
  ['Customer order history is scoped to the signed-in user', customerOrders.includes(".eq('user_id',user.id)")],
  ['Private digital downloads use short-lived signed URLs', downloads.includes('createSignedUrl(row.object_path, 300)')],
  ['AI Tutor is not a dependency of the normal course catalogue', !academy.includes('AI Tutor') && !courseCheckout.includes('AI Tutor')],
];

let passed = 0;
for (const [name, result] of checks) {
  try { assert.ok(result, name); passed += 1; process.stdout.write('PASS ' + name + '\\n'); }
  catch { process.stderr.write('FAIL ' + name + '\\n'); process.exitCode = 1; }
}
process.stdout.write('\\nCore launch scope audit: ' + passed + '/' + checks.length + ' checks passed.\\n');