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
