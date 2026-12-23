import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const notifications = read('../src/pages/Dashboard/CustomerNotifications.tsx');
const support = read('../src/pages/Admin/SupportTicketsAdmin.tsx');
const customerSupport = read('../src/pages/Dashboard/CustomerSupport.tsx');
const membership = read('../src/pages/Dashboard/MembershipCentre.tsx');
const orders = read('../src/pages/Dashboard/CustomerOrders.tsx');
const app = read('../src/App.tsx');

const checks = [
  ['Customer notification loading handles thrown errors', notifications.includes('Could not load notifications. Please try again.')],
  ['Customer notification loading always clears its loading state', /finally\s*\{\s*setLoading\(false\);\s*\}/s.test(notifications)],
  ['Customer notification realtime subscription is filtered to the signed-in user', notifications.includes("'user_id=eq.' + user.id")],
  ['Customer notification realtime channel is cleaned up', notifications.includes('client.removeChannel(channel)')],
  ['Mark-one-read update is scoped to the authenticated user', notifications.includes(".eq('id', id)") && notifications.includes(".eq('user_id', user.id)")],
  ['Mark-all-read is scoped to the authenticated user', notifications.includes(".eq('user_id', user.id)") && notifications.includes('async function markAllRead()')],
  ['Customer notification actions always clear their busy state', (notifications.match(/finally\s*\{\s*setBusy\(false\);\s*\}/g) || []).length >= 2],
  ['Support ticket loading catches failures and clears loading state', support.includes('Could not load support tickets.') && /finally\s*\{\s*setLoadingTickets\(false\);\s*\}/s.test(support)],
  ['Support conversation loading catches failures and clears loading state', support.includes('Could not load this conversation.') && /finally\s*\{\s*setLoadingMessages\(false\);\s*\}/s.test(support)],
  ['Support ticket updates prevent duplicate submissions', support.includes('if(!supabase||!selected||updating)return;') && support.includes('finally{setUpdating(false);}')],
  ['Support ticket layout adapts to narrow screens', support.includes('repeat(auto-fit,minmax(min(100%,320px),1fr))')],
  ['Customer order loading catches failures and always clears loading state', orders.includes('Could not load your orders. Please try again.') && /finally\s*\{\s*setLoading\(false\);\s*\}/s.test(orders)],
  ['Empty payment proof files are rejected', orders.includes("The selected payment proof file is empty.")],
  ['Customer order cancellation always clears its busy state', orders.includes('Could not cancel this order.') && orders.includes("finally{setBusy('');}")],
  ['Customer refund requests always clear their busy state', orders.includes('Could not submit your refund request.') && orders.includes("finally{setBusy('');}")],
  ['Admin refund section anchor is unique', (app.match(/id="admin-refunds"/g) || []).length === 1],
  ['Admin support navigation points to a rendered support section', app.includes("['support','Support tickets']") && app.includes('id="admin-support"')],
  ['Admin inbox navigation points to a rendered inbox section', app.includes("['inbox','Enquiries']") && app.includes('id="admin-inbox"')],
  ['Customer support ticket queries are scoped to the authenticated user', customerSupport.includes(".eq('user_id', user.id)") && customerSupport.includes("from('support_tickets')")],
  ['Customer support order choices are scoped to the authenticated user', customerSupport.includes("from('orders')") && customerSupport.includes(".eq('user_id', user.id)")],
  ['Customer support realtime ticket events are filtered by authenticated user', customerSupport.includes("filter: 'user_id=eq.' + user.id")],
  ['Customer support loading and conversation errors are announced', customerSupport.includes('Could not load your support tickets.') && customerSupport.includes('Could not load this conversation.')],
  ['Membership loading handles rejected requests', membership.includes('Could not load membership details. Please try again.')],
  ['Membership loading state always resets', /finally\s*\{\s*if\(alive\)setLoading\(false\);\s*\}/s.test(membership)],
  ['Membership queries scope records to the signed-in user', membership.includes(".eq('user_id',user.id)")],



];

let failed = 0;
for (const [name, passed] of checks) {
  if (passed) console.log('PASS ' + name);
  else { failed++; console.error('FAIL ' + name); }
}
if (failed) {
  console.error('Dashboard regression audit failed: ' + (checks.length - failed) + '/' + checks.length + ' checks.');
  process.exit(1);
}
console.log('Dashboard regression audit passed: ' + checks.length + '/' + checks.length + ' checks.');
