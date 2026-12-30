import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const page = read('../src/pages/Studio/SellerSubscriptionBilling.tsx');
const pricing = read('../src/pages/Studio/StudioPreview.tsx');
const app = read('../src/App.tsx');
const dashboard = read('../src/pages/Studio/SellerDashboard.tsx');
const gate = read('../src/pages/Studio/SellerAccessGate.tsx');
const admin = read('../src/pages/Admin/AdminSellerSubscriptionReview.tsx');
const lifecycle = read('../../supabase/migrations/20261230110000_seller_store_subscription_lifecycle.sql');
const ownerAccess = read('../../supabase/migrations/20261230113100_seller_subscription_owner_billing_access.sql');
const recovery = read('../../supabase/migrations/20261230116000_seller_owner_billing_recovery_access.sql');
const ownerRecovery = read('../../supabase/migrations/20261230116000_seller_owner_billing_recovery_access.sql');
const pkr = read('../../supabase/migrations/20261230115000_seller_subscription_pkr_payment_proofs.sql');
const configuredMethods = read('../../supabase/migrations/20261230120000_enforce_configured_seller_subscription_payment_methods.sql');
const walletCurrency = read('../../supabase/migrations/20261230123000_require_pkr_for_wallet_subscription_payments.sql');
const currencySettingsAccess = read('../../supabase/migrations/20261230124000_public_currency_settings_for_checkout.sql');
const decisionGuard = read('../../supabase/migrations/20261230118000_require_explicit_subscription_review_decision.sql');
const latePayment = read('../../supabase/migrations/20261230121000_roll_subscription_period_forward_on_late_payment.sql');
const rejectionReason = read('../../supabase/migrations/20261230125000_require_subscription_rejection_reason.sql');
const storeCreationGuard = read('../../supabase/migrations/20261230117000_block_new_store_when_existing_subscription_locked.sql');
const checks = [
  ['subscription billing route is registered', app.includes('path="/seller-dashboard/:storeId/billing"') && app.includes('<SellerSubscriptionBilling/>')],
  ['billing data is loaded through owner-verified RPC', page.includes("rpc('get_seller_store_subscription'") && page.includes('Only its owner can access subscription billing')],
  ['billing access errors leave the loading state and show a recoverable message', page.includes('We could not load this store’s billing details.') && page.includes('if (active) { setLoadedStoreId(storeId); setLoading(false); }') && page.includes("setMessage('Billing is temporarily unavailable. Please refresh or contact MÉZORIA support.'); setLoadedStoreId(storeId); setLoading(false);")],
  ['owner billing remains accessible when store operations are locked', ownerAccess.includes('sub.owner_user_id = (select auth.uid())') && gate.includes('Open subscription billing')],
  ['owner dashboard exposes billing even when store operations are paused', dashboard.includes('Subscription & billing') && dashboard.includes(".or('is_active.eq.true,billing_paused.eq.true')") && dashboard.includes('store.billing_locked')],
  ['locked store and paused owner membership remain visible only to their subscription owner', recovery.includes('Owners read paused billing memberships') && recovery.includes('user_id = (select auth.uid())') && recovery.includes('Owners read billing-locked stores') && recovery.includes('sub.owner_user_id = (select auth.uid())')],
  ['seller self-service dashboard stays reachable for paused owners while store tools remain gated', app.includes('path="/seller-dashboard" element={<SellerDashboard/>}') && !app.includes('path="/seller-dashboard" element={<SellerAccessGate><SellerDashboard/></SellerAccessGate>}') && dashboard.includes('!store.billing_locked')],
  ['locked store owner can still discover billing without restoring store operations', dashboard.includes("select('store_id,role,is_active,billing_paused')") && dashboard.includes(".or('is_active.eq.true,billing_paused.eq.true')") && dashboard.includes("memberships.filter(row => row.is_active && ['owner','manager'].includes(row.role))") && dashboard.includes('billing_locked') && ownerRecovery.includes('billing_paused = true') && ownerRecovery.includes('sub.owner_user_id = (select auth.uid())') && ownerRecovery.includes('billing_locked = true') && ownerRecovery.includes('Owners read billing-locked stores')],
  ['locked store staff do not gain owner billing visibility', ownerRecovery.includes('user_id = (select auth.uid())') && ownerRecovery.includes('sub.owner_user_id = (select auth.uid())') && dashboard.includes('!store.billing_locked') && dashboard.includes('Subscription & billing')],
  ['overdue subscription blocks creating another store until payment is resolved', storeCreationGuard.includes('s.owner_user_id = v_user_id and s.billing_locked = true') && storeCreationGuard.includes('Resolve the overdue subscription on your existing store before creating another store') && dashboard.includes('stores.some(store=>store.billing_locked)')],
  ['admin has a dedicated private subscription payment review queue', admin.includes("from('seller_store_subscription_payment_proofs')") && admin.includes("rpc('admin_review_seller_store_subscription_payment'") && admin.includes('createSignedUrl') && admin.includes('Open private payment proof') && app.includes('<AdminSellerSubscriptionReview/>') && app.includes("['subscriptions','Subscription billing']")],
  ['pricing clearly states four free days, $3 for two months, then $28 monthly', page.includes('4 days free, then $3 for the following 2 months, then $28 per month') && lifecycle.includes("intro_price numeric(12,2) not null default 3") && lifecycle.includes('intro_months integer not null default 2') && lifecycle.includes('monthly_price numeric(12,2) not null default 28')],
  ['public seller pricing page matches the live $3 introductory subscription and $28 monthly rate', pricing.includes('<strong>$3</strong>') && pricing.includes('<strong>$3 total · 2 months</strong>') && pricing.includes('Then $28/month') && !pricing.includes('<strong>$6</strong>') && pricing.includes('invoice appears in Subscription & billing')],
  ['trial starts only after store approval', lifecycle.includes('start_seller_store_trial_after_approval') && lifecycle.includes("new.status = 'published' and old.status <> 'published'")],
  ['payment requires private proof upload and manual review', page.includes("storage.from('seller-subscription-proofs').upload") && page.includes("rpc('submit_seller_store_subscription_proof'") && page.includes('manual verification')],
  ['payment proof submission selects the actual open or rejected invoice', page.includes("data?.invoices.find(item => item.status === 'open' || item.status === 'rejected')") && !page.includes('invoiceId')],
  ['seller can read the admin rejection reason for a declined subscription proof', page.includes('proofs: (result.proofs || []) as SubscriptionProof[]') && page.includes('Payment proof rejected:') && page.includes('?.review_note')],
  ['seller billing shows only configured platform payment methods and safe destination instructions', page.includes("eq('key', 'payment_settings')") && page.includes('paymentSettings.jazzcash_enabled') && page.includes('paymentSettings.easypaisa_enabled') && page.includes('paymentSettings.bank_enabled') && page.includes('paymentSettings.payoneer_enabled') && page.includes("pay.bank_enabled === true && typeof pay.bank_instructions === 'string' && Boolean(pay.bank_instructions.trim())") && page.includes("pay.payoneer_enabled === true && typeof pay.payoneer_instructions === 'string' && Boolean(pay.payoneer_instructions.trim())") && page.includes('Payment instructions for this method are not configured') && page.includes('contact MÉZORIA support')],
  ['proof uploads are restricted to image and PDF files up to 10 MB', page.includes('10 * 1024 * 1024') && lifecycle.includes("'seller-subscription-proofs','seller-subscription-proofs',false,10485760")],
  ['payment proof RPC validates the invoice owner and exact invoice amount', pkr.includes('Only the store owner can submit subscription payment') && pkr.includes('round(p_amount / v_rate,2) <> v_invoice.amount')],
  ['payment proof RPC rejects null and disabled payment methods server-side', configuredMethods.includes('p_payment_method is null or not (') && configuredMethods.includes("p_payment_method = 'jazzcash'") && configuredMethods.includes("p_payment_method = 'easypaisa'") && configuredMethods.includes("p_payment_method = 'bank_transfer'") && configuredMethods.includes("p_payment_method = 'payoneer'")],
  ['JazzCash and Easypaisa subscription payments are PKR-only in UI and database', walletCurrency.includes("p_payment_method in ('jazzcash','easypaisa') and v_currency <> 'PKR'") && walletCurrency.includes("check (payment_method not in ('jazzcash','easypaisa') or currency = 'PKR')") && page.includes("if (nextMethod === 'jazzcash' || nextMethod === 'easypaisa') setCurrency('PKR')") && page.includes("disabled={method === 'jazzcash' || method === 'easypaisa'}")],
  ['PKR conversion rate is validated and snapshotted by the server', pkr.includes('usd_to_pkr_rate_snapshot') && pkr.includes("where ss.key = 'currency_settings'") && pkr.includes('round(p_amount / v_rate,2)')],
  ['non-secret currency settings are readable by checkout and seller billing', currencySettingsAccess.includes('Public read currency settings') && currencySettingsAccess.includes("using (key = 'currency_settings')")],
  ['store access is restored only after admin approval', lifecycle.includes("if v_actor is null or not (select private.is_admin())") && lifecycle.includes("set billing_locked = false") && lifecycle.includes("set is_active = true,billing_paused = false")],
  ['subscription payment review rejects null or unknown decisions', decisionGuard.includes("p_decision is null or p_decision not in ('approve','reject')")],
  ['late payment approval grants the full paid period from approval time', latePayment.includes('v_paid_period_start := greatest(v_invoice.period_start,v_reviewed_at)') && latePayment.includes('v_paid_period_end := v_paid_period_start + case') && latePayment.includes('current_period_end = v_paid_period_end')],
  ['subscription payment rejection requires a seller-facing reason', rejectionReason.includes("p_decision = 'reject' and char_length(btrim(coalesce(p_note,''))) < 3")],
  ['no automatic charge is claimed or initiated', page.includes('No automatic charge will be made.') && lifecycle.includes('Payments are manual and require admin verification')],
  ['subscription billing proof is never made public', lifecycle.includes("'seller-subscription-proofs','seller-subscription-proofs',false") && lifecycle.includes('Admins manage seller subscription proofs')],
];
for (const [name, ok] of checks) assert.equal(ok, true, 'Seller subscription billing audit failed: ' + name);
console.log('Seller subscription billing audit passed (' + checks.length + ' checks).');
