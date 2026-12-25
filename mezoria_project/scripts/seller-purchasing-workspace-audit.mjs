import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225400000_seller_suppliers_purchase_orders.sql',root),'utf8');
const page=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerPurchasingManager.tsx',root),'utf8');
const app=readFileSync(new URL('mezoria_project/src/App.tsx',root),'utf8');
const dashboard=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerDashboard.tsx',root),'utf8');
const checks=[
 ['supplier and PO data are store-scoped',/store_id uuid not null/.test(sql)&&/unique\(store_id,order_number\)/.test(sql)],
 ['supplier and purchase order writes use secure RPCs',/save_seller_store_supplier/.test(sql)&&/create_seller_store_purchase_order/.test(sql)],
 ['purchase order creation limits lines and validates physical products',/jsonb_array_length\(p_items\) not between 1 and 100/.test(sql)&&/product_type'='physical'/.test(sql)],
 ['purchase order status transitions are restricted',/Only ordered or cancelled transitions/.test(sql)],
 ['receiving is capped by outstanding quantities',/p_quantity>v_item.quantity_ordered-v_item.quantity_received/.test(sql)],
 ['receiving writes immutable stock movement records',/seller_store_variant_inventory_movements/.test(sql)&&/seller_store_inventory_movements/.test(sql)],
 ['UI supports supplier creation and multi-line purchase orders',/Save supplier/.test(page)&&/Add another product/.test(page)],
 ['UI supports partial receiving and status updates',/Receive stock/.test(page)&&/Mark ordered/.test(page)],
 ['purchasing route and dashboard entry exist',/seller-dashboard\/:storeId\/purchasing/.test(app)&&/Suppliers & purchasing/.test(dashboard)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller purchasing audit failed: '+name);
console.log('Seller purchasing UI audit passed ('+checks.length+' assertions).');
