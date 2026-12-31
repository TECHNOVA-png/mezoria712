import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const migrationFiles = readdirSync(new URL('../../supabase/migrations/', import.meta.url)).filter((name) => name.endsWith('.sql'));
const malformedMigrationFiles = migrationFiles.filter((name) => {
  const sql = readFileSync(new URL('../../supabase/migrations/' + name, import.meta.url), 'utf8');
  if (/^as \$$|^\$;$/m.test(sql)) return true;
  const delimiters = sql.match(/\$[A-Za-z_0-9]*\$/g) || [];
  const counts = new Map();
  for (const delimiter of delimiters) counts.set(delimiter, (counts.get(delimiter) || 0) + 1);
  return [...counts.values()].some((count) => count % 2 !== 0);
});

if (malformedMigrationFiles.length) console.error('Malformed SQL migrations:', malformedMigrationFiles.join(', '));

const app = read('src/App.tsx');
const enumInputGuards = read('../supabase/migrations/20261230127000_reject_null_admin_and_course_checkout_inputs.sql');
const workflowInputGuards = read('../supabase/migrations/20261230128000_reject_null_seller_and_marketplace_decisions.sql');
const sellerSettingGuards = read('../supabase/migrations/20261230129000_reject_null_seller_settings_and_marketplace_inputs.sql');
const sensitiveEdgeFunctions = [
  '../supabase/functions/admin-review-commission/index.ts',
  '../supabase/functions/admin-review-payout/index.ts',
  '../supabase/functions/admin-update-fulfilment-status/index.ts',
  '../supabase/functions/admin-review-affiliate/index.ts',
  '../supabase/functions/affiliate-request-payout/index.ts',
  '../supabase/functions/affiliate-update-payout-details/index.ts',
  '../supabase/functions/affiliate-apply/index.ts',
  '../supabase/functions/admin-record-affiliate-service-payment/index.ts',
  '../supabase/functions/get-my-downloads/index.ts',
  '../supabase/functions/lesson-resource-url/index.ts',
  '../supabase/functions/submit-course-quiz/index.ts',
  '../supabase/functions/archive-course-certificate/index.ts',
  '../supabase/functions/reapply-course-certificate/index.ts',
  '../supabase/functions/verify-seller-store-domain/index.ts',
  '../supabase/functions/verify-course-certificate/index.ts',
  '../supabase/functions/resolve-seller-store-domain/index.ts',
  '../supabase/functions/create-order/index.ts',
  '../supabase/functions/submit-payment-proof/index.ts',
  '../supabase/functions/admin-review-order/index.ts',
  '../supabase/functions/create-course-order/index.ts',
].map((path) => read(path));
const retiredIntegrations = [
  '../supabase/functions/whop-webhook/index.ts',
  '../supabase/functions/whop-checkout/index.ts',
  '../supabase/functions/whop-catalog-sync/index.ts',
  '../supabase/functions/whop-product-sync/index.ts',
  '../supabase/functions/printify-admin/index.ts',
  '../supabase/functions/printify-connection-test/index.ts',
].map((path) => read(path));
const shell = read('src/components/layout/SiteShell.tsx');
const authStart = app.indexOf('function AuthPage(');
const authEnd = app.indexOf('\nfunction Cart(', authStart);
const auth = app.slice(authStart, authEnd);
const adminStart = app.indexOf('function Admin(){');
const adminEnd = app.indexOf('\nfunction AppInner', adminStart);
const admin = app.slice(adminStart, adminEnd > adminStart ? adminEnd : undefined);
const dashboardStart = app.indexOf('function Dashboard(');
const dashboardEnd = app.indexOf('\nfunction Admin(', dashboardStart);
const dashboard = app.slice(dashboardStart, dashboardEnd > dashboardStart ? dashboardEnd : undefined);
const inventory = read('src/pages/Admin/InventoryManager.tsx');
const affiliateAdmin = read('src/pages/Admin/AffiliateAdmin.tsx');
const codReconciliation = read('src/pages/Admin/CodReconciliation.tsx');
const affiliatePage = read('src/pages/Affiliate/Affiliate.tsx');
const adminOverview = read('src/pages/Admin/AdminOverview.tsx');
const shop = read('src/pages/Shop/Shop.tsx');
const productDetails = read('src/pages/Product/ProductDetails.tsx');
const productService = read('src/services/productService.ts');
const academy = read('src/pages/Academy/Academy.tsx');
const aiAssistant = read('../supabase/functions/mezoria-assistant/index.ts');
const productTypes = read('src/types/index.ts');
const customerOrders = read('src/pages/Dashboard/CustomerOrders.tsx');
const adminOrderReview = read('../supabase/functions/admin-review-order/index.ts');
const orderRejectionMigration = read('../supabase/migrations/20261229170000_prevent_restock_of_delivered_cod_orders.sql');
const adminFulfilment = read('../supabase/functions/admin-update-fulfilment-status/index.ts');
const inventoryManager = read('src/pages/Admin/InventoryManager.tsx');
const createOrderFunction = read('../supabase/functions/create-order/index.ts');
const atomicCheckoutMigration = read('../supabase/migrations/20261224220000_atomic_checkout_inventory_reservation.sql');
const atomicMigrationHasBalancedDollarQuotes = (atomicCheckoutMigration.match(/\$\$/g) || []).length > 0 && (atomicCheckoutMigration.match(/\$\$/g) || []).length % 2 === 0 && !/^as \$$/m.test(atomicCheckoutMigration) && !/^\$;$/m.test(atomicCheckoutMigration);
const hoodieVariantMigration = read('../supabase/migrations/20261224230000_hoodie_product_variants.sql');
const variantHistoryMigration = read('../supabase/migrations/20261224250000_preserve_variant_inventory_history.sql');
const completedVariantHistoryMigration = read('../supabase/migrations/20261224260000_preserve_completed_variant_order_history.sql');
const contactEnquiryMigration = read('../supabase/migrations/20261223150000_customer_service_enquiry_tracking.sql');
const checkoutStart = app.indexOf('function Checkout(');
const checkoutEnd = app.indexOf('\nfunction Dashboard(', checkoutStart);
const checkout = app.slice(checkoutStart, checkoutEnd > checkoutStart ? checkoutEnd : undefined);

const checks = [
  ['Academy AI tutor sends lesson context and recent chat history to the secure Edge Function', academy.includes("functions.invoke('mezoria-assistant'") && academy.includes('history:messages.slice(-6)') && academy.includes('context:') && academy.includes('finally{setBusy(false);}')],
  ['AI tutor reports failures without exposing provider or backend error details', academy.includes('The Academy tutor could not respond. Please try again shortly.') && academy.includes("content:'The Academy tutor is temporarily unavailable. Please try again shortly.'") && !academy.includes('error instanceof Error?error.message') && !academy.includes('payload?.error')],
  ['AI tutor provider requests have a bounded timeout and log only sanitized provider diagnostics', aiAssistant.includes('new AbortController()') && aiAssistant.includes('20_000') && aiAssistant.includes('providerCode') && aiAssistant.includes('providerMessage') && aiAssistant.includes('console.error("[mezoria-assistant] Gemini request failed"') && aiAssistant.includes('Please try again shortly.')],
  ['Customer workspace exposes direct learning, downloads, affiliate and profile shortcuts', app.includes('customer-quick-actions') && app.includes('to="/academy"') && app.includes('to="/downloads"') && app.includes('to="/affiliate"') && app.includes('to="/profile"') && app.includes('Unread updates')],
  ['Admin workspace includes direct links back to the public site and shop', app.includes('admin-header-actions') && app.includes('View website') && app.includes('Open shop')],
  ['Customer and admin workspace layouts have responsive tablet and mobile navigation rules', read('src/index.css').includes('@media(max-width:900px)') && read('src/index.css').includes('.customer-dashboard-sidebar,.admin-sidebar{flex-direction:row!important') && read('src/index.css').includes('.customer-quick-actions{grid-template-columns:repeat(2,minmax(0,1fr))')],
  ['Shop and product detail show the source currency plus its converted companion currency', shop.includes('secondaryPrice(Number(product.sale_price ?? product.price ?? 0)') && productDetails.includes('product-price-secondary') && productDetails.includes('exchangeRate')],
  ['Product detail exposes a direct Buy now action after required variant selection', productDetails.includes('navigate(\'/checkout\')') && productDetails.includes('product-buy-now-button')],
  ['Floating WhatsApp and MÉZORIA Guide actions have separate stacking and positions', shell.includes('zIndex: 119') && read('src/index.css').includes('.mezoria-whatsapp-float{right:88px!important') && read('src/index.css').includes('.mz-assistant{right:20px!important')],
  ['Login route renders the login form', /<Route path="\/login" element={<AuthPage mode="login"\/>}/.test(app)],
  ['Registration route renders the registration form', /<Route path="\/register" element={<AuthPage mode="register"\/>}/.test(app)],
  ['Password recovery route renders the reset form', /<Route path="\/forgot-password" element={<AuthPage mode="forgot"\/>}/.test(app)],
  ['Customer dashboard has an authenticated session check', /if\(!user\)/.test(dashboard) && /Sign in to view your account/.test(dashboard)],
  ['Customer dashboard only loads personal data for an authenticated user', /if\(!supabase\|\|!user\)return/.test(dashboard) && /\.eq\('user_id',user\.id\)/.test(dashboard)],
  ['Admin page waits for auth restoration before role lookup', /if\(loading\)return/.test(admin)],
  ['Admin page denies unauthenticated access', /if\(!user\).*administrator account/.test(admin)],
  ['Admin page verifies the role from user_roles', /from\('user_roles'\)\.select\('role'\)\.eq\('user_id',user\.id\)/.test(admin)],
  ['Admin data is loaded only after the admin role is confirmed', /if\(data\?\.role==='admin'\)\{void \(async\(\)=>\{/.test(admin) && admin.indexOf("if(data?.role==='admin')") < admin.indexOf("from('orders')")],
  ['Admin orders listener is installed only for a verified admin', /if\(!supabase\|\|!user\|\|!ok\)return/.test(admin)],
  ['Auth forms expose email autocomplete and native validation', /type="email" autoComplete="email" required/.test(auth)],
  ['Password input has minimum length and suitable autocomplete', /minLength=\{8\} required/.test(auth) && /current-password/.test(auth)],
  ['Auth submit button prevents duplicate submissions', /disabled=\{busy\}/.test(auth)],
  ['Registration confirmation copy is present', /Check your email to confirm your account/.test(auth)],
  ['Password reset response avoids account enumeration', /If this email is registered/.test(auth)],
  ['Desktop and mobile navigation have accessible names', /aria-label="Main navigation"/.test(shell) && /aria-label="Mobile navigation"/.test(shell)],
  ['Closed mobile drawer is inert', /aria-hidden=\{!open\} inert=\{!open\}/.test(shell)],
  ['Contact form requires a valid email address', /type="email" maxLength=\{254\}/.test(app) && /Email address<input required/.test(app)],
  ['Contact form enforces a minimum message length and maximum payload', /minLength=\{10\} maxLength=\{5000\}/.test(app)],
  ['Contact form disables submission while a request is pending', /disabled=\{busy\}/.test(app) && /Sending…/.test(app)],
  ['Cart persistence handles blocked browser storage', /try\{window\.localStorage\.setItem\('mezoria_cart'/.test(app) && /catch\(error\)\{console\.warn/.test(app)],
  ['Cart restore handles invalid local storage JSON', app.includes("function readStoredCart():Product[]{try{return normalizeCartItems(JSON.parse(window.localStorage.getItem('mezoria_cart')||'[]'))}catch{return []}}")],
];

checks.push(
  ['Inventory page reports missing Supabase configuration', inventory.includes('Supabase is not configured.')],
  ['Inventory loader catches failures and clears loading state', inventory.includes('catch (cause)') && inventory.includes('finally {') && inventory.includes('setBusy(false)')],
  ['Inventory refresh preserves a still-eligible product selection and selects a valid fallback otherwise', inventory.includes('setProduct((current) => eligibleProducts.some((item) => item.id === current) ? current : eligibleProducts[0]?.id || \'\')')],
  ['Inventory updates reject missing product selection and invalid quantities', inventory.includes('if (!product)') && inventory.includes('Number.isSafeInteger(amount)')],
  ['Inventory update prevents duplicate submissions and surfaces RPC errors', inventory.includes('if (!supabase || busy) return;') && inventory.includes('if (movementError) throw movementError;')],
  ['Inventory form has an explicit empty-stock state', inventory.includes('No tracked physical products available') && inventory.includes('!products.length')],
);

checks.push(
  ['Affiliate admin loader handles rejected queries and always exits loading state', affiliateAdmin.includes('}catch{') && affiliateAdmin.includes('finally{setPartnersLoading(false);}')],
  ['Affiliate analytics failures are isolated per partner', affiliateAdmin.includes('const metricsQueryFailed=!!(clicks.error||conversions.error||commissions.error||reservations.error||payouts.error)') && affiliateAdmin.includes(".in('affiliate_id',partnerIds)") && affiliateAdmin.includes('setMetricsErrors(previous=>append?{...previous,...nextErrors}:nextErrors)')],
  ['Affiliate payout loader reports errors instead of leaving stale loading UI', affiliateAdmin.includes('The requested operation could not be completed. Please refresh and try again.') && /async function loadPayouts\([\s\S]*?catch\{setMessage\('The requested operation could not be completed\. Please refresh and try again\.'\);\}/.test(affiliateAdmin)],
  ['Affiliate payout actions validate paid references and prevent concurrent actions', affiliateAdmin.includes('reference.length<4') && affiliateAdmin.includes('if(!supabase||busy)return;')],
  ['Affiliate review actions always release the busy state after failures', (affiliateAdmin.match(/finally\{setBusy\(''\);\}/g)||[]).length >= 4],
  ['Affiliate commission rates are validated within the supported percentage range', affiliateAdmin.includes('value<0||value>100')],
);

checks.push(
  ['COD reconciliation reports missing database configuration and query failures', codReconciliation.includes('Database connection is not configured.') && codReconciliation.includes('The requested operation could not be completed. Please refresh and try again.')],
  ['COD reconciliation has explicit loading and empty states', codReconciliation.includes('Loading cash-on-delivery orders…') && codReconciliation.includes('No COD orders found.')],
  ['COD cash collection requires a courier reference and explicit confirmation', codReconciliation.includes('reference.length < 4') && codReconciliation.includes('window.confirm(')],
  ['COD collection is available only after delivery and while unpaid', codReconciliation.includes("row.fulfilment_status === 'delivered'") && codReconciliation.includes("row.status !== 'paid'")],
  ['COD collection handles failures and always clears the busy state', codReconciliation.includes('finally {') && codReconciliation.includes("setBusy('')")],
);

checks.push(
  ['Affiliate payout requests block duplicate clicks and always clear pending state', affiliatePage.includes('if(!client||!application||payoutBusy)return') && affiliatePage.includes('finally{setPayoutBusy(false);}'),],
  ['Affiliate payout request errors are surfaced to the partner', affiliatePage.includes('Payout request failed. Please try again.')],
  ['Affiliate payout history is refreshed with an explicit error path after submission', affiliatePage.includes('refreshError') && affiliatePage.includes('payout request was submitted')],
);

checks.push(
  ['Admin overview analytics fail visibly rather than replacing failed counts with zeros', adminOverview.includes('if (failed?.error) throw failed.error;') && adminOverview.includes('The requested operation could not be completed. Please refresh and try again.')],
  ['Admin overview refresh always clears its loading state', adminOverview.includes('finally {') && adminOverview.includes('setBusy(false);')],
  ['Admin overview preserves currency-separated paid revenue totals', adminOverview.includes('revenueByCurrency[currency]') && adminOverview.includes("const currency = o.currency || 'PKR'")],
);

checks.push(
  ['COD checkout confirms the order without requesting advance payment proof', checkout.includes("orderMethod==='cod'") && checkout.includes('No advance payment or payment screenshot is required')],
  ['COD checkout clears the cart after successful order creation', checkout.includes("if((json.payment_method||selectedMethod)==='cod')") && checkout.includes('clear();setFile(null);setReference(\'\')')],
  ['COD orders show a tracking link and bypass manual payment-proof submission', checkout.includes('to="/orders"') && checkout.includes("orderMethod==='cod'") && checkout.includes('if(busy||orderMethod===\'cod\')return')],
  ['Checkout prevents duplicate order creation and duplicate proof submissions', checkout.includes('if(busy||order)return') && checkout.includes('if(busy||orderMethod===\'cod\')return')],
  ['Payment proof upload is removed before submission or after a definitive server rejection', checkout.includes('uploadedPath&&(!requestStarted||definitiveRejection)') && checkout.includes(".remove([uploadedPath])" )],
  ['Uncertain checkout payment-proof submissions retain the private file for reconciliation', checkout.includes('uploadedPath&&requestStarted') && checkout.includes('retaining the private upload for reconciliation')],
  ['Customer order proof retries reconcile persisted payment state and safely remove only duplicate uploads', customerOrders.includes("paymentState?.status==='proof_submitted'") && customerOrders.includes('orderState?.metadata?.payment_proof_path!==uploadedPath') && customerOrders.includes("supabase.storage.from('payment-proofs').remove([uploadedPath])")],
  ['Published product catalogue fetches stock availability fields', productService.includes('track_inventory,stock_quantity,low_stock_threshold')],
  ['Product type exposes optional stock tracking values', productTypes.includes('track_inventory?: boolean') && productTypes.includes('stock_quantity?: number')],
  ['Shop marks tracked physical products sold out using variant stock totals when variant definitions exist', productService.includes('has_variant_definitions:true,variant_stock_available:') && shop.includes('product.has_variant_definitions ? Number(product.variant_stock_available ?? 0)') && shop.includes('SOLD OUT')],
  ['Shop disables add-to-cart for sold-out tracked physical products while leaving digital products on their normal purchase path', shop.includes('const outOfStock = isPhysical && (product.has_variant_definitions ? availableStock < 1 : product.track_inventory === true && availableStock < 1);') && shop.includes('variantPurchaseBlocked = product.has_variant_definitions && (!variantsReady || !firstAvailableVariant)') && shop.includes('disabled={variantPurchaseBlocked}') && shop.includes("const isPhysical = product.product_type === 'physical';") && shop.includes('isPhysical && product.has_variant_definitions')],
  ['Shop exposes direct Buy now and Add to cart actions, uses an available hoodie variant safely, and links to the product page for size/colour selection', shop.includes('shop-buy-now') && shop.includes('shop-add-to-bag') && shop.includes('firstAvailableVariant') && shop.includes('selected_variant_id: firstVariant.id') && shop.includes('variantPurchaseBlocked') && shop.includes('Sizes & colours available on product page') && productDetails.includes('Hoodie size') && productDetails.includes('Colour') && productDetails.includes('Buy now')],
  ['Product detail page blocks sold-out hoodie variants and requires a valid selection before add-to-cart', productDetails.includes('const outOfStock = isPhysical') && productDetails.includes('disabled={outOfStock || (hasVariants && !selectedVariant) || quantity > maxQuantity}')],
);

checks.push(
  ['Customer order history identifies COD as pay-on-delivery', customerOrders.includes("?'Cash on delivery':active.payment_provider") && customerOrders.includes('Pay the courier in cash when your parcel arrives')],
  ['Customer delivery progress renders all five fulfilment stages with accessible step semantics', customerOrders.includes('aria-label="Order delivery progress"') && customerOrders.includes("aria-current={index===current?'step':undefined}") && customerOrders.includes("fulfilmentSteps=['unfulfilled','processing','packed','shipped','delivered']")],
  ['Customer delivery timeline displays server-recorded shipped and delivered timestamps', customerOrders.includes('fulfilmentTime(active,step)') && customerOrders.includes('order.shipped_at') && customerOrders.includes('order.delivered_at')],
  ['Customer delivery timeline provides a separate terminal state for cancelled and returned orders', customerOrders.includes("['cancelled','returned','return_requested'].includes(active.fulfilment_status||'')")],
  ['Customer COD orders never display an advance payment-proof form', customerOrders.includes("active.payment_provider?.toLowerCase()!=='cod'") && customerOrders.includes("p.provider?.toLowerCase()==='cod'")],
  ['Admin can advance COD fulfilment while payment remains pending', app.includes("const isCod=o.payment_provider==='cod'||o.metadata?.payment_method==='cod'") && app.includes("disabled={o.status!=='paid'&&!isCod}") && app.includes('Only paid orders or valid COD orders can enter fulfilment.')],
  ['Admin payment approval controls are replaced with COD reconciliation guidance', app.includes("const isCod=o.payment_provider==='cod'||o.metadata?.payment_method==='cod'") && app.includes('COD · awaiting delivery and cash collection') && app.includes('Confirm COD collected')],
  ['COD fulfilment updates use the secure endpoint and server compare-and-set guard', app.includes("functions.invoke('admin-update-fulfilment-status'") && adminFulfilment.includes('.eq("id", order.id).eq("status", order.status)')],
);

checks.push(
  ['COD server review rejects cash collection before delivery', adminOrderReview.includes('fulfilment_status !== "delivered"') && adminOrderReview.includes('payment can only be reconciled after the order is marked delivered.')],
  ['COD checkout backend limits orders to physical-only Pakistan orders', createOrderFunction.includes('Cash on delivery is only available for physical-product-only orders delivered in Pakistan.')],
  ['Store order backend validates and reserves tracked stock atomically', atomicCheckoutMigration.includes('v_product.stock_quantity < v_quantity') && createOrderFunction.includes('admin.rpc("create_order_atomic"')],
);

checks.push(
  ['Product catalogue sorts featured items using merchandising flags', shop.includes("if (sort === 'featured') list.sort") && shop.includes('is_bestseller') && shop.includes('is_new')],
  ['Newest product sort uses the actual creation timestamp', shop.includes("if (sort === 'newest') list.sort") && shop.includes("Date.parse(b.created_at || '')")],
  ['Published product query selects creation timestamps', productService.includes('low_stock_threshold,created_at')],
);

checks.push(
  ['Secure fulfilment endpoint records shipped and delivered timestamps server-side', adminFulfilment.includes('patch.shipped_at = now') && adminFulfilment.includes('patch.delivered_at = now')],
  ['Secure fulfilment endpoint rejects stale concurrent order changes with compare-and-set guards', adminFulfilment.includes('.eq("id", order.id).eq("status", order.status)') && adminFulfilment.includes('.eq("fulfilment_status", order.fulfilment_status)') && adminFulfilment.includes('.select("id,fulfilment_status").maybeSingle()')],
);

checks.push(
  ['Customer order history ignores stale overlapping refresh responses and invalidates pending loads on unmount', customerOrders.includes('const loadSequence=useRef(0)') && customerOrders.includes('requestSequence!==loadSequence.current') && customerOrders.includes('loadSequence.current+=1;')],
  ['Customer order page subscribes to only the signed-in user order changes', customerOrders.includes("customer-orders-live-'+user.id") && customerOrders.includes("filter:'user_id=eq.'+user.id")],
  ['Customer order realtime channel is cleaned up on unmount', customerOrders.includes('removeChannel(channel)')],
  ['Secure admin fulfilment endpoint validates bounded courier and tracking input', adminFulfilment.includes('tracking.length < 3 || tracking.length > 120') && adminFulfilment.includes('provider.length < 2 || provider.length > 80') && adminFulfilment.includes('Add a courier name before saving a tracking number.')],
  ['Secure admin fulfilment endpoint guards concurrent order status changes', adminFulfilment.includes('.eq("id", order.id).eq("status", order.status)') && adminFulfilment.includes('.select("id,fulfilment_status").maybeSingle()')],
  ['Admin shipping UI routes updates through the secure endpoint and surfaces response states', app.includes("functions.invoke('admin-update-fulfilment-status'") && app.includes('setShippingNotice') && app.includes('Shipping details could not be saved.')],
  ['Inventory movements validate positive whole-number quantities', inventoryManager.includes('Number.isSafeInteger(amount)') && inventoryManager.includes('amount < 1')],
  ['Inventory movements use the atomic stock adjustment RPC', inventoryManager.includes("rpc('admin_adjust_product_stock'")],
);

checks.push(
  ['Admin order refresh prevents duplicate queue loads', app.includes('if(!supabase||ordersLoadingRef.current)return') && app.includes('ordersLoadingRef.current=true') && app.includes('setOrdersLoading(true)')],
  ['Admin order refresh always clears loading state', app.includes('finally{ordersLoadingRef.current=false;setOrdersLoading(false);}')],
  ['Admin payment proof links are signed independently without failing the order queue', app.includes('Promise.all(list.map(async o=>') && app.includes('Could not create temporary payment proof link.')],
  ['Admin order queue has a clear empty state', app.includes('No customer orders yet. New purchases will appear here.')],
);

checks.push(
  ['Inventory dashboard separates low-stock and sold-out product counts', inventoryManager.includes('const outOfStockProducts = products.filter') && inventoryManager.includes('<strong>{outOfStockProducts.length}</strong>') && inventoryManager.includes('<strong>{lowStockProducts.length}</strong>')],
  ['Inventory dashboard lists products requiring restock', inventoryManager.includes('Restock attention') && inventoryManager.includes('lowStockProducts.map')],
  ['Inventory dashboard keeps variant-managed products out of base-product stock controls', inventoryManager.includes('const allVariants =') && inventoryManager.includes('const nextVariantProductIds = [...new Set(allVariants.map((item) => item.product_id))]') && inventoryManager.includes('nextProducts.filter((item) => !nextVariantProductIds.includes(item.id))') && inventoryManager.includes('allVariants.filter((item) => item.is_active)')],
  ['Inventory product selector never keeps a stale or variant-managed product selected', inventoryManager.includes('const eligibleProducts = nextProducts.filter((item) => !nextVariantProductIds.includes(item.id))') && inventoryManager.includes('eligibleProducts.some((item) => item.id === current)') && inventoryManager.includes("eligibleProducts[0]?.id || ''")],
);

checks.push(
  ['Product detail stock label uses the selected hoodie variant stock and threshold', productDetails.includes('selectedLowStockThreshold = hasVariants ? Number(selectedVariant?.low_stock_threshold ?? 0)') && productDetails.includes('selectedStock<=selectedLowStockThreshold')],
  ['Product detail resets previous hoodie variant state when navigating between products', productDetails.includes('setVariants([]); setHasVariantDefinitions(false); setSelectedSize(\'\'); setSelectedColor(\'\');')],
  ['Product detail page distinguishes sold-out, limited and available stock', productDetails.includes('Currently sold out') && productDetails.includes('Limited stock available') && productDetails.includes('In stock and ready to ship within Pakistan')],
  ['Product stock status is only shown for tracked physical products', productDetails.includes('isPhysical&&product.track_inventory&&')],
);

checks.push(
  ['Admin courier and tracking fields are restricted to paid/COD orders at packed or shipped stages', app.includes("disabled={(o.status!=='paid'&&!isCod)||!['packed','shipped'].includes(o.fulfilment_status||'unfulfilled')||shippingBusy===o.id+':shipping_provider'}") && app.includes("shippingBusy===o.id+':tracking_number'")],
);

checks.push(
  ['Admin inventory refreshes when products or stock movements change', inventoryManager.includes("supabase.channel('admin-inventory-live')") && inventoryManager.includes("table: 'products'") && inventoryManager.includes("table: 'inventory_movements'")],
  ['Admin inventory realtime listener is removed on unmount', inventoryManager.includes('removeChannel(channel)')],
);

checks.push(
  ['Public shop uses variant-definition summary to prevent inactive-variant stock fallback', shop.includes('product.has_variant_definitions ? Number(product.variant_stock_available ?? 0)')],
  ['Public shop refreshes stock when hoodie variants change and cleans up both realtime channels', shop.includes("supabase?.channel('shop-variants-live')") && shop.includes("table: 'product_variants'") && shop.includes('removeChannel(productChannel)') && shop.includes('removeChannel(variantChannel)')],
  ['Public variant stock summary batches catalogues above the 100-product RPC limit and fails closed on missing rows', productService.includes('physicalIds.slice(offset,offset+100)') && productService.includes('for(const id of batch)if(!returned.has(id))variantSummaries.set(id,{hasVariants:true,availableStock:0})')],
  ['Public shop refreshes product stock and catalogue on realtime product changes', shop.includes("supabase?.channel('shop-products-live')") && shop.includes("table: 'products'") && shop.includes('void refresh()')],
  ['Public shop removes both realtime channels on unmount', shop.includes('removeChannel(productChannel)') && shop.includes('removeChannel(variantChannel)')],
  ['Public shop ignores stale overlapping catalogue refresh responses and invalidates pending work on unmount', shop.includes('const refreshSequence = useRef(0)') && shop.includes('requestSequence !== refreshSequence.current') && shop.includes('refreshSequence.current += 1;')],
);

checks.push(
  ['Product detail page refreshes availability after a matching product update', productDetails.includes("product-stock-live-' + slug") && productDetails.includes("filter: 'slug=eq.' + slug") && productDetails.includes('setProduct(result.product)')],
  ['Product detail realtime subscription is cleaned up on route change', productDetails.includes('removeChannel(channel)')],
);


checks.push(
  ['Checkout consolidates repeated cart entries into one quantity per product variant', checkout.includes('const checkoutItems=Array.from(new Map(items.map(p=>[cartLineKey(p),p])).values())') && checkout.includes('quantity:items.filter(item=>cartLineKey(item)===cartLineKey(p)).length') && checkout.includes('items:checkoutItems')],
  ['Checkout persists a UUID idempotency key across page reloads and retries', checkout.includes('checkoutRequestId=useRef<string|null>(null)') && checkout.includes('localStorage.getItem(checkoutStorageKey)') && checkout.includes('checkout_request_id:requestId') && checkout.includes('localStorage.removeItem(checkoutStorageKey)') && checkout.includes('checkoutRequestId.current=null') ],
  ['Create-order validates the idempotency key before replay lookup', createOrderFunction.indexOf('const checkoutRequestId=String(body.checkout_request_id||"")') < createOrderFunction.indexOf('const {data:existingOrder,error:existingOrderError}') && createOrderFunction.includes('checkout_request_id",checkoutRequestId')],
  ['Create-order delegates order, payment and stock writes to one atomic RPC', createOrderFunction.includes('admin.rpc("create_order_atomic"') && !createOrderFunction.includes('admin.from("orders").insert(') && !createOrderFunction.includes('admin.from("payments").insert(')],
  ['Customer enquiry tracking migration uses a closed PostgreSQL dollar-quoted trigger function', (contactEnquiryMigration.match(/\$\$/g) || []).length === 2 && !/^\$;$/m.test(contactEnquiryMigration)],
  ['All Supabase SQL migrations use balanced dollar quotes and valid function delimiters', migrationFiles.length > 0 && malformedMigrationFiles.length === 0],
  ['Atomic checkout migration uses valid balanced PostgreSQL dollar-quoted blocks', atomicMigrationHasBalancedDollarQuotes],
  ['Atomic checkout serializes idempotent requests and locks products', atomicCheckoutMigration.includes('pg_advisory_xact_lock') && atomicCheckoutMigration.includes('for update of p')],
  ['Atomic checkout verifies the live product price and order-item total under lock', atomicCheckoutMigration.includes('v_expected_price') && atomicCheckoutMigration.includes('A product price changed during checkout') && atomicCheckoutMigration.includes('Order total does not match checkout items')],
  ['Atomic checkout records stock deductions in the inventory ledger', atomicCheckoutMigration.includes("'order_deduction'") && atomicCheckoutMigration.includes("'Stock reserved by checkout'")],
  ['Checkout reservations use separate manual-payment and COD hold windows', atomicCheckoutMigration.includes("interval '30 minutes'") && atomicCheckoutMigration.includes("interval '72 hours'")],
  ['Expired checkout reservations restore stock and mark payment expired', atomicCheckoutMigration.includes('expire_checkout_inventory_reservations') && atomicCheckoutMigration.includes("set status = 'expired'") && atomicCheckoutMigration.includes('release_order_inventory_reservation')],
  ['Submitted payment proofs are protected from automatic reservation expiry', atomicCheckoutMigration.includes("p.status = 'proof_submitted'")],
  ['Admin rejection uses the current atomic payment RPC and records inventory release', adminOrderReview.includes('reject_order_payment_atomic') && adminOrderReview.includes('inventory_released') && orderRejectionMigration.includes('release_order_inventory_reservation') && orderRejectionMigration.includes("coalesce(v_order.fulfilment_status, 'unfulfilled') <> 'delivered'")],
  ['Checkout RPC and inventory release functions are restricted to service role', atomicCheckoutMigration.includes('to service_role') && atomicCheckoutMigration.includes('from public, anon, authenticated')],
);


checks.push(
  ['Hoodie variant schema stores size, colour, SKU, price and independent stock', hoodieVariantMigration.includes('create table if not exists public.product_variants') && hoodieVariantMigration.includes('stock_quantity integer not null') && hoodieVariantMigration.includes('sku text not null') && hoodieVariantMigration.includes('price numeric')],
  ['Hoodie variants expose only active options for published products and keep writes admin-only', hoodieVariantMigration.includes('public read active variants for published products') && hoodieVariantMigration.includes('(is_active and exists (') && hoodieVariantMigration.includes('admin insert product variants') && hoodieVariantMigration.includes('admin update product variants') && hoodieVariantMigration.includes('admin delete product variants')],
  ['Variant and product stock rows are locked in stable order during checkout', hoodieVariantMigration.includes('for update of p') && hoodieVariantMigration.includes('for update of pv')],
  ['Checkout allows separate size and colour variants of the same product', hoodieVariantMigration.includes("count(distinct ((value->>'product_id') || ':' || coalesce(value->>'variant_id', '')))")],
  ['Atomic checkout validates variant ownership, active status and variant-specific price', hoodieVariantMigration.includes('pv.product_id = v_product.id') && hoodieVariantMigration.includes('pv.is_active = true') && hoodieVariantMigration.includes('v_variant_price')],
  ['Variant stock deductions and reservation releases update the matching SKU ledger', hoodieVariantMigration.includes('update public.product_variants') && hoodieVariantMigration.includes('v_movement.variant_id') && hoodieVariantMigration.includes('variant_id, quantity_change')],
  ['Admin variant stock changes use an audited admin-only RPC', hoodieVariantMigration.includes('admin_adjust_product_variant_stock') && hoodieVariantMigration.includes('private.is_admin()') && inventoryManager.includes("rpc('admin_adjust_product_variant_stock'")],
  ['Admin product editor validates and persists hoodie size/colour/SKU definitions', app.includes('variantRows.map((v,index)=>') && app.includes('Variant SKUs and size/colour combinations must be unique.') && app.includes("upsert(rows,{onConflict:'product_id,size,color'})") && app.includes("from('product_variants').select('size,color,sku,price,stock_quantity,low_stock_threshold,is_active,sort_order')")],
  ['Variant stock refresh preserves the shopper selection and derives sold-out state from refreshed rows', productDetails.includes('Keep the shopper\'s current choice stable') && productDetails.includes('setVariants(refreshed)') && productDetails.includes('selectedStock < 1') && !productDetails.includes('refreshed.some((variant) => variant.size === selectedSize')],
  ['Public variant stock summary detects products even when every variant is inactive', productService.includes("rpc('get_public_product_variant_stock'") && productService.includes('has_variant_definitions:true') && productDetails.includes('setHasVariantDefinitions(Boolean(summaryError) || !stockSummary?.length || Boolean(stockSummary[0]?.has_variants)') && productDetails.includes('hasVariantDefinitions || variants.length > 0')],
  ['Public variant stock summary exposes aggregate availability without exposing inactive SKU rows', hoodieVariantMigration.includes('public read active variants for published products') && read('../supabase/migrations/20261224240000_public_variant_stock_summary.sql').includes('exists (') && read('../supabase/migrations/20261224240000_public_variant_stock_summary.sql').includes('filter (where pv.is_active)') && read('../supabase/migrations/20261224240000_public_variant_stock_summary.sql').includes('to anon, authenticated')],
  ['Public product detail offers size and colour selectors with live variant stock', productDetails.includes('Hoodie size') && productDetails.includes('Colour') && productDetails.includes('product-variants-live-') && productDetails.includes('selectedVariant.stock_quantity')],
  ['Cart keeps distinct hoodie variants separate and includes variant price', app.includes("const cartLineKey=(p:Product)=>p.id+'::'+(p.selected_variant_id||'base')") && app.includes('selected_variant_price??p.sale_price')],
  ['Cart enforces the same 20-unit per-variant, 30-line and 100-unit limits as checkout', app.includes('const limit=Math.min(20-lineCount,100-current.length,lineCount>0?20:uniqueLines<30?20:0)') && app.includes('disabled={qty>=20||items.length>=100}')],
  ['Checkout submits selected variant IDs and displays the selected variant label', checkout.includes('variant_id:p.selected_variant_id||null') && checkout.includes('p.selected_variant_label')],
  ['Create-order validates variant IDs and calculates prices from the trusted variant record', createOrderFunction.includes('admin.from("product_variants")') && createOrderFunction.includes('variant?.price??p.sale_price')],
  ['Customer order details preserve the hoodie SKU snapshot', customerOrders.includes('variant_sku') && customerOrders.includes("SKU '+i.variant_sku")],
  ['Hoodie variants with inventory or any historical order reference cannot be deleted and must be deactivated', variantHistoryMigration.includes('before delete on public.product_variants') && variantHistoryMigration.includes('movement.variant_id = old.id') && completedVariantHistoryMigration.includes('where item.variant_id = old.id') && !completedVariantHistoryMigration.includes('ord.status') && app.includes('update({is_active:false})')],
  ['Variant reservation release processes SKU movements in deterministic product and variant order', hoodieVariantMigration.includes('order by product_id, variant_id')],
  ['Variant stock changes are published for realtime storefront and admin refresh', hoodieVariantMigration.includes('alter publication supabase_realtime add table public.product_variants') && inventoryManager.includes("table: 'product_variants'")],
  ['Hoodie variants migration uses balanced PostgreSQL dollar-quoted blocks', (hoodieVariantMigration.match(/\$\$/g) || []).length > 0 && (hoodieVariantMigration.match(/\$\$/g) || []).length % 2 === 0 && !/^\$;$/m.test(hoodieVariantMigration) && !/^(?:do|as) \$(?!\$)/m.test(hoodieVariantMigration)],
);


checks.push(
  ['Seller pricing page publishes a four-day free trial, a $3 total two-month introduction and $28 monthly standard price', read('src/pages/Studio/StudioPreview.tsx').includes('4 days free') && read('src/pages/Studio/StudioPreview.tsx').includes('$3 total · 2 months') && read('src/pages/Studio/StudioPreview.tsx').includes('$28 / month')],
  ['Seller pricing page explains that trial activation follows seller approval, not ordinary signup', read('src/pages/Studio/StudioPreview.tsx').includes('only after MÉZORIA approves and activates your seller store')],
  ['Seller pricing page is available from the Website Studio route', app.includes('path="/website-builder/pricing"') && app.includes('<SellerPricingPage/>')],
);


checks.push(
  ['Seller workspace access is scoped to the signed-in member and requested store, rechecks route changes, and permits only active store lifecycle states', read('src/pages/Studio/SellerAccessGate.tsx').includes(".eq('user_id', user.id)") && read('src/pages/Studio/SellerAccessGate.tsx').includes('if (storeId && !ids.includes(storeId))') && read('src/pages/Studio/SellerAccessGate.tsx').includes("store.status === 'draft' || store.status === 'in_review' || store.status === 'published'") && read('src/pages/Studio/SellerAccessGate.tsx').includes('Suspended and archived stores cannot be opened.') && read('src/pages/Studio/SellerAccessGate.tsx').includes('}, [user, loading, storeId, allowedRoleKey]);') && read('src/pages/Studio/SellerAccessGate.tsx').includes("select('store_id, is_active, role')") && read('src/App.tsx').includes("<SellerAccessGate allowedRoles={['owner']}><SellerPaymentSettings/>") && read('src/App.tsx').includes("<SellerAccessGate allowedRoles={['owner','manager','designer']}><SellerStorefrontEditor/>") && /async function verify\(\) \{\s*if \(active\) \{ setChecking\(true\); setAllowed\(false\); setMessage\(''\); \}\s*if \(loading\) return;/.test(read('src/pages/Studio/SellerAccessGate.tsx'))],
  ['Seller analyst is limited to aggregate analytics and cannot open order, customer, purchasing or business screens', read('src/types/sellerAccess.ts').includes("analyst: ['store.read', 'catalog.read', 'analytics.read']") && read('src/App.tsx').includes("<SellerAccessGate allowedRoles={['owner','manager','analyst']}><SellerAnalytics/>") && read('src/App.tsx').includes("<SellerAccessGate allowedRoles={['owner','manager','support_readonly']}><SellerOrdersManager/>") && read('src/App.tsx').includes("<SellerAccessGate allowedRoles={['owner','manager']}><SellerCustomerCRM/>") && read('src/App.tsx').includes("<SellerAccessGate allowedRoles={['owner','manager']}><SellerBusinessManager/>")],
  ['Auth and contact flows do not expose raw provider or backend errors', app.includes('Sign-in failed. Check your details and try again.') && app.includes('Authentication is temporarily unavailable. Please try again.') && app.includes('Your message could not be sent. Please try again.') && !app.includes('result.error.message') && !app.includes('err?.message')],
  ['Admin access verification errors are safe and visible', admin.includes('Could not verify administrator access. Please refresh and try again.') && admin.includes("<Notice>{error||'Access denied. Admin role required.'}</Notice>") && !admin.includes('error instanceof Error?error.message')],
  ['Product gallery load, reorder, alt-text and removal failures are sanitized', app.includes('Gallery images could not be loaded. Please refresh and try again.') && app.includes('Gallery order could not be saved. Please try again.') && app.includes('Image description could not be saved. Please try again.') && app.includes('Gallery image could not be removed. Please try again.') && !app.includes('setMessage(error.message)')],
  ['Customer dashboard order, refund, notification and download failures use safe messages', app.includes('Dashboard information could not be loaded or updated. Please refresh and try again.') && app.includes('This order action could not be completed. Please refresh and try again.') && !app.includes('setErr(error.message)')],
  ['Admin product and CSV operations do not surface raw database errors', app.includes('Products could not be loaded. Please refresh and try again.') && app.includes('Product loaded, but its variants could not be loaded. Please refresh and try again.') && app.includes('CSV import failed. No product drafts were confirmed. Please try again.') && !app.includes('setMsg(c.error?.message') && !app.includes('setMsg(error.message')],
  ['Retired Whop and Printify endpoints cannot call external integrations', retiredIntegrations.length === 6 && retiredIntegrations.every((source) => source.includes('This integration has been retired.') && source.includes('status: 410') && !/WHOP_API_KEY|PRINTIFY_API_KEY|printify\.com|whop\.com/i.test(source))],
  ['Sensitive Edge Functions do not log raw exception objects', sensitiveEdgeFunctions.length === 20 && sensitiveEdgeFunctions.every((source) => !/console\.(error|warn)\([^;\n]*,\s*(?:error|e|cause|queryError|cleanupError)\s*\)/.test(source) && !source.includes('insertError.message'))],
  ['admin inventory adjustment rejects null movement type', enumInputGuards.includes('p_movement_type is null or p_movement_type not in')],
  ['seller and marketplace workflows reject null enum inputs', workflowInputGuards.includes('p_currency is null or p_currency not in') && workflowInputGuards.includes("p_segment is null or p_segment not in('all','new','repeat','vip')") && workflowInputGuards.includes("p_decision is null or p_decision not in('approve','reject','hide')") && workflowInputGuards.includes("p_decision is null or p_decision not in('approve','reject')") && workflowInputGuards.includes("p_status is null or p_status not in('ordered','cancelled')")],
  ['seller settings and marketplace licence inputs reject null enums', sellerSettingGuards.includes('p_category is null or p_category not in') && sellerSettingGuards.includes('p_business_type is null or p_business_type not in') && sellerSettingGuards.includes("p_discount_type is null or p_discount_type not in('percent','fixed')") && sellerSettingGuards.includes("p_currency is null or p_currency not in('PKR','USD')") && sellerSettingGuards.includes('p_wallet_provider is null or p_wallet_provider not in') && sellerSettingGuards.includes('p_fee_currency is null or p_fee_currency not in') && sellerSettingGuards.includes('p_licence_type is null or p_licence_type not in')],
);

let passed=0;
for (const [name, condition] of checks) {
  assert.ok(condition, name);
  passed++;
  console.log('PASS ' + name);
}
console.log('Application flow regression audit: ' + passed + '/' + checks.length + ' checks passed.');
