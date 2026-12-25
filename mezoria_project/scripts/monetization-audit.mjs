import assert from 'node:assert/strict';
import { canShowMezoriaAd, MEZORIA_PLANS } from '../src/config/monetization.ts';

assert.equal(MEZORIA_PLANS.free.adSupported, true);
assert.equal(MEZORIA_PLANS.creator.adSupported, false);
assert.equal(MEZORIA_PLANS.free.monthlyPriceMinorUnits, null, 'Prices must remain unset until cost and market validation.');
assert.equal(canShowMezoriaAd({ pathname: '/blog/how-to-start', plan: 'free', consentGranted: true, placement: 'editorial-inline' }), true);
assert.equal(canShowMezoriaAd({ pathname: '/checkout', plan: 'free', consentGranted: true, placement: 'editorial-inline' }), false);
assert.equal(canShowMezoriaAd({ pathname: '/seller-dashboard/store-1', plan: 'free', consentGranted: true, placement: 'editorial-inline' }), false);
assert.equal(canShowMezoriaAd({ pathname: '/blog/post', plan: 'free', consentGranted: false, placement: 'editorial-inline' }), false);
assert.equal(canShowMezoriaAd({ pathname: '/blog/post', plan: 'creator', consentGranted: true, placement: 'editorial-inline' }), false);
console.log('Monetization audit passed: plan configuration and privacy-safe ad placement rules are present.');
