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
['submission action appears only for unlocked draft owners',/store\.status==='draft'&&!store\.billing_locked&&roles\[store\.id\]==='owner'/.test(page)],
['edit action excludes suspended and archived stores',/store\.status!=='suspended'&&store\.status!=='archived'/.test(page)],
['store name input is bounded',/maxLength=\{80\}/.test(page)],
['slug is canonicalized and validated',/slugify\(editSlug\)/.test(page)&&/pattern="\[a-z0-9\]/.test(page)],
['loading and empty states are present',/Loading your stores/.test(page)&&/You do not have a seller store yet/.test(page)],
['status feedback is announced accessibly',/aria-live="polite"/.test(page)],
['seller dashboard route is registered',/path="\/seller-dashboard" element=\{<SellerDashboard\/>\}/.test(app)],
['seller dashboard page imported',/import \{ SellerDashboard \}/.test(app)],
['locked owners can still discover their own stores for billing recovery',page.includes("select('store_id,role,is_active,billing_paused')")&&page.includes(".or('is_active.eq.true,billing_paused.eq.true')")&&page.includes("billing_locked")&&page.includes('Subscription & billing')],
['locked store operations stay hidden while owner billing remains visible',page.includes('!store.billing_locked')&&page.includes("roles[store.id]==='owner'&&<p><Link className=\"small-button\" to={`/seller-dashboard/${store.id}/billing`}")],
];
for(const [name,ok] of checks) assert.equal(ok,true,'Seller dashboard audit failed: '+name);
const extraChecks = [
['store search is available',page.includes('storeSearch') && page.includes('Search stores')],
['status filtering is available',page.includes('statusFilter') && page.includes('All statuses')],
['store sorting is available',page.includes('storeSort') && page.includes('Name A–Z')],
['filtered store count is shown',page.includes('visibleStores.length} of {stores.length}')],
['no-match state can clear filters',page.includes('No stores match these filters') && page.includes("setStatusFilter('all')")],
['seller portfolio shows lifecycle totals',page.includes('storeCounts')&&page.includes('Total stores')&&page.includes('In review')&&page.includes('Published')]
];
for (const [name,ok] of extraChecks) assert.equal(ok,true,'Seller dashboard audit failed: '+name);
const navigationChecks = [
 ['seller notification inbox is imported and routed',app.includes("import { SellerStoreNotificationInbox }") && app.includes('path="/seller-dashboard/:storeId/notifications"')],
 ['seller workspace links to public storefront for published stores',page.includes('Open public storefront') && page.includes('to={`/s/${store.slug}`}')],
 ['seller workspace exposes order notification inbox',page.includes('Order notifications') && page.includes('/notifications`')],
 ['seller workspace exposes custom work order management',page.includes('Custom work orders') && page.includes('/work-orders`')]
];
for (const [name,ok] of navigationChecks) assert.equal(ok,true,'Seller dashboard audit failed: '+name);
const sellerOrders=readFileSync(new URL('../src/pages/Studio/SellerOrdersManager.tsx',import.meta.url),'utf8');
const sellerCrm=readFileSync(new URL('../src/pages/Studio/SellerCustomerCRM.tsx',import.meta.url),'utf8');
const privacyChecks = [
 ['seller workspace does not expose raw backend errors in UI notices', !page.includes('error instanceof Error ? error.message') && page.includes('Could not load your seller stores. Please refresh and try again.') && page.includes('Store creation failed. Please check the details and try again.') && page.includes('Could not submit your store for review. Please try again.') && page.includes('Could not update your store profile. Please try again.')],
 ['seller order, refund, return and dispute screens use safe failure messages', !/cause instanceof Error\?cause\.message/.test(sellerOrders) && sellerOrders.includes('Orders could not be loaded. Please refresh and try again.') && sellerOrders.includes('Refund record could not be saved. Please try again.') && sellerOrders.includes('Return review failed. Please refresh and try again.') && sellerOrders.includes('Dispute response failed. Please try again.') && sellerOrders.includes('Fulfilment update failed. Please refresh and try again.')],
 ['seller customer CRM hides raw backend errors', !/cause instanceof Error\?cause\.message/.test(sellerCrm) && sellerCrm.includes('Customer records could not be loaded. Please refresh and try again.') && sellerCrm.includes('Customer profile could not be saved. Please try again.')],
];
for (const [name,ok] of privacyChecks) assert.equal(ok,true,'Seller dashboard audit failed: '+name);
console.log('Seller dashboard audit passed ('+(checks.length+extraChecks.length+privacyChecks.length)+' assertions).');
