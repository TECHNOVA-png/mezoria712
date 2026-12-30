import fs from 'node:fs';
import assert from 'node:assert/strict';
const sql=fs.readFileSync(new URL('../../supabase/migrations/20261225050000_atomic_course_checkout.sql',import.meta.url),'utf8');
const edge=fs.readFileSync(new URL('../../supabase/functions/create-course-order/index.ts',import.meta.url),'utf8');
const ui=fs.readFileSync(new URL('../src/pages/Academy/CourseCheckout.tsx',import.meta.url),'utf8');
const publicMethods=fs.readFileSync(new URL('../../supabase/migrations/20261230126000_public_checkout_payment_method_flags.sql',import.meta.url),'utf8');
const enumInputGuards=fs.readFileSync(new URL('../../supabase/migrations/20261230127000_reject_null_admin_and_course_checkout_inputs.sql',import.meta.url),'utf8');
const checks=[
 ['course checkout adds a unique idempotency key',sql.includes('orders_checkout_request_id_uidx')],
 ['RPC requires server-side service-role invocation',sql.includes("coalesce(auth.role(), '') <> 'service_role'")],
 ['RPC locks the course row before pricing',sql.includes('where id = p_course_id for update;')],
 ['only published courses can be ordered',sql.includes("v_course.status <> 'published'")],
 ['server-side course price is recalculated',sql.includes('v_expected_total := round(v_course.price')],
 ['submitted total must match current course price',sql.includes('round(p_total, 2) <> v_expected_total')],
 ['active and completed enrolments cannot be purchased again',sql.includes("e.status = 'active'")],
 ['existing pending course orders are reused',sql.includes("'reused_pending', true")],
 ['order, course line item and pending payment are created atomically',sql.includes('insert into public.orders')&&sql.includes('insert into public.order_items')&&sql.includes('insert into public.payments')],
 ['payment remains pending until admin verification',/values\s*\([\s\S]*?'pending',\s*v_expected_total,\s*'PKR'/i.test(sql)&&sql.includes("'pending', v_expected_total")],
 ['RPC is executable only by service role',sql.includes('to service_role')&&sql.includes('from public, anon, authenticated')],
 ['Edge Function invokes the atomic course-order RPC',edge.includes('rpc("create_course_order_atomic"')],
 ['course checkout requires JSON content type',edge.includes('application\\/json') && edge.includes('UnsupportedMediaType')],
 ['course checkout request body is byte-bounded',edge.includes('MAX_BODY_BYTES = 8 * 1024') && edge.includes('total > MAX_BODY_BYTES')],
 ['course checkout rejects oversized and unsupported-media requests',edge.includes('PayloadTooLarge') && edge.includes('}, 413)') && edge.includes('}, 415)')],
 ['course checkout validates object shape and UUID course ID',edge.includes('Array.isArray(parsed)') && edge.includes('test(courseId)')],
 ['course checkout validates referral code without truncating it',edge.includes('typeof body.referral_code === "string" ? body.referral_code.trim() : ""') && edge.includes('/^[a-zA-Z0-9_-]{3,64}$/.test(referralCode)') && !edge.includes('referralCode.slice')],
 ['course checkout prevents affiliates from referring their own account',edge.includes('if (found && found.user_id !== user.id) {') && edge.includes('affiliate = found;')],
 ['course checkout restricts country to its configured Pakistan payment flow',edge.includes('if (country !== "PK")') && edge.includes('Course checkout is currently configured for Pakistan')],
 ['course checkout accepts only enabled payment methods with complete instructions',edge.includes('const allowed = [') && edge.includes('if (!allowed.includes(method))') && edge.includes('payment instructions are incomplete')],
 ['course checkout validates supported currency and a positive server-calculated total',edge.includes('else if (base !== "PKR")') && edge.includes('!Number.isFinite(total) || total <= 0')],
 ['course checkout does not mark payment paid or grant access on order creation',edge.includes('p_payment_event_type: "manual_course_payment"') && sql.includes("'pending', v_expected_total") && !/status:\s*[\"']paid[\"']/.test(edge)],
 ['academy checkout displays only configured local payment methods',ui.includes("rpc('get_public_checkout_payment_methods'")&&ui.includes("const raw = Array.isArray(data?.pk) ? data.pk : []")&&ui.includes('disabled={availableMethods.length === 0}')],
 ['academy checkout displays the server-confirmed PKR amount and blocks proof without it',ui.includes('setOrderTotal(confirmedTotal)')&&ui.includes('Amount to pay:')&&ui.includes('orderTotal === null')],
 ['academy checkout preserves paise precision for the exact payable amount',ui.includes('maximumFractionDigits: 2')],
 ['changing course routes remounts a clean checkout state',ui.includes('return <CourseCheckoutContent key={slug} slug={slug} />')&&ui.includes('function CourseCheckoutContent({ slug }: { slug: string })')&&!ui.includes("setOrderId('');")],
 ['academy checkout confirms proof receipt and directs customers to order tracking',ui.includes('setProofSubmitted(true)')&&ui.includes('proofSubmitted ? <div className="notice" role="status">')&&ui.includes('View order status')],
 ['reused course orders return and display their actual payment method',edge.includes('payment_method: actualMethod')&&ui.includes('const actualMethod = typeof data.payment_method')&&ui.includes('setMethod(actualMethod)')],
 ['public checkout method RPC exposes names but not payment destinations',publicMethods.includes('jsonb_agg(method order by method_order)')&&publicMethods.includes('to anon,authenticated')],
 ['academy checkout does not log raw storage cleanup errors',!ui.includes('cleanupError')&&!ui.includes('console.warn(\'Could not clean up an unsubmitted academy payment proof upload.\',')],
 ['course order RPC rejects null payment provider',enumInputGuards.includes('p_payment_provider is null or p_payment_provider not in')],
];
for(const [label,ok] of checks){assert.ok(ok,label);console.log('PASS',label);}
console.log(`Atomic course checkout audit passed: ${checks.length} checks.`);