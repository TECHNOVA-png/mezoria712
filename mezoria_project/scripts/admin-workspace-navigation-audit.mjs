import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const start = app.indexOf('function Admin()');
const end = app.indexOf('function ProductGalleryManager', start);
assert.ok(start >= 0 && end > start, 'Admin workspace component must exist.');
const admin = app.slice(start, end);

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
console.log('Admin workspace navigation audit passed (' + (pages.length * 3 + 7) + ' assertions).');
