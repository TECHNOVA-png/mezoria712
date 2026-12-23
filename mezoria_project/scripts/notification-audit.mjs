import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../src/pages/Admin/AdminActivityFeed.tsx', import.meta.url), 'utf8');
const checks = [
  ['Realtime order inserts are distinguished from confirmed sales', source.includes("const title = ['paid', 'completed', 'succeeded', 'confirmed'].includes(status) ? 'New paid order' : 'New order received'")],
  ['Order status changes announce payment confirmation', source.includes("'Payment confirmed'")],
  ['Order deletion refreshes the admin queue without a duplicate wildcard listener', source.includes("event: 'DELETE', schema: 'public', table: 'orders'") && !source.includes("event: '*', schema: 'public', table: 'orders'")],
  ['Enquiry status changes are announced and deleted enquiries refresh the queue', source.includes("event: 'UPDATE', schema: 'public', table: 'contact_messages'") && source.includes("event: 'DELETE', schema: 'public', table: 'contact_messages'")],
  ['Affiliate status changes are announced and deleted applications refresh the queue', source.includes("event: 'UPDATE', schema: 'public', table: 'affiliates'") && source.includes("event: 'DELETE', schema: 'public', table: 'affiliates'")],
  ['Order fulfilment changes announce fulfilment updates', source.includes("'Order fulfilment updated'")],
  ['Payment inserts are monitored', source.includes("event: 'INSERT', schema: 'public', table: 'payments'")],
  ['Payment status updates are monitored', source.includes("event: 'UPDATE', schema: 'public', table: 'payments'")],
  ['Enrolment inserts are monitored', source.includes("event: 'INSERT', schema: 'public', table: 'enrollments'")],
  ['Membership inserts and status changes are monitored', source.includes("event: 'INSERT', schema: 'public', table: 'memberships'") && source.includes("event: 'UPDATE', schema: 'public', table: 'memberships'")],
  ['Affiliate applications and commissions are monitored', source.includes("table: 'affiliates'") && source.includes("table: 'affiliate_commissions'")],
  ['Affiliate payout requests and status changes are monitored', source.includes("event: 'INSERT', schema: 'public', table: 'affiliate_payouts'") && source.includes("event: 'UPDATE', schema: 'public', table: 'affiliate_payouts'")],
  ['Refund requests and status changes are monitored', source.includes("event: 'INSERT', schema: 'public', table: 'refund_requests'") && source.includes("event: 'UPDATE', schema: 'public', table: 'refund_requests'")],
  ['Certificate requests and issuance are monitored', source.includes("table: 'course_certificate_requests'") && source.includes("table: 'course_certificates'")],
  ['Lesson completion is monitored', source.includes("table: 'lesson_progress'") && source.includes("'Lesson completed'")],
  ['Talent and newsletter applications are monitored', source.includes("table: 'talent_applications'") && source.includes("table: 'newsletter_subscribers'")],
  ['Inventory movements are monitored', source.includes("table: 'inventory_movements'")],
  ['Support ticket creation and status changes are monitored', source.includes("event: 'INSERT', schema: 'public', table: 'support_tickets'") && source.includes("event: 'UPDATE', schema: 'public', table: 'support_tickets'")],
  ['Customer and admin support replies are monitored', source.includes("event: 'INSERT', schema: 'public', table: 'support_messages'") && source.includes("'New customer support reply'")],
  ['Open support tickets appear in the admin action queue', source.includes("from('support_tickets')") && source.includes("kind: 'support' as const") && source.includes("href: '#admin-support'")],
  ['Realtime channel is removed on component cleanup', source.includes('return () => { void client.removeChannel(channel); }')],
  ['Sound requires explicit user opt-in', source.includes("onClick={() => soundEnabled ? setSoundEnabled(false) : void enableAlerts()}")],
  ['Desktop notifications are permission-gated', source.includes("Notification.permission === 'granted'")],
  ['Notification permission is requested only from the enable action', source.includes('Notification.requestPermission()')],
  ['Admin inbox reads only notifications for the authenticated user', source.includes(".eq('user_id', user.id)")],
  ['Mark-as-read updates are scoped to the current user and unread rows', source.includes(".eq('user_id', user.id)") && source.includes(".is('read_at', null)")],
  ['Admin activity loader catches thrown request failures', source.includes('Could not load admin activity. Please try again.') && /finally\s*\{\s*setBusy\(false\);\s*\}/s.test(source)],
  ['Admin activity loader clears stale data after an expired session', source.includes('setItems([]);') && source.includes('setNotifications([]);')],
  ['Notification read updates always clear their pending state', source.includes("setMarking('');") && source.includes('Could not update this notification. Please try again.')],
  ['Alert enable action plays an explicit test tone', source.includes('const playAlert = useCallback((force = false)') && source.includes('playAlert(true);')],
  ['Desktop permission failures do not break the alert control', source.includes("setBrowserPermission('denied')")],
  ['Realtime channel subscription is cleaned up on unmount', source.includes('client.removeChannel(channel)')],
];

let failed = 0;
for (const [name, passed] of checks) {
  if (passed) console.log('PASS ' + name);
  else { failed++; console.error('FAIL ' + name); }
}
if (failed) {
  console.error(`Admin notification audit failed: ${checks.length - failed}/${checks.length} checks.`);
  process.exit(1);
}
console.log(`Admin notification audit passed: ${checks.length}/${checks.length} checks.`);
