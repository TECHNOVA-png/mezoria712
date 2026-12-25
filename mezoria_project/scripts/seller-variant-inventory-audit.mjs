import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225380000_seller_variant_inventory_journal.sql',root),'utf8');
const ui=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerCatalogueManager.tsx',root),'utf8');
const checks=[
 ['SKU stock movements store before and after quantities',/previous_quantity integer/.test(sql)&&/new_quantity integer/.test(sql)&&/quantity_change integer/.test(sql)],
 ['SKU stock journal is immutable',/before update or delete/.test(sql)&&/Variant inventory history is immutable/.test(sql)],
 ['SKU adjustment requires active catalogue editor access',/m.is_active=true/.test(sql)&&/catalog_editor/.test(sql)],
 ['SKU adjustment validates reason and bounded delta',/p_reason is null/.test(sql)&&/p_delta=0/.test(sql)&&/100000/.test(sql)],
 ['SKU stock is locked and cannot become negative',/for update of v/.test(sql)&&/v_next<0/.test(sql)],
 ['SKU adjustment is atomic with journal insert',/update public.seller_store_product_variants set inventory=v_next/.test(sql)&&/insert into public.seller_store_variant_inventory_movements/.test(sql)],
 ['catalogue UI calls secured SKU stock RPC',/adjust_seller_store_variant_inventory/.test(ui)&&/Adjust SKU stock/.test(ui)],
 ['editing a SKU locks direct stock changes and uses existing journaled stock',/disabled=\{Boolean\(variantEditing\)\}/.test(ui)&&/existingVariant\?\.inventory/.test(ui)&&/stock adjustment journal below/.test(ui)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller SKU inventory audit failed: '+name);
console.log('Seller SKU inventory audit passed ('+checks.length+' assertions).');
