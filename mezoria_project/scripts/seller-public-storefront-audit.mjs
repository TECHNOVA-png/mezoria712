import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ui=readFileSync(new URL('../src/pages/Studio/SellerPublicStorefront.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const checks=[
['public storefront route exists',/path="\/store\/:slug"/.test(app)],
['only published stores are fetched',/eq\('status','published'\)/.test(ui)],
['published storefront snapshot is required',/published_config/.test(ui)],
['products are queried from seller catalogue only',/from\('seller_store_products'\)/.test(ui)],
['public products are restricted to published snapshots',/eq\('status','published'\)/.test(ui)&&/published_data/.test(ui)],
['empty and unavailable states are rendered',/Store unavailable/.test(ui)&&/Products will be added/.test(ui)],
['MÉZORIA attribution is present',/Powered by MÉZORIA/.test(ui)],
];
for(const [name,ok] of checks)assert.equal(ok,true,'Public storefront audit failed: '+name);
console.log('Public seller storefront audit passed ('+checks.length+' assertions).');
