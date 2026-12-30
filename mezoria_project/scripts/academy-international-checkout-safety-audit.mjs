import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const courseEdge = readFileSync(new URL('../../supabase/functions/create-course-order/index.ts', import.meta.url), 'utf8');
const courseSql = readFileSync(new URL('../../supabase/migrations/20261225050000_atomic_course_checkout.sql', import.meta.url), 'utf8');
const productEdge = readFileSync(new URL('../../supabase/functions/create-order/index.ts', import.meta.url), 'utf8');
const coursePage = readFileSync(new URL('../src/pages/Academy/CourseCheckout.tsx', import.meta.url), 'utf8');
const checks = [
  ['Academy international country requests remain explicitly blocked until the paired migration exists', courseEdge.includes('if (country !== "PK")') && courseEdge.includes('Course checkout is currently configured for Pakistan')],
  ['Course RPC still limits methods to Pakistan manual-payment options', courseSql.includes("p_payment_provider not in ('jazzcash', 'easypaisa', 'bank_transfer')")],
  ['Course RPC stores PKR and Pakistan country metadata rather than pretending USD is supported', courseSql.includes("'PKR', v_expected_total, 0, v_expected_total") && courseSql.includes("'country_code', 'PK'")],
  ['Course checkout keeps manual proof and admin approval as separate steps', courseEdge.includes('status: "pending"') && !/status:\s*["']paid["']/.test(courseEdge)],
  ['Academy checkout displays only server-enabled Pakistan payment methods and states international limitation', coursePage.includes("rpc('get_public_checkout_payment_methods'") && coursePage.includes('data?.pk') && coursePage.includes('availableMethods.map') && coursePage.includes('availableMethods.length === 0') && coursePage.includes('contact MÉZORIA for international enrolment')],
  ['Academy payment proof is blocked until the confirmed PKR order total is available and shown to two decimals', coursePage.includes('const confirmedTotal = Number(data.total)') && coursePage.includes('orderTotal === null') && coursePage.includes('Amount to pay:') && coursePage.includes('minimumFractionDigits: 2') && coursePage.includes('maximumFractionDigits: 2')],
  ['Academy proof receipt confirms order reference, course, total and payment method', coursePage.includes('<strong>Payment proof received.</strong>') && coursePage.includes('<strong>Order reference:</strong> {orderId}') && coursePage.includes('<strong>Course:</strong> {course.title}') && coursePage.includes('<strong>Order total:</strong>') && coursePage.includes('<strong>Payment method:</strong>') && coursePage.includes('View order status')],
  ['Reused Academy orders return and display the server-confirmed payment method', courseEdge.includes('const actualMethod = String(checkout.payment_method || method);') && courseEdge.includes('payment_method: actualMethod,') && coursePage.includes("const actualMethod = typeof data.payment_method === 'string' ? data.payment_method : method;") && coursePage.includes('setMethod(actualMethod)')],
  ['General digital checkout supports Payoneer only when complete instructions are configured', productEdge.includes('pay.payoneer_enabled&&String(pay.payoneer_instructions||"").trim()?["payoneer"]:[]') && productEdge.includes('const currency=country==="PK"?"PKR":"USD"')],
  ['Physical products remain Pakistan-only in general checkout', productEdge.includes('country!=="PK"&&p.product_type==="physical"') && productEdge.includes('Cash on delivery is only available for physical-product-only orders delivered in Pakistan.')],
  ['International Academy sales must not be enabled by changing only the Edge Function', courseSql.includes('create or replace function public.create_course_order_atomic') && courseSql.includes('p_payment_provider not in')],
];
for (const [name, passed] of checks) {
  assert.ok(passed, name);
  console.log('PASS ' + name);
}
console.log('Academy international checkout safety gate passed: ' + checks.length + '/' + checks.length + '.');
