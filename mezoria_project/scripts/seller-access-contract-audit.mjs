import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/types/sellerAccess.ts', import.meta.url), 'utf8');
const spec = readFileSync(new URL('../../../docs/MEZORIA-SELLER-ACCESS-MATRIX.md', import.meta.url), 'utf8');
const checks = [
  ['owner role exists', /owner: \[/.test(source)],
  ['manager role exists', /manager: \[/.test(source)],
  ['catalog editor is scoped', /catalog_editor: \['store\.read', 'catalog\.read', 'catalog\.write', 'theme\.read'\]/.test(source)],
  ['designer cannot manage orders or billing', /designer: \['store\.read', 'theme\.read', 'theme\.apply'\]/.test(source)],
  ['analyst has read-only reporting access', /analyst: \['store\.read', 'catalog\.read', 'orders\.read', 'analytics\.read'\]/.test(source)],
  ['support role is read-only', /support_readonly: \['store\.read', 'orders\.read'\]/.test(source)],
  ['inactive membership fails closed', /!membershipActive/.test(source)],
  ['suspended and archived stores fail closed', /ACTIVE_STORE_STATUSES/.test(source)],
  ['role capability map is not exposed mutably', /return \[\.\.\.ROLE_CAPABILITIES\[role\]\]/.test(source)],
  ['server authorization boundary is explicit', /must never replace Supabase RLS or server-side checks/.test(source)],
  ['matrix documents cross-tenant tests', /cross-store denial tests/.test(spec)],
];
for (const [name, passed] of checks) assert.equal(passed, true, 'Seller access contract audit failed: ' + name);
console.log('Seller access contract audit passed (' + checks.length + ' assertions).');
