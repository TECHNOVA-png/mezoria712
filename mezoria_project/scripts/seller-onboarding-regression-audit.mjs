import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const onboarding = read('src/pages/Studio/SellerOnboardingPreview.tsx');
const app = read('src/App.tsx');
const studio = read('src/pages/Studio/StudioPreview.tsx');

const checks = [
  ['Seller onboarding preview has a dedicated route', /path="\/seller-onboarding-preview"/.test(app)],
  ['Seller workspace links to the onboarding preview', /to="\/seller-onboarding-preview"/.test(studio)],
  ['The preview clearly states it does not submit or save an application', /does not create an account, submit an application or save personal information/.test(onboarding)],
  ['Business name and store name have bounded input lengths', /businessName[\s\S]*?maxLength=\{70\}/.test(onboarding) && /storeName[\s\S]*?maxLength=\{60\}/.test(onboarding)],
  ['Country selection does not imply payout availability', /does not confirm payment, tax or payout availability/.test(onboarding)],
  ['Progress is exposed to assistive technology', /role="progressbar"[\s\S]*?aria-valuenow=/.test(onboarding)],
  ['Completion requires the preview acknowledgement', /disabled=\{!canContinue\}[\s\S]*?Finish preview/.test(onboarding)],
  ['The final action explicitly confirms no data was saved', /No application was submitted and no data was saved/.test(onboarding)],
];

let failures = 0;
for (const [name, passed] of checks) {
  try { assert.ok(passed, name); console.log('PASS ' + name); }
  catch { failures++; console.error('FAIL ' + name); }
}

const studioLanding = read('src/pages/Studio/StudioPreview.tsx');
const landingChecks = [
  ['Website Studio directs applicants to the seller application and offers an onboarding preview', studioLanding.includes('Create your own storefront') && studioLanding.includes('to="/seller-apply"') && studioLanding.includes('to="/seller-onboarding-preview"')],
  ['Website Studio does not claim seller access is active before approval', !studioLanding.includes('Store access: not activated')],
];
for (const [name, passed] of landingChecks) {
  try { assert.ok(passed, name); console.log('PASS ' + name); }
  catch { failures++; console.error('FAIL ' + name); }
}

if (failures) process.exit(1);
console.log('Seller onboarding regression audit: ' + checks.length + '/' + checks.length + ' checks passed.');
