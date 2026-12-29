import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const page=readFileSync(new URL('../src/pages/Studio/SellerDashboard.tsx',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const checks=[
['seller page loads memberships from authenticated Supabase client',/from\('seller_store_memberships'\)/.test(page)],
['seller store reads are limited to active membership store IDs',/\.in\('id',ids\)/.test(page)],
['store creation uses atomic RPC',/rpc\('create_seller_store'/.test(page)],
['submission uses review RPC',/rpc\('submit_seller_store_for_review'/.test(page)],
['profile update uses owner RPC',/rpc\('update_seller_store_profile'/.test(page)],
['seller store status is displayed',/statusLabel\[store\.status\]/.test(page)],
['submission action appears only for draft owners',/store\.status==='draft'&&roles\[store\.id\]==='owner'/.test(page)],
['edit action excludes suspended and archived stores',/store\.status!=='suspended'&&store\.status!=='archived'/.test(page)],
['store name input is bounded',/maxLength=\{80\}/.test(page)],
['slug is canonicalized and validated',/slugify\(editSlug\)/.test(page)&&/pattern="\[a-z0-9\]/.test(page)],
['loading and empty states are present',/Loading your stores/.test(page)&&/You do not have a seller store yet/.test(page)],
['status feedback is announced accessibly',/aria-live="polite"/.test(page)],
['seller dashboard route is protected by the seller access gate',/path="\/seller-dashboard" element=\{<SellerAccessGate><SellerDashboard\/><\/SellerAccessGate>\}/.test(app)],
['seller dashboard page imported',/import \{ SellerDashboard \}/.test(app)]
];
for(const [name,ok] of checks) assert.equal(ok,true,'Seller dashboard audit failed: '+name);
const extraChecks = [
['store search is available',page.includes('storeSearch') && page.includes('Search stores')],
['status filtering is available',page.includes('statusFilter') && page.includes('All statuses')],
['store sorting is available',page.includes('storeSort') && page.includes('Name A–Z')],
['filtered store count is shown',page.includes('visibleStores.length} of {stores.length}')],
['no-match state can clear filters',page.includes('No stores match these filters') && page.includes("setStatusFilter('all')")],
['seller portfolio shows lifecycle totals',page.includes('storeCounts')&&page.includes('Your stores')&&page.includes('In review')&&page.includes('Published stores')]
];
for (const [name,ok] of extraChecks) assert.equal(ok,true,'Seller dashboard audit failed: '+name);
const navigationChecks = [
 ['seller notification inbox is imported and routed',app.includes("import { SellerStoreNotificationInbox }") && app.includes('path="/seller-dashboard/:storeId/notifications"')],
 ['seller workspace links to public storefront for published stores',page.includes('View public store') && page.includes('to={`/s/${store.slug}`}')],
 ['seller workspace exposes order notification inbox',page.includes('Order notifications</Link>') && page.includes('/notifications`')],
 ['seller workspace exposes custom work order management',page.includes('Custom work orders') && page.includes('/work-orders`')]
];
for (const [name,ok] of navigationChecks) assert.equal(ok,true,'Seller dashboard audit failed: '+name);
const usabilityChecks = [
 ['seller overview puts total orders at the top',page.includes('Total orders')&&page.includes('item.orders')],
 ['seller overview shows pending payments and verified sales revenue separately',page.includes('Pending payments')&&page.includes('pendingPayments')&&page.includes('Sales revenue · {currency}')],

 ['seller overview displays net profit separately for PKR and USD',page.includes('Net profit · {currency}')&&page.includes("(['PKR','USD'] as const)")&&page.includes('profit_complete')],
 ['incomplete product cost data never appears as a confirmed net profit',page.includes("!rows.length||!complete?'—'")&&page.includes('Cost data incomplete')],
 ['new store form is collapsed until the seller opens it',page.includes('<details className="glass-panel info-panel seller-create-store"')&&page.includes('Create a new store')],
 ['seller setup is explained in three short steps',page.includes('Seller setup guide')&&page.includes('Create your store')&&page.includes('Set up your shop')&&page.includes('Send for review')],
 ['store tools are grouped behind a clear expandable menu',page.includes('Manage this store')&&page.includes('seller-action-grid')],
 ['store tools are grouped by task instead of one long flat list',page.includes('Storefront & products')&&page.includes('Orders & customers')&&page.includes('Business & settings')],
 ['store order and verified-payment counts are visible in the store summary',page.includes('verifiedOrders')&&page.includes('paid / verified')],
];
for (const [name,ok] of usabilityChecks) assert.equal(ok,true,'Seller dashboard usability audit failed: '+name);

const sellerOrders=readFileSync(new URL('../src/pages/Studio/SellerOrdersManager.tsx',import.meta.url),'utf8');
const sellerCrm=readFileSync(new URL('../src/pages/Studio/SellerCustomerCRM.tsx',import.meta.url),'utf8');
const sellerCatalogue=readFileSync(new URL('../src/pages/Studio/SellerCatalogueManager.tsx',import.meta.url),'utf8');
const sellerPayments=readFileSync(new URL('../src/pages/Studio/SellerPaymentSettings.tsx',import.meta.url),'utf8');
const sellerShipping=readFileSync(new URL('../src/pages/Studio/SellerShippingSettings.tsx',import.meta.url),'utf8');
const sellerAnalytics=readFileSync(new URL('../src/pages/Studio/SellerAnalytics.tsx',import.meta.url),'utf8');
const sellerDomain=readFileSync(new URL('../src/pages/Studio/SellerDomainSettings.tsx',import.meta.url),'utf8');
const sellerCoupons=readFileSync(new URL('../src/pages/Studio/SellerCouponsManager.tsx',import.meta.url),'utf8');
const sellerPayout=readFileSync(new URL('../src/pages/Studio/SellerPayoutRequest.tsx',import.meta.url),'utf8');
const buyerOrders=readFileSync(new URL('../src/pages/Studio/BuyerSellerOrders.tsx',import.meta.url),'utf8');
const sellerPurchasing=readFileSync(new URL('../src/pages/Studio/SellerPurchasingManager.tsx',import.meta.url),'utf8');
const sellerWorkOrders=readFileSync(new URL('../src/pages/Studio/SellerWorkOrdersManager.tsx',import.meta.url),'utf8');
const sellerBuyerCheckout=readFileSync(new URL('../src/pages/Studio/SellerStoreBuyerCheckout.tsx',import.meta.url),'utf8');
const privacyChecks = [
 ['seller workspace does not expose raw backend errors in UI notices', !page.includes('error instanceof Error ? error.message') && page.includes('Could not load your seller stores. Please refresh and try again.') && page.includes('Store creation failed. Please check the details and try again.') && page.includes('Could not submit your store for review. Please try again.') && page.includes('Could not update your store profile. Please try again.')],
 ['seller order, refund, return and dispute screens use safe failure messages', !/cause instanceof Error\?cause\.message/.test(sellerOrders) && sellerOrders.includes('Orders could not be loaded. Please refresh and try again.') && sellerOrders.includes('Refund record could not be saved. Please try again.') && sellerOrders.includes('Return review failed. Please refresh and try again.') && sellerOrders.includes('Dispute response failed. Please try again.') && sellerOrders.includes('Fulfilment update failed. Please refresh and try again.')],
 ['seller customer CRM hides raw backend errors', !/cause instanceof Error\?cause\.message/.test(sellerCrm) && sellerCrm.includes('Customer records could not be loaded. Please refresh and try again.') && sellerCrm.includes('Customer profile could not be saved. Please try again.')],
];
for (const [name,ok] of privacyChecks) assert.equal(ok,true,'Seller dashboard audit failed: '+name);
const workspaceGuidanceChecks = [
 ['catalogue explains draft-to-publish and secure digital delivery readiness',sellerCatalogue.includes('Start with a draft')&&sellerCatalogue.includes('secure delivery is ready')],
 ['payment settings explain public account details and manual verification',sellerPayments.includes('Before enabling a payment method')&&sellerPayments.includes('Payment verification and seller payouts remain controlled')],
 ['shipping settings explain fee, threshold and country setup',sellerShipping.includes('Set up delivery in three steps')&&sellerShipping.includes('two-letter country codes')],
 ['orders explain verified-payment fulfilment and tracking',sellerOrders.includes('wait for MÉZORIA to verify payment')&&sellerOrders.includes('HTTPS courier tracking link')],
 ['CRM explains private customer records and legitimate export use',sellerCrm.includes('Customer records are private store data')&&sellerCrm.includes('legitimate business need')],
 ['analytics explains verified sales and currency separation',sellerAnalytics.includes('Revenue is based on verified payments')&&sellerAnalytics.includes('PKR and USD totals are never combined')],
 ['custom domain page warns against replacing existing DNS records',sellerDomain.includes('Do not remove existing MX, website or other DNS records')],
 ['coupon page explains campaign validity and deactivation',sellerCoupons.includes('validity window')&&sellerCoupons.includes('Deactivate a promotion')],
 ['payout request clearly states manual review and no automatic transfer',sellerPayout.includes('not a transfer or guarantee of approval')&&sellerPayout.includes('Never provide a PIN')],
 ['buyer order history explains payment review and shipping timeline',buyerOrders.includes('Payment proofs are reviewed manually')&&buyerOrders.includes('order timeline shows status changes')],
 ['purchasing page explains supplier-to-receiving workflow',sellerPurchasing.includes('save a supplier')&&sellerPurchasing.includes('record each delivery')],
 ['custom work orders explain measurement unit consistency and balances',sellerWorkOrders.includes('one measurement unit consistently')&&sellerWorkOrders.includes('remaining balance before completion')],
 ['seller checkout explains manual payment and proof review',sellerBuyerCheckout.includes('Payment is manual')&&sellerBuyerCheckout.includes('submit the receipt and transaction reference')]
];
for (const [name,ok] of workspaceGuidanceChecks) assert.equal(ok,true,'Seller workspace guidance audit failed: '+name);
console.log('Seller dashboard audit passed ('+(checks.length+extraChecks.length+privacyChecks.length)+' assertions).');
