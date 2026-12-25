import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const providerPath = resolve(root, 'src/lib/payments/paymentProvider.ts');
const docsPath = resolve(root, '../../PAYMENT_CHECKOUT_ARCHITECTURE.md');
const source = readFileSync(providerPath, 'utf8');
const docs = readFileSync(docsPath, 'utf8');
const ownershipDocs = readFileSync(resolve(root, '../../PAYMENT_ACCOUNT_OWNERSHIP_AND_ONBOARDING.md'), 'utf8');

const checks = [
  ['provider-neutral contracts exist', source.includes('export interface PaymentProviderAdapter')],
  ['Safepay is first candidate but not live', /id: 'safepay',[\s\S]*?availability: 'awaiting_merchant_approval'/.test(source)],
  ['PayFast is listed as secondary candidate', /id: 'payfast'/.test(source)],
  ['manual bank proof remains pending until review', source.includes('Payment stays pending until a trusted reviewer verifies it.')],
  ['webhook verification is part of adapter contract', source.includes('verifyWebhook(')],
  ['idempotency key is required', source.includes('idempotencyKey')],
  ['HTTPS return URLs are validated', source.includes('Checkout return URLs must use HTTPS.')],
  ['card data is not stored by the app', docs.includes('MÉZORIA never stores PAN, CVV or OTP.')],
  ['provider secrets remain server-side', docs.includes('API secrets only in Supabase Edge Function secrets or a server-side secret manager.')],
  ['seller funds are distinguished from platform revenue', docs.includes('Seller\'s remaining balance')],
  ['live integration is not falsely claimed', docs.includes('No real merchant credentials, API calls, webhook handlers or live charges have been added.')],
  ['interim parent or guardian account ownership is represented honestly', ownershipDocs.includes('Never label a parent/guardian\'s account as the founder\'s own account.')],
  ['provider age and guardian terms must be checked', ownershipDocs.includes('confirm its current written terms for account holder age, parent/guardian involvement')],
  ['migration reconciles old transactions before cutover', ownershipDocs.includes('Reconcile all old orders, pending proofs, refunds, disputes, fees and settlements')],
  ['payment credentials stay out of source code', ownershipDocs.includes('Never commit secrets to Git or expose them to browser code.')]
];
let failed = false;
for (const [name, ok] of checks) {
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'} ${name}\n`);
  if (!ok) failed = true;
}
if (failed) process.exitCode = 1;
else process.stdout.write(`Payment architecture audit passed: ${checks.length} checks.\n`);
