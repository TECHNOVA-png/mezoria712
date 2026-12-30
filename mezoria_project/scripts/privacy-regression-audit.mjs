import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const consent = read('src/components/privacy/CookieConsent.tsx');
const customer = read('src/pages/Privacy/PrivacyRequestPage.tsx');
const admin = read('src/pages/Admin/AdminPrivacyRequests.tsx');
const migration = read('../supabase/migrations/20261224300000_privacy_request_audit_and_verified_deletion.sql');
const outboxMigration = read('../supabase/migrations/20261224310000_privacy_notification_outbox.sql');
const browserSmoke = read('scripts/browser-smoke.mjs');
const outboxTable = outboxMigration.match(/create table if not exists public\.privacy_notification_outbox \(([\s\S]*?)\n\);/)?.[1] || '';
const sdkInventory = read('../docs/privacy-third-party-inventory.md');
const retention = read('../docs/privacy-retention-operations.md');
const publicCurrencySettings = read('../supabase/migrations/20261230105605_public_currency_settings_for_checkout.sql');
const privatePaymentSettings = read('../supabase/migrations/20261230105720_restrict_public_site_settings.sql');
const retiredIntegrations = [
  read('../supabase/functions/whop-webhook/index.ts'),
  read('../supabase/functions/whop-checkout/index.ts'),
  read('../supabase/functions/whop-catalog-sync/index.ts'),
  read('../supabase/functions/whop-product-sync/index.ts'),
  read('../supabase/functions/printify-admin/index.ts'),
  read('../supabase/functions/printify-connection-test/index.ts'),
];

const checks = [
  ['Consent records accepted, rejected, customized and withdrawn choices', ['accepted','rejected','customized','withdrawn'].every(value => consent.includes("'" + value + "'"))],
  ['Only non-secret currency and brand settings are public; payment destinations are restricted to seller owners and admins', publicCurrencySettings.includes("key = 'currency_settings'") && privatePaymentSettings.includes("key = any (array['brand_settings','homepage_settings']::text[])") && privatePaymentSettings.includes("key = 'payment_settings'") && privatePaymentSettings.includes('to authenticated') && privatePaymentSettings.includes('seller_store_subscriptions') && !/create policy[\s\S]*?key = 'payment_settings'[\s\S]*?to anon/i.test(privatePaymentSettings)],
  ['Unused Whop and Printify Edge Functions are retired 410 stubs with no secret or network access', retiredIntegrations.length === 6 && retiredIntegrations.every(source => source.includes('status: 410') && source.includes('integration has been retired') && !source.includes('Deno.env.get') && !source.includes('createClient') && !source.includes('fetch('))],
  ['Consent history is bounded to the latest 20 browser records', /slice\(0,20\)/.test(consent)],
  ['Consent dialog has an accessible name, description and modal semantics', /role="dialog"/.test(consent) && /aria-modal="true"/.test(consent) && /aria-labelledby/.test(consent) && /aria-describedby/.test(consent)],
  ['Consent dialog traps keyboard tab navigation and restores focus', /event\.key !== 'Tab'/.test(consent) && /triggerRef\.current\?\.focus/.test(consent)],
  ['Consent choices synchronize across browser tabs', /addEventListener\('storage'/.test(consent)],
  ['Customer export verifies the active authenticated user', /supabase\.auth\.getUser\(\)/.test(customer) && /authData\.user\.id!==user\.id/.test(customer)],
  ['Customer export scopes profile, orders, downloads and requests to the signed-in user', ['profiles','orders','downloads','privacy_requests'].every(table => customer.includes("from('" + table + "')")) && /eq\('user_id',user\.id\)/.test(customer)],
  ['Customer export excludes raw payment webhook payloads and private proof files', /raw_event|payment_webhook_payloads/.test(customer) && /private_payment_proof_files/.test(customer) && !/select\('\*'\)/.test(customer)],
  ['Privacy event history is queried only for the customer request IDs', /privacy_request_events/.test(customer) && /in\('request_id',requests\.map/.test(customer)],
  ['Deletion requests cannot be marked fulfilled before identity verification', /identity_verified_at is null/.test(migration) && /Identity verification is required/.test(migration) && /!row\.identity_verified_at/.test(admin)],
  ['Privacy event audit excludes request narratives and admin note contents', /Append-only status and handling event history/.test(migration) && /event_type/.test(migration) && !/details text.*privacy_request_events/.test(migration)],
  ['Admin privacy queue subscribes to new request events', /postgres_changes/.test(admin) && /event:'INSERT'/.test(admin)],
  ['Third-party inventory explicitly blocks unconsented analytics and marketing SDK loading', /only after the corresponding consent category is granted/.test(sdkInventory) && /Rejecting optional cookies/.test(sdkInventory)],
  ['Retention documentation prohibits unapproved automatic financial-record purges', /No automatic account or financial-record purge is enabled/.test(retention)],
  ['Privacy notification outbox stores bounded minimal payload metadata only', /payload jsonb not null default '\{\}'::jsonb check \(octet_length\(payload::text\) <= 2048\)/i.test(outboxTable) && /jsonb_build_object\('request_type', new\.request_type, 'status', new\.status\)/.test(outboxMigration) && !/proof_path|identity_evidence|email_address/i.test(outboxTable)],
  ['Notification outbox is protected by RLS and admin-only reads', /enable row level security/.test(outboxMigration) && /private\.is_admin\(\)/.test(outboxMigration)],
  ['Notification delivery is deferred until an approved provider worker exists', /delivery remains disabled until an approved provider worker is configured/.test(outboxMigration)],
  ['Admin privacy console displays notification queue state', /privacy_notification_outbox/.test(admin) && /delivery_status/.test(admin)],
  ['Browser smoke dismisses consent before responsive menu tests and preloads consent for keyboard tests', /await dismissCookieConsent\(page\)/.test(browserSmoke) && /localStorage\.setItem\('mezoria_cookie_preferences_v1'/.test(browserSmoke)],
  ['Browser smoke tests reject, customize, history and withdrawal flows', ['Reject optional','Save choices','Consent history','Withdraw optional consent'].every(value => browserSmoke.includes(value))]
];

let passed = 0;
for (const [label, ok] of checks) {
  if (!ok) {
    console.error('FAIL', label);
    process.exitCode = 1;
  } else {
    passed += 1;
    console.log('PASS', label);
  }
}
console.log(`Privacy regression audit: ${passed}/${checks.length} passed`);
assert.equal(passed, checks.length, 'Privacy regression audit failed');
