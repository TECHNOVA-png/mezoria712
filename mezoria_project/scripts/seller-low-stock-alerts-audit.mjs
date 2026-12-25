import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225390000_seller_low_stock_alerts.sql',root),'utf8');
const ui=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerCatalogueManager.tsx',root),'utf8');
const checks=[
 ['thresholds are bounded and store/product scoped',/store_id uuid not null/.test(sql)&&/product_id uuid not null/.test(sql)&&/low_stock_threshold between 0 and 100000000/.test(sql)],
 ['variant-specific alert settings are supported',/variant_id uuid references/.test(sql)&&/unique nulls not distinct\(store_id,product_id,variant_id\)/.test(sql)],
 ['alert setting writes require active catalogue membership',/m.is_active=true/.test(sql)&&/catalog_editor/.test(sql)],
 ['only active physical products can have alerts',/v_product_type<>'physical'/.test(sql)],
 ['variant alerts validate store and product ownership',/v.id=p_variant_id/.test(sql)&&/v.product_id=p_product_id/.test(sql)],
 ['seller alert query is store-role scoped',/get_my_seller_low_stock_alerts/.test(sql)&&/analyst/.test(sql)],
 ['alerts cover variant and base product stock',/seller_store_product_variants/.test(sql)&&/seller_store_products/.test(sql)],
 ['seller UI saves threshold settings through RPC',/save_seller_stock_alert_setting/.test(ui)&&/stockThreshold/.test(ui)],
 ['seller UI displays active low-stock alerts',/get_my_seller_low_stock_alerts/.test(ui)&&/lowStockAlerts/.test(ui)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller low-stock audit failed: '+name);
console.log('Seller low-stock alert audit passed ('+checks.length+' assertions).');
