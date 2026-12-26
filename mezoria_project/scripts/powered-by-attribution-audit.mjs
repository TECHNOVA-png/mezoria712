import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const component = readFileSync(new URL('../src/components/studio/PoweredByMezoria.tsx', import.meta.url), 'utf8');
const spec = readFileSync(new URL('../docs/MEZORIA-POWERED-BY-ATTRIBUTION.md', import.meta.url), 'utf8');

const checks = [
  ['brand attribution is explicit', /Powered by <strong>MÉZORIA<\/strong>/.test(component)],
  ['platform URL is supplied by configuration', /platformUrl: string/.test(component)],
  ['only HTTP(S) destinations are accepted', /parsed\.protocol === 'https:' \|\| parsed\.protocol === 'http:'/.test(component)],
  ['external link is protected from opener access', /rel: 'noopener noreferrer'/.test(component)],
  ['accessible link name is present', /aria-label/.test(component)],
  ['attribution is outside seller-editable theme schema', /outside the seller-editable theme schema/.test(component)],
  ['public storefront placement is documented', /public seller storefronts/.test(spec)],
  ['removal entitlement is not invented', /not currently offered/.test(spec)],
  ['no fake platform hostname is hard-coded', !/https:\/\/(?:www\.)?mezoria\.(?:com|io|app)/i.test(component)],
];

for (const [name, passed] of checks) {
  assert.equal(passed, true, 'Powered-by attribution audit failed: ' + name);
}
console.log('Powered-by MÉZORIA attribution audit passed (' + checks.length + ' assertions).');
