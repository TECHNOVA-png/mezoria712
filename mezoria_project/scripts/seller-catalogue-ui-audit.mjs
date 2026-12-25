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
const extraChecks=[
['seller catalogue search covers title URL and description',ui.includes('productSearch')&&ui.includes('draft_data.description')],
['seller catalogue can filter by draft published and archived status',ui.includes('productStatus')&&ui.includes('<option value="archived">Archived</option>')],
['seller catalogue can sort by title and price',ui.includes('productSort')&&ui.includes('price-low')&&ui.includes('price-high')],
['seller catalogue displays filtered result count',ui.includes('visibleProducts.length}/{products.length}')],
['seller catalogue has a clear-filter empty state',ui.includes('No products match these filters')&&ui.includes("setProductStatus('all')")],
['seller product prices must be finite and positive',ui.includes('Number.isFinite(price)')&&ui.includes('price<=0')],
['seller inventory must be a non-negative integer',ui.includes('Number.isInteger(form.inventory)')&&ui.includes('form.inventory<0')],
['seller product type and currency are allowlisted',ui.includes("['PKR','USD'].includes(form.currency)")&&ui.includes("['digital','physical'].includes(form.product_type)")],
['seller product URL slugs must be canonical',ui.includes('^[a-z0-9]+(?:-[a-z0-9]+)*
];
for(const [name,ok] of extraChecks)assert.equal(ok,true,'Seller catalogue UI audit failed: '+name);
console.log('Seller catalogue UI audit passed ('+(checks.length+extraChecks.length)+' assertions).');
)]
];
for(const [name,ok] of extraChecks)assert.equal(ok,true,'Seller catalogue UI audit failed: '+name);
console.log('Seller catalogue UI audit passed ('+(checks.length+extraChecks.length)+' assertions).');
