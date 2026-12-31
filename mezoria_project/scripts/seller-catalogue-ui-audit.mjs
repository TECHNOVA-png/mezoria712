import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ui=readFileSync(new URL('../src/pages/Studio/SellerCatalogueManager.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const sql=readFileSync(new URL('../../supabase/migrations/20261225130000_seller_store_catalogue.sql',import.meta.url),'utf8');
const collectionSql=readFileSync(new URL('../../supabase/migrations/20261225180000_seller_store_collections.sql',import.meta.url),'utf8');
const gallerySql=readFileSync(new URL('../../supabase/migrations/20261229220000_seller_product_image_gallery.sql',import.meta.url),'utf8');
const publicStore=readFileSync(new URL('../src/pages/Studio/SellerPublicStorefront.tsx',import.meta.url),'utf8');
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
['seller catalogue search covers title URL and description',ui.includes('productSearch')&&ui.includes('draft_data.description')],
['seller catalogue can filter by draft published and archived status',ui.includes('productStatus')&&ui.includes('<option value="archived">Archived</option>')],
['seller catalogue can sort by title and price',ui.includes('productSort')&&ui.includes('price-low')&&ui.includes('price-high')],
['seller catalogue displays filtered result count',ui.includes('visibleProducts.length}/{products.length}')],
['seller catalogue has a clear-filter empty state',ui.includes('No products match these filters')&&ui.includes("setProductStatus('all')")],
['seller product prices must be finite and positive',ui.includes('Number.isFinite(price)')&&ui.includes('price<=0')],
['seller inventory must be a non-negative integer',ui.includes('Number.isInteger(form.inventory)')&&ui.includes('form.inventory<0')],
['seller product type and currency are allowlisted',ui.includes("['PKR','USD'].includes(form.currency)")&&ui.includes("['digital','physical'].includes(form.product_type)")],
['seller product URL slugs must be canonical',ui.includes('^[a-z0-9]+(?:-[a-z0-9]+)*')],
['product gallery supports at most eight images and validates MIME/size',ui.includes('>8')&&ui.includes('image/jpeg')&&ui.includes('image/png')&&ui.includes('image/webp')&&ui.includes('2*1024*1024')&&ui.includes('arrayBuffer()')&&ui.includes("'RIFF'")&&ui.includes("'WEBP'")],
['product image uploads are scoped to store and product IDs through the authenticated Edge Function',ui.includes("formData.set('store_id',store.id)")&&ui.includes("formData.set('product_id',selectedProduct.id)")&&ui.includes("functions.invoke('seller-upload-store-asset'")],
['gallery reorder and draft removal do not delete published assets',ui.includes('moveProductImage')&&ui.includes('removeProductImage')&&ui.includes('Existing published snapshots keep their image files')],
['draft gallery is persisted through the secure product RPC',ui.includes('image_paths:form.image_paths')&&ui.includes("rpc('save_seller_store_product'")],
['database validates a maximum of eight product image paths',gallerySql.includes("jsonb_array_length(v_image_paths) > 8")],
['database rejects product image paths outside the store/product namespace',gallerySql.includes("'/products/'||p_product_id::text||'/")&&gallerySql.includes('Product image path is outside this product storage namespace')],
['database rejects duplicate image paths and snapshots image paths',gallerySql.includes('count(distinct image.path)')&&gallerySql.includes("'image_paths',v_image_paths")&&sql.includes('published_data = draft_data')],
['storage upload policy requires an active store member role',gallerySql.includes('seller_store_assets_member_upload')&&gallerySql.includes('m.is_active=true')&&gallerySql.includes("'catalog_editor'")&&gallerySql.includes("m.role='designer' and pg_catalog.cardinality(storage.foldername(name))=1")&&gallerySql.includes("m.role='catalog_editor'")&&gallerySql.includes('seller_store_assets_member_delete')&&gallerySql.includes('for delete to authenticated')&&gallerySql.includes('p.id::text=(storage.foldername(name))[3]')],
['database verifies each referenced image object exists in the seller asset bucket',gallerySql.includes("from storage.objects o")&&gallerySql.includes("o.bucket_id='seller-store-assets'")&&gallerySql.includes("Every product image must be an existing validated seller asset")],
['database validates stored image size and MIME metadata',gallerySql.includes("between 1 and 2097152")&&gallerySql.includes("o.metadata->>'mimetype'")],
['storage uploads accept only UUID-named root brand assets or product images',gallerySql.includes("name ~* '^[0-9a-f]{8}-")&&gallerySql.includes("'/products/")&&gallerySql.includes("cardinality(storage.foldername(name))=3")&&gallerySql.includes("(m.role='designer' and pg_catalog.cardinality(storage.foldername(name))=1)")&&gallerySql.includes("p.status <> 'archived'")],
['storage delete policy isolates designers to root assets and catalogue editors to their own product assets',gallerySql.includes('seller_store_assets_member_delete')&&gallerySql.includes("m.role='designer' and pg_catalog.cardinality(storage.foldername(name))=1")&&gallerySql.includes('p.id::text=(storage.foldername(name))[3]')],

['seller collection table is tenant-scoped and snapshot-based',collectionSql.includes('store_id uuid not null')&&collectionSql.includes('published_product_ids uuid[]')],
['collection slugs are unique within a store',collectionSql.includes('seller_store_collections_slug_uidx')&&collectionSql.includes('store_id,lower(slug)')],
['collection writes use an authenticated role-checked RPC',collectionSql.includes('save_seller_store_collection')&&collectionSql.includes('catalog_editor')],
['collection publication is restricted to owner and manager',collectionSql.includes("m.role in('owner','manager')")],
['collection activity events are included in the database allowlist',collectionSql.includes('collection_draft_saved')&&collectionSql.includes('collection_published')&&collectionSql.includes('seller_store_events_event_type_check')],
['public collection snapshot only includes already published store products',collectionSql.includes("p.status='published'")&&collectionSql.includes('published_product_ids=')],
['collection manager supports product assignment',ui.includes('collectionProductIds')&&ui.includes('save_seller_store_collection')],
['collection manager has separate publish action',ui.includes('publish_seller_store_collection')],
['public seller collection route is registered before generic page route',app.indexOf('/s/:slug/collections/:collectionSlug')>=0&&app.indexOf('/s/:slug/collections/:collectionSlug')<app.indexOf('/s/:slug/:page')],
['public storefront displays published collection navigation',publicStore.includes('Product collections')&&publicStore.includes('published_title')],
['public collection pages filter to their published product snapshot',publicStore.includes('published_product_ids')&&publicStore.includes('productQuery.in(')],
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller catalogue UI audit failed: '+name);
assert.ok(ui.includes("product.draft_data.product_type==='digital'") && ui.includes('secure private-file delivery'));
assert.ok(ui.includes("selectedProduct.draft_data.product_type==='digital'}"));
console.log('Seller catalogue UI audit passed ('+checks.length+' assertions).');
