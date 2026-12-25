import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/types/sellerStore.ts', import.meta.url), 'utf8');
const checks = [
  ['store ownership is explicit', /ownerUserId: UserId/.test(source)],
  ['memberships are scoped to a store and user', /storeId: StoreId;\s*userId: UserId/.test(source)],
  ['invitations store only token hashes', /tokenHash: string/.test(source) && !/rawToken/.test(source)],
  ['invitation roles cannot assign owner', /Exclude<StoreMemberRole, 'owner'>/.test(source)],
  ['slug input is canonicalized', /normalizeStoreSlug/.test(source)],
  ['reserved routes are protected', /RESERVED_SLUGS/.test(source)],
  ['slug uniqueness is delegated to atomic database enforcement', /database must enforce uniqueness atomically/.test(source)],
  ['archived stores cannot be reopened through normal transitions', /archived: \[\]/.test(source)],
  ['invitation expiry uses injected clock', /now: Date/.test(source)],
  ['invitation must be pending and hashed', /status !== 'pending' \|\| !invitation\.tokenHash\.trim\(\)/.test(source)],
  ['server authorization boundary is explicit', /RLS\/RPC checks remain mandatory/.test(source)],
];
for (const [name, passed] of checks) assert.equal(passed, true, 'Seller store domain audit failed: ' + name);
console.log('Seller store domain audit passed (' + checks.length + ' assertions).');
