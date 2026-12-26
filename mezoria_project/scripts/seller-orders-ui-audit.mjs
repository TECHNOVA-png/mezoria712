import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ui=readFileSync(new URL('../src/pages/Studio/SellerOrdersManager.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const dashboard=readFileSync(new URL('../src/pages/Studio/SellerDashboard.tsx',import.meta.url),'utf8');
const checks=[
['seller orders route is registered',/path="\/seller-dashboard\/:storeId\/orders"/.test(app)],
['page loads only the requested store membership',/eq\('store_id',storeId\)/.test(ui)],
['page uses the isolated seller order table',/from\('seller_store_orders'\)/.test(ui)],
['page loads seller order item snapshots',/from\('seller_store_order_items'\)/.test(ui)],
['page shows payment proof metadata without exposing object paths',/transaction_reference/.test(ui)&&!/object_path/.test(ui)],
['page is view-only and exposes no payment approval action',!/review_seller_store_payment_proof/.test(ui)&&!/Approve payment/.test(ui)],
['seller dashboard links to orders',/View seller orders/.test(dashboard)],
['only authorized store roles can open order view',/owner','manager','support_readonly','analyst/.test(ui)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller orders UI audit failed: '+name);
console.log('Seller orders UI audit passed ('+checks.length+' assertions).');
