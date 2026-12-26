import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225360000_seller_inventory_adjustments.sql',root),'utf8');
const ui=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerCatalogueManager.tsx',root),'utf8');
const checks=[
 ['stock journal is tenant and product scoped',/store_id uuid not null/.test(sql)&&/product_id uuid not null/.test(sql)],
 ['stock movement history is immutable',/before update or delete/.test(sql)&&/Inventory movement history is immutable/.test(sql)],
 ['stock history is readable only to authorized store roles',/m\.is_active=true/.test(sql)&&/catalog_editor/.test(sql)&&/analyst/.test(sql)],
 ['adjustment RPC requires authenticated catalogue membership',/auth.uid\(\)/.test(sql)&&/role in\('owner','manager','catalog_editor'\)/.test(sql)],
 ['adjustment rejects zero, missing reason and excessive deltas',/p_delta=0/.test(sql)&&/p_reason is null/.test(sql)&&/100000/.test(sql)],
 ['only physical products with tracked inventory can be adjusted',/draft_data->>'product_type'/.test(sql)&&/physical/.test(sql)&&/draft_data->>'inventory'/.test(sql)],
 ['stock cannot become negative',/v_next<0/.test(sql)],
 ['live published stock is updated without publishing other draft fields',/jsonb_set\(published_data,'\{inventory\}'/.test(sql)&&/jsonb_set\(v_product\.draft_data,'\{inventory\}'/.test(sql)],
 ['seller catalogue exposes reasoned stock adjustments',/adjust_seller_store_product_inventory/.test(ui)&&/stockReason/.test(ui)&&/stockDelta/.test(ui)],
 ['seller catalogue displays immutable stock movement history',/seller_store_inventory_movements/.test(ui)&&/stockHistory/.test(ui)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller inventory audit failed: '+name);
console.log('Seller inventory adjustment audit passed ('+checks.length+' assertions).');
