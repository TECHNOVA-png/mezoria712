import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/types/sellerAccess.ts', import.meta.url), 'utf8');
const spec = readFileSync(new URL('../../docs/MEZORIA-SELLER-ACCESS-MATRIX.md', import.meta.url), 'utf8');
const gate = readFileSync(new URL('../src/pages/Studio/SellerAccessGate.tsx', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const catalogue = readFileSync(new URL('../src/pages/Studio/SellerCatalogueManager.tsx', import.meta.url), 'utf8');
const orders = readFileSync(new URL('../src/pages/Studio/SellerOrdersManager.tsx', import.meta.url), 'utf8');
const crm = readFileSync(new URL('../src/pages/Studio/SellerCustomerCRM.tsx', import.meta.url), 'utf8');
const business = readFileSync(new URL('../src/pages/Studio/SellerBusinessManager.tsx', import.meta.url), 'utf8');
const coupons = readFileSync(new URL('../src/pages/Studio/SellerCouponsManager.tsx', import.meta.url), 'utf8');
const storefront = readFileSync(new URL('../src/pages/Studio/SellerStorefrontEditor.tsx', import.meta.url), 'utf8');
const sellerPiiBoundary = readFileSync(new URL('../../supabase/migrations/20261229190000_seller_analyst_pii_boundaries.sql', import.meta.url), 'utf8');
const sellerFinanceBoundary = readFileSync(new URL('../../supabase/migrations/20261229200000_restrict_analyst_financial_balances.sql', import.meta.url), 'utf8');
const sellerPaymentStorageBoundary = readFileSync(new URL('../../supabase/migrations/20261229210000_restrict_seller_payment_proof_storage.sql', import.meta.url), 'utf8');

const checks = [
  ['owner role exists', /owner: \[/.test(source)],
  ['manager role exists', /manager: \[/.test(source)],
  ['catalog editor is scoped', /catalog_editor: \['store\.read', 'catalog\.read', 'catalog\.write', 'theme\.read'\]/.test(source)],
  ['designer cannot manage orders or billing', /designer: \['store\.read', 'theme\.read', 'theme\.apply'\]/.test(source)],
  ['analyst has aggregate-only reporting access', /analyst: \['store\.read', 'catalog\.read', 'analytics\.read'\]/.test(source)],
  ['support role is read-only', /support_readonly: \['store\.read', 'orders\.read'\]/.test(source)],
  ['inactive membership fails closed', /!membershipActive/.test(source)],
  ['suspended and archived stores fail closed', /ACTIVE_STORE_STATUSES/.test(source)],
  ['role capability map is not exposed mutably', /return \[\.\.\.ROLE_CAPABILITIES\[role\]\]/.test(source)],
  ['server authorization boundary is explicit', /must\s+never replace Supabase RLS or server-side checks/.test(source)],
  ['seller gate permits draft, review and published stores for active members', gate.includes("store.status === 'draft' || store.status === 'in_review' || store.status === 'published'")],
  ['seller gate blocks suspended and archived stores', gate.includes('Suspended and archived stores cannot be opened.')],
  ['seller gate rechecks when the requested store route changes', /\}, \[user, loading, storeId, allowedRoleKey\]\);/.test(gate)],
  ['seller gate fails closed immediately before rechecking auth or route changes', /async function verify\(\) \{\s*if \(active\) \{ setChecking\(true\); setAllowed\(false\); setMessage\(''\); \}\s*if \(loading\) return;/.test(gate)],
  ['seller gate fetches the active membership role and denies unauthorized route roles', gate.includes("select('store_id, is_active, role')") && gate.includes("allowedRoleKey.split('|').includes(selectedMembership?.role || '')") && gate.includes('Your seller role does not include permission to open this workspace.')],
  ['seller routes enforce owner-only billing and shipping permissions', app.includes("<SellerAccessGate allowedRoles={['owner']}><SellerPaymentSettings/>") && app.includes("<SellerAccessGate allowedRoles={['owner']}><SellerShippingSettings/>")],
  ['seller routes restrict products, orders, customers, analytics and storefront editor by role', app.includes("<SellerAccessGate allowedRoles={['owner','manager','catalog_editor']}><SellerCatalogueManager/>") && app.includes("<SellerAccessGate allowedRoles={['owner','manager','support_readonly']}><SellerOrdersManager/>") && app.includes("<SellerAccessGate allowedRoles={['owner','manager']}><SellerCustomerCRM/>") && app.includes("<SellerAccessGate allowedRoles={['owner','manager','analyst']}><SellerAnalytics/>") && app.includes("<SellerAccessGate allowedRoles={['owner','manager','designer']}><SellerStorefrontEditor/>")],
  ['catalogue editor can save but only owner and manager can publish', catalogue.includes("const canEdit=['owner','manager','catalog_editor'].includes(role)") && catalogue.includes("const canPublish=['owner','manager'].includes(role)")],
  ['support-only order access is read-only while owner and manager retain order actions', app.includes("allowedRoles={['owner','manager','support_readonly']}") && orders.includes("['owner','manager'].includes(role)")],
  ['customer CRM profile editing is limited to owner and manager', crm.includes("setCanManage(['owner','manager'].includes(membership.role))")],
  ['business manager is restricted to owner and manager roles', business.includes("!['owner','manager'].includes(m.role)")],
  ['coupon management is owner and manager only', coupons.includes("const canManage=['owner','manager'].includes(role)") && !coupons.includes('Analyst access is read-only.')],
  ['storefront publishing is restricted to the owner', storefront.includes("const canPublish=role==='owner'")],
  ['analyst and support roles are excluded from customer profiles and payment proofs', sellerPiiBoundary.includes("m.role in ('owner','manager','support_readonly')") && sellerPiiBoundary.includes("m.role in ('owner','manager')") && !sellerPiiBoundary.includes("'analyst'")],
  ['seller payout balances are restricted to owners and managers while analytics stays aggregate-only', sellerFinanceBoundary.includes("m.role in ('owner','manager')") && !sellerFinanceBoundary.includes("'analyst'")],
  ['private seller payment-proof storage is owner/manager-only apart from the buyer and admin', sellerPaymentStorageBoundary.includes("m.role in ('owner','manager')") && !sellerPaymentStorageBoundary.includes("'analyst'") && !sellerPaymentStorageBoundary.includes("'support_readonly'")],
  ['seller purchasing and domains are limited to the owner/manager boundary', app.includes("<SellerAccessGate allowedRoles={['owner']}><SellerDomainSettings/>") && app.includes("<SellerAccessGate allowedRoles={['owner','manager']}><SellerPurchasingManager/>")],
  ['matrix documents cross-tenant tests', /cross-store denial tests/.test(spec)],
];
for (const [name, passed] of checks) assert.equal(passed, true, 'Seller access contract audit failed: ' + name);
console.log('Seller access contract audit passed (' + checks.length + ' assertions).');
