import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const notifications = read('../src/pages/Dashboard/CustomerNotifications.tsx');
const support = read('../src/pages/Admin/SupportTicketsAdmin.tsx');
const customerSupport = read('../src/pages/Dashboard/CustomerSupport.tsx');
const membership = read('../src/pages/Dashboard/MembershipCentre.tsx');
const orders = read('../src/pages/Dashboard/CustomerOrders.tsx');
const myLearning = read('../src/pages/Dashboard/MyLearning.tsx');
const adminEnrollments = read('../src/pages/Admin/AdminEnrollments.tsx');
const paymentAudit = read('../src/pages/Admin/PaymentAuditLog.tsx');
const adminCertificates = read('../src/pages/Admin/AdminCertificates.tsx');
const courseQuizPlayer = read('../src/pages/Dashboard/CourseQuizPlayer.tsx');
const app = read('../src/App.tsx');
const browserSmoke = read('../scripts/browser-smoke.mjs');

const checks = [
  ['Customer notification loading handles thrown errors', notifications.includes('Notifications could not be loaded or updated. Please refresh and try again.')],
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
  ['Customer order loading catches failures and always clears loading state', orders.includes('Your order request could not be completed. Please refresh and try again.') && /finally\s*\{\s*if\(requestSequence===loadSequence\.current\)setLoading\(false\);\s*\}/s.test(orders)],
  ['Empty payment proof files are rejected', orders.includes("The selected payment proof file is empty.")],
  ['Customer order cancellation always clears its busy state', orders.includes('Your order request could not be completed. Please refresh and try again.') && orders.includes("finally{setBusy('');}")],
  ['Customer refund requests always clear their busy state', orders.includes('Your order request could not be completed. Please refresh and try again.') && orders.includes("finally{setBusy('');}")],
  ['Admin refund section anchor is unique', (app.match(/id="admin-refunds"/g) || []).length === 1],
  ['Admin support navigation points to a rendered support section', app.includes("['support','Support tickets']") && app.includes('id="admin-support"')],
  ['Admin inbox navigation points to a rendered inbox section', app.includes("['inbox','Enquiries']") && app.includes('id="admin-inbox"')],
  ['Customer support ticket queries are scoped to the authenticated user', customerSupport.includes(".eq('user_id', user.id)") && customerSupport.includes("from('support_tickets')")],
  ['Customer support order choices are scoped to the authenticated user', customerSupport.includes("from('orders')") && customerSupport.includes(".eq('user_id', user.id)")],
  ['Customer support realtime ticket events are filtered by authenticated user', customerSupport.includes("filter: 'user_id=eq.' + user.id")],
  ['Customer support loading and conversation errors are announced', customerSupport.includes('Your support request could not be completed. Please refresh and try again.')],
  ['Customer support does not expose raw order lookup errors', !customerSupport.includes('setError(orderError.message)') && customerSupport.includes("if (orderError) setError('Your support request could not be completed. Please refresh and try again.');")],
  ['Membership loading handles rejected requests', membership.includes('Membership details could not be loaded. Please refresh and try again.')],
  ['Membership loading state always resets', /finally\s*\{\s*if\(alive\)setLoading\(false\);\s*\}/s.test(membership)],
  ['Membership queries scope records to the signed-in user', membership.includes(".eq('user_id',user.id)")],
  ['Customer payment proof rejects unsupported MIME types', orders.includes('if(!allowed.includes(proofFile.type))')],
  ['Customer payment proof rejects empty and oversized files', orders.includes('if(proofFile.size===0)') && orders.includes('proofFile.size>10*1024*1024')],
  ['Customer payment proof validates trimmed transaction reference length', orders.includes('reference.trim().length<4||reference.trim().length>120')],
  ['Customer payment proof prevents concurrent duplicate submissions', orders.includes('if(!supabase||!proofFile||busy)return;')],
  ['Customer payment proof button disables during any in-flight order action', orders.includes('disabled={!!busy||!proofFile||reference.trim().length<4||reference.trim().length>120}')],
  ['Customer payment reference field enforces native required and length limits', orders.includes('required minLength={4} maxLength={120} autoComplete="off"')],
  ['Payment proof success notice is set after refresh clears transient messages', orders.indexOf('await load();\n   setError(\'Payment proof submitted.') > orders.indexOf('const response=await fetch')],
  ['Cancel and refund controls disable while any order action is active', (orders.match(/disabled=\{!!busy\} onClick=\{\(\)=>void (cancel|refund)\(active\)\}/g)||[]).length===2],
  ['Failed payment proof submission attempts to remove its orphaned private upload', orders.includes('let uploadedPath:string|null=null;') && orders.includes("remove([uploadedPath])") && orders.includes('if(cleanup.error)console.warn')],
  ['Payment proof file is retained when the server submission outcome is uncertain', orders.includes('submissionRequestStarted=true;') && orders.includes('uploadedPath&&!submissionRequestStarted') && orders.includes('outcome is uncertain')],
  ['Payment proof cleanup failures cannot interrupt the form error/finally path', /if\(uploadedPath&&!submissionRequestStarted\)\{\s*try\{[\s\S]*?remove\(\[uploadedPath\]\)[\s\S]*?catch\(cleanupError\)/.test(orders)],
  ['Uploaded proof is marked committed only after a successful HTTP response', orders.indexOf('if(!response.ok)throw new Error') < orders.indexOf('uploadedPath=null;') && orders.indexOf('uploadedPath=null;') > orders.indexOf('const response=await fetch')],
  ['Browser smoke independently checks short passwords and contact message length', browserSmoke.includes('Short login password must fail native minimum-length validation') && browserSmoke.includes('Short registration password must fail native minimum-length validation') && browserSmoke.includes('Short contact message must fail minimum-length validation with all other fields valid')],
  ['My Learning catches dashboard load failures and always clears loading state', myLearning.includes('Your enrolments could not be loaded. Please refresh and try again.') && /finally\{setLoading\(false\);\}/.test(myLearning)],
  ['Lesson progress save catches rejected RPC calls', myLearning.includes('Lesson progress could not be saved. Please try again.')],
  ['Lesson completion controls always clear their saving state', /async function toggle\([\s\S]*?finally\{setSaving\(null\);\}/.test(myLearning)],
  ['Admin enrolment monitor catches rejected queries and always clears loading state', adminEnrollments.includes('Course enrolments could not be loaded. Please refresh and try again.') && /finally\s*\{\s*setLoading\(false\);\s*\}/s.test(adminEnrollments)],
  ['Admin payment audit loading catches thrown requests and clears busy state', paymentAudit.includes('Could not load financial records.') && /finally\{setBusy\(false\);\}/.test(paymentAudit)],
  ['Private payment proof preview always clears its busy state', paymentAudit.includes('Could not open the private payment proof.') && /async function openProof[\s\S]*?finally\{setProofBusy\(''\);\}/.test(paymentAudit)],
  ['Admin certificate records load safely and always clear loading state', adminCertificates.includes('Certificate records could not be loaded. Please refresh and try again.') && /finally\s*\{\s*setLoading\(false\);\s*\}/s.test(adminCertificates)],
  ['Certificate approval and revocation always release the shared busy lock', /async function review\([\s\S]*?finally\s*\{\s*setBusy\(null\);\s*\}/.test(adminCertificates) && /async function revoke\([\s\S]*?finally\s*\{\s*setBusy\(null\);\s*\}/.test(adminCertificates)],
  ['Quiz submission validates the server result and always releases the busy state', courseQuizPlayer.includes('The quiz service returned an invalid result.') && /async function submit\([\s\S]*?finally\{setBusy\(false\);\}/.test(courseQuizPlayer)],



];


checks.push(['Customer dashboard notification shortcut is a real accessible link', /<Link to="\/notifications" aria-label="Notifications"/.test(app)]);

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
