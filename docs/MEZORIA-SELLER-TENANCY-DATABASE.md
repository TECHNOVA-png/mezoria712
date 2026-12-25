# MÉZORIA Seller Tenancy — Database Foundation

Status: staged migration only. This migration has NOT been applied to the production Supabase project.

## Tables introduced
- `seller_stores`: store identity, owner, canonical slug and lifecycle state.
- `seller_store_memberships`: unique store/user membership and scoped role.
- `seller_store_invitations`: pending/accepted/revoked/expired invitations; stores token hashes only.
- `seller_store_events`: constrained audit event vocabulary.

## Access boundary
- RLS is enabled on all four tables.
- Authenticated browser roles receive SELECT only. They receive no direct INSERT, UPDATE or DELETE grants.
- Store membership reads are scoped through a SECURITY DEFINER helper that checks the authenticated user against the membership table.
- Invitation rows are visible only to admins and the creating member of that store.
- Store events are admin-readable only.
- Service-role access is reserved for future reviewed transactional Edge Function/RPC workflows; it is never a browser credential.

## Not implemented by this migration
- Store creation RPC and owner-membership bootstrap.
- Invitation generation, email delivery, acceptance and revocation RPCs.
- Ownership transfer, store deletion, slug changes and status transition RPCs.
- Seller product/catalogue/order tables.
- Storefront publishing and custom domains.

## Mandatory preflight before any application
1. Confirm the production `private.is_admin()` helper signature and grants.
2. Apply to a disposable database with the exact production schema and roles.
3. Verify RLS using two unrelated authenticated users, an admin, anon and service role.
4. Test unique slug and pending invitation races under concurrent transactions.
5. Review SECURITY DEFINER ownership, search_path and execute grants.
6. Add transactional RPCs before enabling any seller write workflow.
7. Obtain explicit approval before applying to production.

This seller domain is separate from first-party MÉZORIA customer orders/payments, customer memberships and affiliate payouts.

## Atomic store creation workflow (staged)

Migration `20261225070000_create_seller_store_rpc.sql` adds
`public.create_seller_store(p_name, p_slug)`.

- The function accepts only a name and slug. It never accepts an owner/user ID.
- Caller identity is read from `auth.uid()`; anonymous calls are rejected.
- Name and slug are trimmed and validated server-side. Slugs are lowercased.
- One database function call creates the draft store, active owner membership and `store_created` event in the same transaction. Any failure rolls back all three writes.
- A slug collision is returned as a controlled unique-violation error.
- The function is SECURITY DEFINER with an empty search_path. Execute is revoked from PUBLIC/anon and granted only to authenticated.
- The browser still has no direct table write grants. Call through the authenticated Supabase client RPC; never use a service-role key in the browser.

The companion `npm run audit:seller-store-rpc` checks 16 static SQL contracts. These checks are not a substitute for PostgreSQL execution tests. Before production application, still verify function owner, schema/table privileges, RLS behavior, slug race behavior, and transaction rollback on a disposable database. No production migration or function deployment has been performed.

## Seller team invitations (staged)

Migration `20261225080000_seller_invitation_workflows.sql` adds create, accept and revoke RPCs. Active owners/managers can invite; only owners can invite managers. Invitation roles exclude owner and expiry is capped at seven days. Acceptance locks and consumes a pending invitation, requires the authenticated account email to match, and atomically creates membership plus an audit event. Replay and cross-email acceptance are rejected. Owners may revoke any pending invitation; managers may revoke only invitations they created for non-manager roles.

The trusted invite-delivery layer must generate a cryptographically random raw token, send it only to the invited email, hash it with SHA-256, and call these RPCs with the digest. Raw tokens must never be stored or logged. Browser roles cannot select the token-hash column. Acceptance requires a verified account email and an active store. Expired pending invitations are marked expired during acceptance and cleaned up when a replacement invite is created. Email delivery is not implemented here. The companion `npm run audit:seller-invitations` checks 19 static contracts. PostgreSQL execution/concurrency tests, verified-email policy, email delivery and disposable-database RLS tests remain mandatory before production use.
