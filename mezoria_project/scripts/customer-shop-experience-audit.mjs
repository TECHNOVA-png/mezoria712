import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const shop = read('src/pages/Shop/Shop.tsx');
const shell = read('src/components/layout/SiteShell.tsx');
const detail = read('src/pages/Product/ProductDetails.tsx');
const service = read('src/services/productService.ts');
const inventoryManager = read('src/pages/Admin/InventoryManager.tsx');
const app = read('src/App.tsx');
const favoritesMigration = read('../supabase/migrations/20261226100000_customer_product_favorites.sql');
const cartMigration = read('../supabase/migrations/20261226120000_customer_cart_sync.sql');
const cartRevisionMigration = read('../supabase/migrations/20261230101856_customer_cart_revision_cas_reconcile.sql');
const cartLimitsMigration = read('../supabase/migrations/20261228120000_customer_cart_server_limits.sql');
const activityMigration = read('../supabase/migrations/20261226110000_admin_activity_log.sql');
const inventory = read('src/pages/Admin/InventoryManager.tsx');
const adminFeed = read('src/pages/Admin/AdminActivityFeed.tsx');
const activityHelper = read('src/lib/adminActivity.ts');
const paymentReview = read('src/pages/Admin/AdminSellerPaymentReview.tsx');
const refundAdmin = read('src/pages/Admin/RefundRequestsAdmin.tsx');
const customerOrders = read('src/pages/Dashboard/CustomerOrders.tsx');
const hoodiePromotion = read('../supabase/migrations/20261227110000_hoodie_delivery_promotion.sql');
const productVideoMigration = read('../supabase/migrations/20261230100754_product_video_media.sql');

const checks = [
  ['published products only', /getPublishedProducts/.test(shop) && /status.*published/.test(service)],
  ['shop catalogue loads bestseller, new and product label merchandising fields', /is_bestseller,is_new,label/.test(service)],
  ['shop hero uses the live featured hoodie image instead of a placeholder campaign asset', /const heroHoodie = useMemo/.test(shop) && /shop-hero-visual/.test(shop) && /ProductMedia src=\{heroHoodie\.image_url\}/.test(shop)],
  ['shop catalogue uses accessible eight-product pagination and resets to page one when filters change', /const pageSize = 8/.test(shop) && /visibleProducts\.map/.test(shop) && /aria-label="Shop pages"/.test(shop) && /setSearch\(e\.target\.value\); setPage\(1\)/.test(shop) && /setCategory\(e\.target\.value\); setPage\(1\)/.test(shop) && /setAvailability\(e\.target\.value\); setPage\(1\)/.test(shop)],
  ['primary navigation is limited to the six requested destinations with other pages in Opportunities', shell.includes("{ label: 'Home', to: '/' }") && shell.includes("{ label: 'Shop', to: '/shop' }") && shell.includes("{ label: 'Academy', to: '/academy' }") && shell.includes("{ label: 'Affiliate', to: '/affiliate' }") && shell.includes("{ label: 'Sell', to: '/seller-studio' }") && shell.includes("{ label: 'Blog', to: '/blog' }") && shell.includes('Browse seller stores') && shell.includes('Our services') && shell.includes('Admissions') && shell.includes('Contact MÉZORIA') && !shell.includes("label: 'Catalog'") && !shell.includes("label: 'Journal'")],
  ['shop campaign remains responsive and mobile filters wrap instead of forcing horizontal scrolling', /Editorial shop campaign/.test(read('src/index.css')) && /\.shop-filter-group\{flex-wrap:wrap;overflow:visible/.test(read('src/index.css'))],
  ['shop and product pages do not expose raw backend error messages', !shop.includes('result.error ||') && !detail.includes('variantError.message') && !detail.includes('summaryError.message') && !detail.includes('refreshError.message') && detail.includes('Hoodie stock could not be verified. Please refresh before ordering.')],
  ['search by title and description', /matchesSearch/.test(shop) && /short_description/.test(shop)],
  ['physical and digital filters', /physical.*Hoodies/.test(shop) && /digital.*Digital/.test(shop)],
  ['category filter', /category_id === category/.test(shop)],
  ['in-stock and sold-out filters', /Filter by availability/.test(shop) && /availability === 'in-stock'/.test(shop) && /availability === 'all'/.test(shop)],
  ['shop search, filters and sort are shareable URL state', /useSearchParams\(\)/.test(shop) && /setParams\(next, \{ replace: true \}\)/.test(shop) && /params\.get\('q'\)/.test(shop)],
  ['shop restores filter values when URL navigation changes', /Restore control values/.test(shop) && /\[params\]/.test(shop)],
  ['featured, newest and price sorting', /price-low/.test(shop) && /price-high/.test(shop) && /newest/.test(shop)],
  ['mixed-currency price sorting converts USD into PKR using the configured store rate', /exchangeRate/.test(shop) && /usd_to_pkr_rate/.test(shop) && /value \* exchangeRate/.test(shop) && /comparablePrice\(a\) - comparablePrice\(b\)/.test(shop) && /comparablePrice\(b\) - comparablePrice\(a\)/.test(shop)],
  ['empty search recovery and full filter/sort reset', /Clear filters/.test(shop) && /setSort\('featured'\)/.test(shop) && /sort !== 'featured'/.test(shop)],
  ['live product and variant refresh', /shop-products-live/.test(shop) && /shop-variants-live/.test(shop)],
  ['stock-aware product cards', /outOfStock/.test(shop) && /SOLD OUT/.test(shop)],
  ['physical and digital image placeholders are labelled correctly', read('src/components/products/ProductMedia.tsx').includes("productType === 'physical' ? 'HOODIE EDITION' : 'DIGITAL EDITION'") && /ProductMedia/.test(shop) && /ProductMedia/.test(detail)],
  ['broken product image URLs fall back to branded placeholders', /function ProductMedia/.test(read('src/components/products/ProductMedia.tsx')) && read('src/components/products/ProductMedia.tsx').includes('onError={() => setFailed(true)}') && /ProductMedia/.test(shop) && /ProductMedia/.test(detail)],
  ['product image gallery', /product_images/.test(detail) && /product-gallery-thumbs/.test(detail)],
  ['product videos are admin-uploaded to a public marketing bucket with a strict size and MIME allowlist', app.includes("from('product-videos').upload(uploadedVideoPath,videoFile") && app.includes("videoFile.size>25*1024*1024") && app.includes("video_object_path:videoObjectPath") && productVideoMigration.includes("private.is_admin()") && productVideoMigration.includes("26214400") && productVideoMigration.includes("video/mp4")],
  ['product detail renders a native accessible video player without autoplay', detail.includes('productVideoUrl') && detail.includes('<video src={productVideoUrl} controls playsInline preload="metadata"') && service.includes('video_object_path') && shop.includes('shop-product-video-badge') && shop.includes('PRODUCT FILM')],
  ['product video storage is public-read but admin-write only', productVideoMigration.includes('to anon, authenticated') && productVideoMigration.includes('for select') && productVideoMigration.includes('for all') && productVideoMigration.includes("bucket_id = 'product-videos' and private.is_admin()")],
  ['persistent product favourites control', /mezoria_wishlist/.test(detail) && /aria-pressed=\{isFavourite\}/.test(detail) && /toggleFavourite/.test(detail)],
  ['wishlist recovers from malformed saved storage', /Array\.isArray\(stored\)/.test(detail) && /filter\(\(id\): id is string => typeof id === 'string'\)/.test(detail)],
  ['signed-in customer favourites sync to a private owner-scoped table', /user_product_favorites/.test(detail) && /upsert\(saved\.map/.test(detail) && /user_product_favorites_owner_select/.test(favoritesMigration) && /user_product_favorites_owner_insert/.test(favoritesMigration) && /user_product_favorites_owner_delete/.test(favoritesMigration) && /enable row level security/.test(favoritesMigration)],
  ['customer wishlist route lists, adds and removes saved products', /export function WishlistPage/.test(detail) && /WishlistPage/.test(app) && /path="\/wishlist"/.test(app) && /wishlist-card-actions/.test(detail)],
  ['recently viewed products persist and render', /mezoria_recently_viewed/.test(detail) && /recently-viewed-products/.test(detail)],
  ['variant size and colour selection', /selectedSize/.test(detail) && /selectedColor/.test(detail)],
  ['sold-out variant cannot be added', /!selectedVariant/.test(detail) && /disabled=\{outOfStock/.test(detail)],
  ['live variant availability updates', /product-variants-live-/.test(detail)],
  ['related products', /related-products-editorial/.test(detail)],
  ['variant inventory administration', /Adjust hoodie size \/ colour stock/.test(inventory) && /Movement history/.test(inventory)],
  ['cart persistence and line identity', /function useCart/.test(app) && /mezoria_cart/.test(app) && /cartLineKey/.test(app)],
  ['cart hydration validates product identity and applies the shared cart normalizer', /function normalizeCartItems\(value:unknown\):Product\[\]/.test(app) && /typeof item\.id!==\x27string\x27/.test(app) && /normalizeCartItems\(JSON\.parse/.test(app)],
  ['cart normalizer enforces 20 units per variant, 30 distinct product lines and 100 total units', /if\(count>=20\)continue/.test(app) && /lineKeys\.size>=30/.test(app) && /result\.length>=100/.test(app)],
  ['cart normalizer is reused for remote hydration, guest merge and realtime snapshots', /normalizeCartItems\(data\?\.items\)/.test(app) && /normalizeCartItems\(merged\)/.test(app) && /normalizeCartItems\(incoming\)/.test(app)],
  ['product detail adds selected quantity in one cart operation and does not claim success for a zero-add result', /add\(cartProduct, quantity\)/.test(detail) && /setAdded\(addedCount > 0\)/.test(detail) && !/for \(let index = 0; index < quantity/.test(detail)],
  ['cart add returns the exact accepted quantity from a synchronous ref-backed snapshot, preventing stale rapid-click feedback', /const itemsRef=useRef\(items\)/.test(app) && /const current=normalizeCartItems\(itemsRef\.current\)/.test(app) && /itemsRef\.current=next;setItems\(next\)/.test(app)],
  ['cart remove and clear update the synchronous ref before React state, preventing immediate follow-up adds from restoring removed items', /remove:\(id:string\)=>\{const current=normalizeCartItems\(itemsRef\.current\)/.test(app) && /localEditRevisionRef\.current\+\+;itemsRef\.current=updated;setItems\(updated\)/.test(app) && /clear:\(\)=>\{localEditRevisionRef\.current\+\+;itemsRef\.current=\[\];setItems\(\[\]\)\}/.test(app)],
  ['account cart writes use atomic revision compare-and-swap instead of last-write-wins upserts', /rpc\('save_customer_cart'/.test(app) && !/from\('customer_carts'\)\.upsert/.test(app) && /add column if not exists revision bigint/.test(cartRevisionMigration) && /where user_id = v_user_id and customer_carts\.revision = p_expected_revision/.test(cartRevisionMigration)],
  ['cart cloud-sync failures and stale-device conflicts are clearly disclosed in the customer cart', app.includes('Your cart is saved on this device only. Account cart sync is not available yet.') && app.includes('Your cart changed on another device.') && app.includes('<Notice>{syncNotice}</Notice>') && app.includes('syncNotice={cart.syncNotice}')],
  ['cart revision conflicts return the current server snapshot and prevent stale-tab overwrites', /result\.saved!==true/.test(app) && /normalizeCartItems\(result\.items\)/.test(app) && /return query select false, v_row\.revision, v_row\.items/.test(cartRevisionMigration)],
  ['database cart RPC rejects malformed product identity and invalid variant identifiers', cartLimitsMigration.includes("jsonb_typeof(entry.item->'id') is distinct from 'string'") && cartLimitsMigration.includes("jsonb_typeof(entry.item->'product_type') is distinct from 'string'") && cartLimitsMigration.includes("jsonb_typeof(entry.item->'title') is distinct from 'string'") && cartLimitsMigration.includes("jsonb_typeof(entry.item->'selected_variant_id') is distinct from 'string'")],
  ['database cart RPC enforces 20 units per product variant and 30 distinct lines', cartLimitsMigration.includes('having count(*) > 20') && cartLimitsMigration.includes('if v_distinct_lines > 30') && cartLimitsMigration.includes('jsonb_array_length(p_items) > 100')],
  ['revision-zero carts can be updated after migration as well as created without an initial row', cartRevisionMigration.indexOf('update public.customer_carts') < cartRevisionMigration.indexOf('insert into public.customer_carts') && /where user_id = v_user_id and customer_carts\.revision = p_expected_revision/.test(cartRevisionMigration)],
  ['same-account hydration treats an existing revisioned server snapshot as authoritative, including an intentionally empty cart, but preserves local items when no cloud row exists', /if\(data\|\|remote\.length\)/.test(app) && /const merged=data&&sameAccountCache\?remote/.test(app)],
  ['account cart saves are serialized and obsolete queued snapshots are skipped', /cartSaveQueueRef\.current=cartSaveQueueRef\.current\.then/.test(app) && /editRevision!==localEditRevisionRef\.current/.test(app)],
  ['cart realtime snapshots advance the local revision before applying server state', /incomingRevision=Number\(\(payload\.new as any\)\?\.revision\|\|0\)/.test(app) && /cartRevisionRef\.current=incomingRevision/.test(app)],
  ['cart state synchronises across open browser tabs and invalidates stale queued saves', /function readStoredCart\(\)/.test(app) && /window\.addEventListener\('storage',syncCart\)/.test(app) && /event\.key!==\x27mezoria_cart\x27/.test(app) && /lastOwnerRef\.current!==storedOwner/.test(app) && /localEditRevisionRef\.current\+\+;itemsRef\.current=next;setItems\(next\)/.test(app) && /window\.removeEventListener\('storage',syncCart\)/.test(app)],
  ['realtime and cross-tab cart snapshots update the synchronous ref before React state', /itemsRef\.current=safe;setItems\(safe\)/.test(app) && /itemsRef\.current=next;setItems\(next\)/.test(app)],
  ['signed-in cart hydrates from a private account-owned cloud cart and merges local guest items', /customer_carts/.test(app) && /supabase\.auth\.getUser\(\)/.test(app) && /sameAccountCache\?remote/.test(app) && /cartLineKey\(item\)/.test(app) && /const local=itemsRef\.current/.test(app)],
  ['account cart hydration ignores stale auth responses and clears the synchronous cart ref on sign-out', app.includes('let authRevision=0;') && app.includes('revision!==authRevision') && app.includes('if(lastOwnerRef.current||hasSavedOwner){itemsRef.current=[];setItems([]);}')],
  ['guest cart quantities merge each remote product/variant line exactly once while same-account cache avoids replay', /const processed=new Set<string>\(\)/.test(app) && /if\(processed\.has\(key\)\)continue/.test(app) && /const target=Math\.min\(20,current\+incoming\)/.test(app) && /const merged=data&&sameAccountCache\?remote/.test(app)],
  ['local cart records its account owner and clears that marker on sign-out', /mezoria_cart_owner/.test(app) && /setItem\('mezoria_cart_owner',userId\)/.test(app) && /removeItem\('mezoria_cart_owner'\)/.test(app)],
  ['switching signed-in accounts clears the synchronous cart ref before hydrating another account', /lastOwnerRef\.current!==userId/.test(app) && /storedOwner&&storedOwner!==userId/.test(app) && /itemsRef\.current=\[\];setItems\(\[\]\)/.test(app)],
  ['account cart writes are debounced, user-scoped and normalized to the 100-unit/30-line limits', /rpc\('save_customer_cart'/.test(app) && /p_expected_revision:cartRevisionRef\.current/.test(app) && /normalizeCartItems\(items\)/.test(app) && /window\.setTimeout/.test(app)],
  ['cloud cart rows are private, owner-scoped and bounded at database level', /primary key references auth\.users\(id\)/.test(cartMigration) && /jsonb_array_length\(items\) <= 100/.test(cartMigration) && /enable row level security/.test(cartMigration) && /auth\.uid\(\) = user_id/.test(cartMigration) && /revoke all on table public\.customer_carts from anon/.test(cartMigration)],
  ['active signed-in devices receive user-filtered cart changes through Supabase Realtime', /customer-cart-live-/.test(app) && /postgres_changes/.test(app) && /filter:'user_id=eq.'\+ownerId/.test(app) && /client\.removeChannel\(channel\)/.test(app)],
  ['cart migration adds the private table to the Realtime publication when available', /alter publication supabase_realtime add table public\.customer_carts/.test(cartMigration) && /pg_publication_tables/.test(cartMigration)],
  ['cart snapshot remains display-only; checkout validates authoritative prices and stock on the server', /admin\.from\("products"\)\.select/.test(read('../supabase/functions/create-order/index.ts')) && /admin\.rpc\("create_order_atomic"/.test(read('../supabase/functions/create-order/index.ts'))],
  ['checkout order, country and payment-proof flow', /function Checkout/.test(app) && /create-order/.test(app) && /submit-payment-proof/.test(app) && /country==='PK'/.test(app)],
  ['customer payment-proof retry reconciles uncertain responses against persisted payment and order state', customerOrders.includes("paymentState?.status==='proof_submitted'") && customerOrders.includes("orderState?.metadata?.payment_proof_path!==uploadedPath") && customerOrders.includes("Payment proof received. MÉZORIA will review it before confirming your order.")],
  ['duplicate proof retry uploads are removed only after persisted order metadata confirms they are not the accepted proof', customerOrders.includes("supabase.storage.from('payment-proofs').remove([uploadedPath])") && customerOrders.includes("!orderStateError&&orderState?.metadata?.payment_proof_path!==uploadedPath")],

  ['checkout shows separate digital and hoodie subtotals', /physicalSubtotal/.test(app) && /digitalSubtotal/.test(app) && /Digital products subtotal/.test(app) && /Hoodies subtotal/.test(app)],
  ['checkout preview rounds converted unit prices to server currency precision', /Math\.round\(value\*100\)\/100/.test(app)],
  ['checkout idempotency and stock validation request', /checkout_request_id/.test(app) && /crypto.randomUUID/.test(app) && /variant_id/.test(app)],
  ['COD is restricted to physical products', /items.every\(p=>p.product_type==='physical'\)/.test(app) && /\['cod','Cash on delivery'\]/.test(app)],
  ['empty checkout recovery', /Your cart is empty/.test(app) && /Explore the shop/.test(app)],
  ['first-party admin product manager is mounted', /function ProductManager/.test(app) && /admin-products/.test(app) && /ProductManager/.test(app)],
  ['editing products updates by stable id', /selected\?await supabase\.from\('products'\)\.update\(payload\)\.eq\('id',selected\)/.test(app) && /\.insert\(payload\)/.test(app)],
  ['admin product editor validates publishable digital file', /Upload the matching customer download before publishing/.test(app)],
  ['admin product editor rejects sale prices at or above regular price', /salePrice!==''&&\(!Number\.isFinite\(Number\(salePrice\)\)\|\|Number\(salePrice\)<0\|\|Number\(salePrice\)>=Number\(price\)\)/.test(app)],
  ['physical products can publish without a digital download file', /status==='published'&&productType==='digital'&&!file&&!existingObjectPath/.test(app)],
  ['private download assets are attached only to digital products', /download_object_path:productType==='digital'\?objectPath:null/.test(app)],
  ['admin product cover upload validates image type and size', /coverFile/.test(app) && /product-images/.test(app) && /8 MB or smaller/.test(app)],
  ['admin gallery upload validates image type, size and cleans failed uploads', /galleryFiles/.test(app) && /product_images/.test(app) && /pendingGalleryPaths/.test(app) && /up to four additional gallery images/.test(app)],
  ['admin product gallery supports reorder, per-image alt text and removal', /function ProductGalleryManager/.test(app) && /Move up/.test(app) && /Move down/.test(app) && /Save alt text/.test(app) && /Remove this gallery image/.test(app)],
  ['admin product catalogue exports escaped UTF-8 CSV', /function exportProductsCsv/.test(app) && /replace\(\/\"\/g,'\"\"'\)/.test(app) && /text\/csv;charset=utf-8/.test(app) && /mezoria-products-export\.csv/.test(app)],
  ['admin CSV import parses quoted rows and validates new draft products', /function parseProductCsv/.test(app) && /quoted&&text\[i\+1\]==='\"'/.test(app) && /duplicate product slug/.test(app) && /status:'draft'/.test(app) && /Import \{csvPreview.length\} draft/.test(app)],
  ['admin product editor and CSV import allow only server-supported USD and PKR currencies', /\['USD','PKR'\]\.includes\(currencyCode\)/.test(app) && !/option>GBP<\/option>/.test(app)],
  ['admin product, inventory, payment, refund, order fulfilment and shipping changes write persistent audit events', /recordAdminActivity/.test(app) && /recordAdminActivity/.test(inventoryManager) && /recordAdminActivity/.test(paymentReview) && /recordAdminActivity/.test(refundAdmin) && /entityType:'order'/.test(app) && /Advanced order fulfilment status/.test(app) && /Updated order tracking number/.test(app) && /entityType:'payment'/.test(app) && /admin_activity_log/.test(activityHelper) && /admin_activity_log/.test(adminFeed)],
  ['admin refund queue handles PostgREST many-to-one order relations as either an object or array', refundAdmin.includes('Array.isArray(r.orders)?r.orders[0]:r.orders') && refundAdmin.includes('orderDetails?.customer_name') && refundAdmin.includes('orderDetails?.total')],
  ['customer payment-proof retry uses the shared Supabase project URL rather than a separately configured environment URL', customerOrders.includes("import { supabase, supabaseProjectUrl } from '../../config/supabase'") && customerOrders.includes('${supabaseProjectUrl}/functions/v1/submit-payment-proof') && !customerOrders.includes('import.meta.env.VITE_SUPABASE_URL')],
  ['refund status refresh is independent from admin activity logging so a log failure cannot hide a saved refund decision', refundAdmin.indexOf('await load();try{await recordAdminActivity')>refundAdmin.indexOf("supabase.rpc('admin_update_refund_request'") && refundAdmin.includes('Refund status was updated, but the admin activity log could not be saved.')],
  ['admin activity log is append-only and restricted to verified administrators', /enable row level security/.test(activityMigration) && /private\.is_admin\(\)/.test(activityMigration) && /actor_user_id = auth\.uid\(\)/.test(activityMigration) && /revoke all on table public\.admin_activity_log from anon/.test(activityMigration) && !/grant update|grant delete/.test(activityMigration)],
  ['admin variant SKUs and combinations are unique', /Variant SKUs and size\/colour combinations must be unique/.test(app)],
  ['product detail and wishlist purchase CTAs use Add to cart wording rather than bag wording', detail.includes('Add {quantity > 1 ? quantity + \' to cart\' : \'to cart\'}') && detail.includes('Added to cart.') && detail.includes('Add to cart') && !detail.includes('Add to bag') && !detail.includes('Added to bag') && !detail.includes('Added to your bag') && !detail.includes('View bag') && !detail.includes('your bag limits') && !detail.includes('Your bag has reached')],
  ['every product card offers direct Buy now and Add to cart actions', /shop-buy-now/.test(shop) && /Buy now/.test(shop) && /shop-add-to-bag/.test(shop) && /Add to cart/.test(shop) && /navigate\('\/checkout'\)/.test(shop)],
  ['variant hoodie cards wait for verified stock, disable unavailable SKUs and safely add the first available variant', /variantsReady/.test(shop) && /Checking hoodie sizes & stock/.test(shop) && /variantPurchaseBlocked/.test(shop) && /firstAvailableVariant/.test(shop) && /selected_variant_id: firstVariant\.id/.test(shop) && /selected_variant_label: firstVariant\.size/.test(shop) && /Currently sold out/.test(shop) && !/shop-variant-quick-select/.test(shop)],
  ['hoodie product links use a stable product ID fallback when a slug is absent', /product\.slug \|\| product\.id/.test(shop) && /getPublishedProductBySlug/.test(service) && /\.eq\('id',slug\)/.test(service)],
  ['product detail route is registered and resolves both slug and UUID identifiers', /path="\/product\/:slug"/.test(app) && /getPublishedProductBySlug/.test(detail) && /test\(slug\)/.test(service)],
  ['free-delivery allowance counts only eligible physical hoodie promotion orders and serializes the final free slot', hoodiePromotion.includes("pg_advisory_xact_lock(hashtextextended('mezoria:hoodie-delivery-promotion', 0))") && hoodiePromotion.includes("o.metadata ? 'shipping_promotion_order_limit'") && hoodiePromotion.includes("o.status not in ('cancelled', 'failed', 'rejected')") && hoodiePromotion.includes("'shipping_promotion_order_limit', v_free_delivery_limit") && hoodiePromotion.includes("'shipping_promotion_applied', v_shipping_amount = 0")],
];

let failed = 0;
for (const [label, ok] of checks) {
  if (ok) console.log('PASS', label);
  else { failed++; console.error('FAIL', label); }
}
console.log(`Customer shop audit: ${checks.length - failed}/${checks.length} passed.`);
assert.equal(failed, 0, 'Customer shop experience contract has regressions.');
