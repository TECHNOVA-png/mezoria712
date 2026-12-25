# MÉZORIA Seller Tenancy — Domain Contract

Status: frontend/domain contract only. No seller records, invitations, slug reservations, or memberships are written to Supabase by this batch.

## Core records
- Store: explicit immutable identity, owner user ID, canonical slug, lifecycle status, timestamps.
- Membership: one store + one user + scoped role + active state.
- Invitation: store-scoped email and non-owner role, token hash only, lifecycle status, expiry, creator.

## Slug rules
- Normalize Unicode accents, whitespace and punctuation to lowercase hyphenated slugs.
- Reject reserved application routes and malformed slugs.
- The database must reserve slugs with a unique constraint and transactional operation. A frontend availability check is never authoritative.

## Store lifecycle
- draft → in_review or archived
- in_review → draft, published, suspended or archived
- published → suspended or archived
- suspended → in_review or archived
- archived → terminal

Publishing must be separately authorized and validated on the server. A UI transition helper does not publish a store.

## Invitation lifecycle
- pending → accepted, revoked or expired
- Tokens must be generated server-side, stored as hashes, single-use and time-limited.
- Invitation acceptance must re-check authenticated email, expiry, revocation, store state, role policy and membership uniqueness inside a transaction.
- Never permit an invitation to grant the owner role. Ownership transfer is a separate, audited workflow.

## Required persistence work (not implemented here)
1. Seller profile and store ownership tables with foreign keys.
2. Store membership table with unique store_id + user_id and a protected owner invariant.
3. Invitation table with unique token hash, expiry and state transition constraints.
4. Slug reservation table with case-insensitive unique slug and reserved-route exclusion.
5. RLS on every tenant-owned row; derive tenant scope from authenticated membership, never a client-supplied store ID alone.
6. Transactional RPCs for create-store, invite-member, accept-invite, revoke-member, reserve-slug and ownership-transfer.
7. Cross-tenant denial, replay, expiry, race and owner-removal tests.

## Safety boundary
These TypeScript shapes and audits are not access controls. No production migrations, Auth configuration, Edge Function deployment, billing, or payout changes are included. Do not repurpose MÉZORIA's first-party customer orders/payments or affiliate payout records for seller commerce.
