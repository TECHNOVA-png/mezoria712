import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ui=readFileSync(new URL('../src/pages/Studio/SellerCatalogueManager.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const sql=readFileSync(new URL('../../supabase/migrations/20261225130000_seller_store_catalogue.sql',import.meta.url),'utf8');
const checks=[
['seller catalogue route exists',/path="\/seller-dashboard\/:storeId\/products"/.test(app)],
['catalogue data is loaded from seller-specific table',/from\('seller_store_products'\)/.test(ui)],
['draft saves use secured RPC',/rpc\('save_seller_store_product'/.test(ui)],
['publishing uses secured RPC',/rpc\('publish_seller_store_product'/.test(ui)],
['only owner manager and catalogue editor can edit UI',/\['owner','manager','catalog_editor'\]\.includes\(membership\.role\)/.test(ui)],
['only owner and manager can publish UI',/\['owner','manager'\]\.includes\(role\)/.test(ui)],
['form bounds title and description',/maxLength=\{120\}/.test(ui)&&/maxLength=\{5000\}/.test(ui)],
['product draft and published snapshots are separate',/draft_data jsonb not null[\s\S]*published_data jsonb/.test(sql)],
['public product data is gated by store publication',/published_data is not null[\s\S]*s\.status = 'published'/.test(sql)],
['catalogue remains separate from first-party product table',/seller_store_products/.test(sql)&&!/alter table public\.products/.test(sql)],
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller catalogue UI audit failed: '+name);
console.log('Seller catalogue UI audit passed ('+checks.length+' assertions).');
