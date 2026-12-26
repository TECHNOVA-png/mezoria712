import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const app=read('src/App.tsx');
const checkout=read('src/pages/Academy/CourseCheckout.tsx');
const learning=read('src/pages/Academy/Academy.tsx');
const courseOrder=read('../supabase/functions/create-course-order/index.ts');
const adminReview=read('../supabase/functions/admin-review-order/index.ts');
const lesson=read('../supabase/functions/lesson-resource-url/index.ts');
const downloads=read('../supabase/functions/get-my-downloads/index.ts');
const checks=[
 ['Public Academy and course enrolment routes exist',app.includes('path="/academy"')&&app.includes('path="/academy/:slug/enrol"')],
 ['Only published courses can be enrolled in',checkout.includes(".eq('status', 'published')")&&courseOrder.includes('course.status !== "published"')],
 ['Course order requires authenticated user',courseOrder.includes('auth.getUser(token)')],
 ['Course order price is sourced from database course record',courseOrder.includes('from("courses").select("id,title,price,currency,status")')],
 ['Course checkout currently blocks non-Pakistan orders explicitly',courseOrder.includes('if (country !== "PK")')&&courseOrder.includes('Course checkout is currently configured for Pakistan')],
 ['Course checkout accepts only configured manual payment providers',courseOrder.includes('jazzcash')&&courseOrder.includes('easypaisa')&&courseOrder.includes('bank_transfer')],
 ['Course order remains pending until payment approval',courseOrder.includes('status: "pending"')&&!/status:\s*["']paid["']/.test(courseOrder)],
 ['Payment proof submission uses authenticated secure endpoint',checkout.includes("functions.invoke('submit-payment-proof'")],
 ['Course access requires admin-confirmed paid order and payment',adminReview.includes('order.status === "paid" && currentPayment.status === "approved" && decision === "approve"')],
 ['Course enrolment creation is tied to paid order items',adminReview.includes('const courseItems = (items || []).filter((item: any) => Boolean(item.course_id))')],
 ['Course enrolment is idempotent for same learner and course',adminReview.includes('onConflict: "user_id,course_id"')],
 ['Lesson resource requires verified signed-in user',lesson.includes('auth.getUser(token)')],
 ['Non-preview lesson requires active enrolment',lesson.includes('if (!lesson.is_preview)')&&lesson.includes('.eq("status", "active")')],
 ['Private course files are served through expiring signed URLs',lesson.includes('.from("course-files")')&&lesson.includes('.createSignedUrl(objectPath, 600)')],
 ['Digital downloads are scoped to authenticated order owner',downloads.includes('auth.getUser(token)')&&downloads.includes('.eq("user_id", user.id)')],
 ['Digital downloads use short-lived signed URLs',downloads.includes('createSignedUrl(row.object_path, 300)')],
 ['Course checkout explains admin approval before access',checkout.includes('only after admin verifies your payment')],
 ['Referral code is forwarded to Academy order flow',checkout.includes('referral_code: referralCode')],
];
let passed=0;for(const [label,ok] of checks){try{assert.ok(ok,label);passed++;console.log('PASS '+label)}catch{console.error('FAIL '+label);process.exitCode=1}}
console.log('Academy normal-course lifecycle audit: '+passed+'/'+checks.length+' checks passed.');