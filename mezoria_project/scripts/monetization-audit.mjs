import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/config/monetization.ts', import.meta.url), 'utf8');
assert.match(source, /id: 'free'/);
assert.match(source, /id: 'creator'/);
assert.match(source, /monthlyVideoCredits: 0/);
assert.match(source, /monthlyPriceMinorUnits: null/);
assert.match(source, /AD_ALLOWED_PREFIXES/);
assert.match(source, /AD_BLOCKED_PREFIXES/);
assert.match(source, /!input.consentGranted/);
assert.match(source, /!MEZORIA_PLANS\[input.plan\]\.adSupported/);
assert.match(source, /'/ + 'checkout'/);
console.log('Monetization audit passed: free/paid plan entitlements and consent/sensitive-route ad safeguards are present.');
