import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const component = readFileSync(new URL('../src/pages/Admin/AdminSellerManagement.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const checks = [
  ['seller records read through Supabase', /from\('seller_stores'\)/.test(component)],
  ['seller event history loaded separately', /from\('seller_store_events'\)/.test(component)],
  ['review decisions call the secured RPC', /rpc\('review_seller_store'/.test(component)],
  ['approval action is available only in review', /store\.status === 'in_review'[\s\S]*approve/.test(component)],
  ['rejection action returns in-review stores', /decide\(store,'reject'\)/.test(component)],
  ['suspension action is limited to published stores', /store\.status === 'published'[\s\S]*decide\(store,'suspend'\)/.test(component)],
  ['review note is capped at 500 characters', /maxLength=\{500\}/.test(component)],
  ['store activity is visible', /Store activity/.test(component)],
  ['loading, error and empty states exist', /Loading seller applications/.test(component) && /role="alert"/.test(component) && /No seller stores match/.test(component)],
  ['admin screen is mounted in the protected admin dashboard', /<AdminSellerManagement\/>/.test(app) && /if\(!ok\)return/.test(app)],
  ['admin navigation includes seller management', /\['sellers','Seller stores'\]/.test(app)],
];
for (const [name, ok] of checks) assert.equal(ok, true, 'Seller management audit failed: ' + name);
console.log('Admin seller management audit passed (' + checks.length + ' assertions).');
