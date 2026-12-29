import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225370000_seller_product_variants.sql',root),'utf8');
const ui=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerCatalogueManager.tsx',root),'utf8');
const checks=[
 ['variants are scoped to a seller store and product',/store_id uuid not null/.test(sql)&&/product_id uuid not null/.test(sql)],
 ['SKU is unique per store while non-archived',/unique index.*seller_store_product_variants_sku_uidx/.test(sql)&&/lower\(sku\)/.test(sql)&&/status<>'archived'/.test(sql)],
 ['variant options and inventory are bounded',/octet_length\(option_values::text\)<=2048/.test(sql)&&/inventory between 0 and 100000000/.test(sql)],
 ['public reads expose published variants only for published product and store',/status='published'/.test(sql)&&/p.status='published'/.test(sql)&&/s.status='published'/.test(sql)],
 ['variant writes require active catalogue membership',/m.is_active=true/.test(sql)&&/catalog_editor/.test(sql)],
 ['variants are restricted to physical products',/draft_data->>'product_type'/.test(sql)&&/v_type<>'physical'/.test(sql)],
 ['SKU, options, price and stock validation is server-side',/p_sku!~/.test(sql)&&/p_options is null/.test(sql)&&/p_inventory is null/.test(sql)],
 ['only owner or manager can publish variants',/role in\('owner','manager'\)/.test(sql)&&/publish_seller_store_product_variant/.test(sql)],
 ['catalogue UI supports SKU, size, colour, price and stock',/variantSku/.test(ui)&&/variantSize/.test(ui)&&/variantColour/.test(ui)&&/variantPrice/.test(ui)&&/variantInventory/.test(ui)],
 ['catalogue UI supports draft save and explicit publish',/save_seller_store_product_variant/.test(ui)&&/publish_seller_store_product_variant/.test(ui)],
 ['seller can generate and manually edit a SKU for every product',/makeSellerSku/.test(ui)&&/Product SKU/.test(ui)&&/sku:current\.sku\|\|makeSellerSku/.test(ui)&&/p_product:\{\.\.\.form,title,slug,sku/.test(ui)],
 ['seller can generate and manually edit a unique SKU for each product variant',/Variant SKU/.test(ui)&&/setVariantSku\(makeSellerSku/.test(ui)&&/save_seller_store_product_variant/.test(ui)],
 ['product and variant SKUs are cross-unique per store with a transaction-scoped concurrency lock',/enforce_seller_store_sku_uniqueness/.test(sql)&&/seller_store_products_sku_cross_unique/.test(sql)&&/seller_store_product_variants_sku_cross_unique/.test(sql)&&/pg_advisory_xact_lock/.test(sql)&&/Variant SKU already exists on a product/.test(sql)&&/product SKU already exists on a variant/.test(sql)&&/Product SKU already exists on another product/.test(sql)&&/Published product SKU already exists on another product/.test(sql)],
 ['product SKU is validated server-side and unique per store in draft and published snapshots',/v_sku text := upper\(btrim\(coalesce\(p_product ->> 'sku',''\)\)\)/.test(read('supabase/migrations/20261225130000_seller_store_catalogue.sql'))&&/v_sku !~/.test(read('supabase/migrations/20261225130000_seller_store_catalogue.sql'))&&/seller_store_products_draft_sku_uidx/.test(read('supabase/migrations/20261225130000_seller_store_catalogue.sql'))&&/seller_store_products_published_sku_uidx/.test(read('supabase/migrations/20261225130000_seller_store_catalogue.sql'))]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller product variant audit failed: '+name);
console.log('Seller product variant audit passed ('+checks.length+' assertions).');
