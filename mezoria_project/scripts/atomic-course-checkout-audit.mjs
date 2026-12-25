import fs from 'node:fs';
import assert from 'node:assert/strict';
const sql=fs.readFileSync(new URL('../../supabase/migrations/20261225560000_atomic_course_checkout.sql',import.meta.url),'utf8');
const edge=fs.readFileSync(new URL('../../supabase/functions/create-course-order/index.ts',import.meta.url),'utf8');
const checks=[
 ['course checkout adds a unique idempotency key',sql.includes('orders_checkout_request_id_key')],
 ['RPC requires authenticated user ownership',sql.includes('auth.uid() <> p_user_id')],
 ['RPC locks the course row before pricing',sql.includes('where id = p_course_id\n  for update')],
 ['only published courses can be ordered',sql.includes("v_course.status <> 'published'")],
 ['server-side course price is recalculated',sql.includes('v_expected_total := round(v_course.price')],
 ['submitted total must match current course price',sql.includes('abs(v_expected_total - p_total) > 0.01')],
 ['active and completed enrolments cannot be purchased again',sql.includes("e.status in ('active','completed')")],
 ['existing pending course orders are reused',sql.includes("and o.status = 'pending'")&&sql.includes("'reused_pending', true")],
 ['order, course line item and pending payment are created atomically',sql.includes('insert into public.orders')&&sql.includes('insert into public.order_items')&&sql.includes('insert into public.payments')],
 ['payment remains pending until admin verification',sql.includes("'pending','PKR'")&&sql.includes("'pending', v_expected_total")],
 ['RPC is executable only by authenticated users',sql.includes('grant execute on function public.create_course_order_atomic')&&sql.includes('to authenticated')],
 ['Edge Function invokes the atomic course-order RPC',edge.includes('rpc("create_course_order_atomic"')]
];
for(const [label,ok] of checks){assert.ok(ok,label);console.log('PASS',label);}
console.log(`Atomic course checkout audit passed: ${checks.length} checks.`);