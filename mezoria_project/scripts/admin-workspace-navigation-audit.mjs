import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const start = app.indexOf('function Admin()');
const end = app.indexOf('function ProductGalleryManager', start);
assert.ok(start >= 0 && end > start, 'Admin workspace component must exist.');
const admin = app.slice(start, end);
const adminActivity = readFileSync(new URL('../src/lib/adminActivity.ts', import.meta.url), 'utf8');
const workspaceStyles = readFileSync(new URL('../src/styles/workspaces.css', import.meta.url), 'utf8');
const privacySources = Object.fromEntries([
  'AcademyAttendanceReports','AcademyGradeHistory','AdminActivityFeed','AdminCertificates','AdminContentSettings',
  'AdminDashboard','AdminEnrollments','AdminOverview','AdminPrivacyRequests','AdminSellerDisputeCases',
  'AdminSellerDomainReview','AdminSellerManagement','AdminSellerPaymentReview','AdminSellerPayoutReconciliation',
  'AdminSellerPayoutReview','AdminSellerRefundReconciliation','AdminSupportSlaReport','AdminUsersManager',
  'AffiliateAdmin','AffiliateRecoveryBalance','BlogManager','CodReconciliation','ContactInbox',
  'CourseAnnouncementsManager','CourseAssignmentsManager','CourseCatalogManager','CourseClassSessionsManager',
  'CourseInstructorManager','CourseLessonsManager','CourseModulesManager','CourseQuestionsManager',
  'CourseQuizManager','CourseReviewsManager','InventoryManager','LearningServicesManager','MembershipManager',
  'PaymentAuditLog','RefundRequestsAdmin','RevenueReports','SupportTicketsAdmin','TalentApplicationsManager',
].map(name => [name, readFileSync(new URL('../src/pages/Admin/' + name + '.tsx', import.meta.url), 'utf8')]));


const navStart = admin.indexOf('const nav=[');
const navEnd = admin.indexOf('];', navStart);
assert.ok(navStart >= 0 && navEnd > navStart, 'Admin navigation must be declared.');
const navIds = [...admin.slice(navStart, navEnd).matchAll(/\['([a-z-]+)'/g)].map((match) => match[1]);
assert.equal(new Set(navIds).size, navIds.length, 'Admin navigation IDs must be unique.');
 
const pages = [
  ['activity', 'AdminActivityFeed'],
  ['support-sla', 'AdminSupportSlaReport'],
  ['refund-reconciliation', 'AdminSellerRefundReconciliation'],
  ['disputes', 'AdminSellerDisputeCases'],
  ['theme-marketplace', 'AdminThemeReview'],
];
for (const [key, component] of pages) {
  assert.ok(admin.includes("['" + key + "'"), 'Navigation entry missing for ' + key);
  assert.ok(admin.includes("activeTab==='" + key + "'"), 'Dedicated page condition missing for ' + key);
  assert.ok(admin.includes('<' + component), 'Dedicated component missing for ' + key);
}
assert.ok(/activeTab==='overview'[^]*?<AdminOverview\/>/.test(admin), 'Overview must remain its own page.');
assert.ok(/activeTab==='content'[^]*?<BlogManager\/>/.test(admin), 'Blog manager must remain its own page.');
assert.ok(/activeTab==='support'[^]*?<SupportTicketsAdmin\/>/.test(admin), 'Support queue must remain its own page.');
assert.ok(/activeTab==='refunds'[^]*?<RefundRequestsAdmin\/>/.test(admin), 'Refund requests must remain its own page.');
assert.ok(/activeTab==='activity'[^]*?<AdminActivityFeed\/>/.test(admin), 'Activity feed must not be bundled into overview.');
assert.ok(/activeTab==='settings'[^]*?<AdminContentSettings\/>/.test(admin), 'Website content settings must have one dedicated page.');

const workspaceSections = [...admin.matchAll(/\{activeTab==='([a-z-]+)'&&<section id="admin-/g)].map((match) => match[1]);
assert.equal(workspaceSections.length, 25, 'Each admin workspace must have a dedicated conditional page section.');
assert.equal(new Set(workspaceSections).size, workspaceSections.length, 'Admin workspace section keys must be unique.');
assert.ok(!admin.includes("display:activeTab==='"), 'Inactive admin pages must not stay mounted behind display:none.');

const privacyChecks = [
  ['Admin workspace does not render raw backend errors', !admin.includes('setError(error.message)') && !admin.includes('cause instanceof Error?cause.message')],
  ['Admin activity audit failures do not log raw backend error details', adminActivity.includes("console.warn('Admin action completed, but its audit entry could not be saved.')") && !adminActivity.includes("could not be saved.', error)")],
  ['Admin payment audit log does not retain raw transaction references', admin.includes('transaction_reference_verified:decision===\'approve\'') && !admin.includes('transaction_reference:decision===\'approve\'?transaction_reference:null')],
  ['Admin order details do not expose raw customer account identifiers', admin.includes("o.user_id?'Registered account':'Guest / legacy'") && !admin.includes("o.user_id||'Guest / legacy'")],
  ['Admin fulfilment network failures are caught and shown as safe messages', admin.includes("catch{setError('Fulfilment update failed. Please refresh and try again.')")],
  ['Admin initial order queue and signed-proof loading catch thrown network failures', admin.includes("catch{if(active)setError('Could not load the order queue. Please refresh and try again.')}") && admin.includes("const signedEntries=await Promise.all(list.map(async order=>")],
  ['Admin signed-proof failures do not log raw storage error details', !admin.includes('signedError.message') && !admin.includes("console.warn('Could not create temporary payment proof link.',cause)")],
  ['Customer and admin application shell does not expose raw Supabase error messages', !app.includes('setErr(error.message)') && !app.includes('setMessage(result.error.message)') && !app.includes('setError(error.message)')],
  ['Seller review, payment, payout, refund, dispute, affiliate, COD and contact screens use sanitized errors', Object.values(privacySources).every(source => !/cause\\.message|error\\.message|error\\?\\.message/.test(source))],
  ['Inventory and financial audit screens do not surface database error text', !privacySources.InventoryManager.includes('cause.message') && !privacySources.PaymentAuditLog.includes('error.message') && !privacySources.RefundRequestsAdmin.includes('error.message')],
];
for (const [name, ok] of privacyChecks) assert.equal(ok, true, 'Admin workspace privacy audit failed: ' + name);

const workspaceChecks = [
  ['Admin dashboard exposes only the selected workspace and avoids hidden mounted modules', [...admin.matchAll(/\\{activeTab==='([a-z-]+)'&&<section id="admin-/g)].length === 25 && !admin.includes("display:activeTab==='")],
  ['Customer dashboard navigation has a named landmark and compact mobile scrolling', app.includes('aria-label="Customer account navigation"') && workspaceStyles.includes('overflow-x: auto;') && workspaceStyles.includes('.customer-dashboard-sidebar > a')],
  ['Admin dashboard navigation has a named landmark and visible keyboard focus', app.includes('aria-label="Admin workspace navigation"') && workspaceStyles.includes('.admin-sidebar a:focus-visible')],
  ['Customer quick actions use responsive layout rules', workspaceStyles.includes('.customer-quick-actions') && workspaceStyles.includes('grid-template-columns: repeat(2, minmax(0, 1fr))') && workspaceStyles.includes('grid-template-columns: minmax(0, 1fr)')],
  ['Dashboard sidebars do not display placeholder AI Studio promotion panels', !admin.includes('MÉZORIA AI Studio') && !app.slice(app.indexOf('function Dashboard('), app.indexOf('function Admin(')).includes('MÉZORIA AI Studio')],
];
for (const [name, ok] of workspaceChecks) assert.equal(ok, true, 'Workspace UX audit failed: ' + name);

console.log('Admin workspace navigation and privacy audit passed (' + (pages.length * 3 + 7 + privacyChecks.length) + ' assertions).');
