import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const page=readFileSync(new URL('../src/pages/Studio/SellerDashboard.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const checks=[
['seller page loads memberships from authenticated Supabase client',/from\('seller_store_memberships'\)/.test(page)],
['seller store reads are limited to active membership store IDs',/\.in\('id',ids\)/.test(page)],
['store creation uses atomic RPC',/rpc\('create_seller_store'/.test(page)],
['submission uses review RPC',/rpc\('submit_seller_store_for_review'/.test(page)],
['profile update uses owner RPC',/rpc\('update_seller_store_profile'/.test(page)],
['seller store status is displayed',/statusLabel\[store\.status\]/.test(page)],
['submission action appears only for draft owners',/store\.status==='draft'&&roles\[store\.id\]==='owner'/.test(page)],
['edit action excludes suspended and archived stores',/store\.status!=='suspended'&&store\.status!=='archived'/.test(page)],
['store name input is bounded',/maxLength=\{80\}/.test(page)],
['slug is canonicalized and validated',/slugify\(editSlug\)/.test(page)&&/pattern="\[a-z0-9\]/.test(page)],
['loading and empty states are present',/Loading your stores/.test(page)&&/You do not have a seller store yet/.test(page)],
['status feedback is announced accessibly',/aria-live="polite"/.test(page)],
['seller dashboard route is registered',/path="\/seller-dashboard" element=\{<SellerDashboard\/>\}/.test(app)],
['seller dashboard page imported',/import \{ SellerDashboard \}/.test(app)]
];
for(const [name,ok] of checks) assert.equal(ok,true,'Seller dashboard audit failed: '+name);
console.log('Seller dashboard audit passed ('+checks.length+' assertions).');
