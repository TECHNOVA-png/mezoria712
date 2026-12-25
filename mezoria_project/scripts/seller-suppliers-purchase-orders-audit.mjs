import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225400000_seller_suppliers_purchase_orders.sql',root),'utf8');
const checks=[
 ['supplier records are store scoped with bounded contact fields',/store_id uuid not null/.test(sql)&&/char_length\(btrim\(name\)\) between 2 and 120/.test(sql)],
 ['purchase orders support controlled lifecycle states',/draft','ordered','partially_received','received','cancelled/.test(sql)],
 ['purchase order lines validate ordered and received quantities',/quantity_received<=quantity_ordered/.test(sql)&&/quantity_ordered integer not null/.test(sql)],
 ['supplier and order writes require active catalogue membership',/m.is_active=true/.test(sql)&&/catalog_editor/.test(sql)],
 ['purchase order creation validates physical product and SKU ownership',/product_type'='physical'/.test(sql)&&/v.product_id=v_product/.test(sql)],
 ['only owner or manager can mark orders ordered or cancelled',/role in\('owner','manager'\)/.test(sql)&&/Only ordered or cancelled transitions/.test(sql)],
 ['receiving is restricted to open orders and outstanding quantities',/status not in\('ordered','partially_received'\)/.test(sql)&&/p_quantity>v_item.quantity_ordered-v_item.quantity_received/.test(sql)],
 ['receiving atomically updates SKU or base stock and writes journal',/update public.seller_store_product_variants set inventory=v_next/.test(sql)&&/seller_store_variant_inventory_movements/.test(sql)&&/seller_store_inventory_movements/.test(sql)],
 ['receiving refuses archived product and variant records',/product_id=v_item.product_id and status<>'archived' for update/.test(sql)&&/where id=v_item.product_id and store_id=p_store_id and status<>'archived' for update/.test(sql)],
 ['order status is derived from outstanding quantities',/partially_received/.test(sql)&&/then 'received'/.test(sql)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Supplier purchase order audit failed: '+name);
console.log('Seller suppliers and purchase orders audit passed ('+checks.length+' assertions).');
