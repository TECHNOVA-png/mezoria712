import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ui=readFileSync(new URL('../src/pages/Studio/SellerPublicStorefront.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const publicViewsSql=readFileSync(new URL('../../supabase/migrations/20261231102028_add_safe_public_seller_store_views.sql',import.meta.url),'utf8');
const viewSecuritySql=readFileSync(new URL('../../supabase/migrations/20261231102542_make_public_views_security_invoker.sql',import.meta.url),'utf8');
const checks=[
['section image URLs are typed and rendered with alt text',/imageUrl\?:string/.test(ui)&&/alt=\{section\.title\|\|'Storefront section image'\}/.test(ui)],
['public section images are HTTPS-only and credential-free',/url\.protocol==='https:'/.test(ui)&&/!url\.username&&!url\.password/.test(ui)],
['public images are lazy-loaded without referrer leakage',/loading="lazy"/.test(ui)&&/referrerPolicy="no-referrer"/.test(ui)],

['public storefront route exists',/path="\/store\/:slug"/.test(app)],
['only published stores are fetched',/eq\('status','published'\)/.test(ui)],
['published storefront snapshot is required',/published_config/.test(ui)],
['products are queried from safe published seller views only',/from\('public_seller_store_products'\)/.test(ui)&&!/from\('seller_store_products'\)/.test(ui)&&/from\('public_seller_stores'\)/.test(ui)&&/from\('public_seller_storefront_configs'\)/.test(ui)&&/from\('public_seller_store_collections'\)/.test(ui)&&/from\('public_seller_storefront_pages'\)/.test(ui)],
['public seller view excludes draft JSON and masks disabled payment methods',/public_seller_store_products/.test(publicViewsSql)&&!/draft_data/.test(publicViewsSql)&&/case when p\.wallet_enabled then p\.wallet_account_reference else null end/i.test(publicViewsSql)&&/case when p\.bank_enabled then p\.bank_account_reference else null end/i.test(publicViewsSql)],
['public seller views exclude non-published stores',/s\.status = 'published'/i.test(publicViewsSql)],
['all public projection views use invoker security',/security_invoker = true/i.test(viewSecuritySql)&&/alter view public\.public_products set \(security_invoker = true\)/i.test(viewSecuritySql)],
['published product image paths are rendered only from store/product-scoped storage paths',ui.includes("store.id+'/products/'+product.id+'/" )&&ui.includes("getPublicUrl(path)")&&ui.includes('published_data.image_paths')],
['public products are restricted to published snapshots',/eq\('status','published'\)/.test(ui)&&/published_data/.test(ui)],
['empty and unavailable states are rendered',/Store unavailable/.test(ui)&&/Products will be added/.test(ui)],
['MÉZORIA attribution is present',/Powered by MÉZORIA/.test(ui)],
['store-specific page title is applied',/document\.title=title/.test(ui)&&/store\.name\+' \| MÉZORIA'/.test(ui)],
['store-specific description and social metadata are applied',/meta\[name="description"\]/.test(ui)&&/og:description/.test(ui)],
['canonical URL is set for each public store',/link\[rel="canonical"\]/.test(ui)&&/window\.location\.pathname/.test(ui)],
];
for(const [name,ok] of checks)assert.equal(ok,true,'Public storefront audit failed: '+name);
console.log('Public seller storefront audit passed ('+checks.length+' assertions).');
