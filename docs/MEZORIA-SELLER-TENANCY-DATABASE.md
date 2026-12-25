# MÉZORIA Seller Tenancy — Database Foundation

Status: staged migrations only. These migrations have NOT been applied to the production Supabase project.

## Tables introduced
- `seller_stores`: store identity, owner, canonical slug and lifecycle state.
- `seller_store_memberships`: unique store/user membership and scoped role.
- `seller_store_invitations`: pending/accepted/revoked/expired invitations; stores token hashes only.
- `seller_store_events`: constrained audit event vocabulary.

## Access boundary
- RLS is enabled on all four tables.
- Authenticated browser roles receive SELECT only. They receive no direct INSERT, UPDATE or DELETE grants.
- Store membership reads are scoped through a SECURITY DEFINER helper that checks the authenticated user against the membership table.
- Invitation rows are visible only to admins and the creating member of that store; the token-hash column is not selectable by authenticated users.
- Store events are admin-readable only.
- Service-role access is reserved for reviewed server workflows; it is never a browser credential.

## Atomic store creation (staged)
Migration `20261225070000_create_seller_store_rpc.sql` adds `create_seller_store(p_name, p_slug)`. It derives the owner from `auth.uid()` and atomically creates the draft store, active owner membership and `store_created` event. It has an empty search_path, rejects PUBLIC/anon execution and grants execute only to authenticated.

## Seller team invitations (staged)
Migration `20261225080000_seller_invitation_workflows.sql` adds create, accept and revoke RPCs. Active owners/managers can invite; only owners can invite managers. Invitation roles exclude owner and expiry is capped at seven days. Acceptance locks and consumes a pending invitation, requires a verified account email to match, and atomically creates membership plus an audit event. Owners may revoke any pending invitation; managers may revoke only invitations they created for non-manager roles.

The trusted invite-delivery layer must generate a cryptographically random raw token, send it only to the invited email, hash it with SHA-256, and call the RPC with the digest. Raw tokens must never be stored or logged. Email delivery is not implemented here.

## Team member administration (staged)
Migration `20261225090000_seller_team_member_admin.sql` adds:
- `change_seller_store_member_role(store_id, member_user_id, new_role)`: active canonical store owner only; accepts non-owner roles only; refuses self/owner changes; locks the store and membership rows; records old/new roles.
- `remove_seller_store_member(store_id, member_user_id)`: active canonical store owner only; refuses self/owner removal; locks rows and soft-deactivates the member rather than deleting history.
- The event constraint now includes `member_role_changed`; removal uses the existing `member_revoked` event.

Managers cannot change or remove memberships in this first secure release. Ownership transfer is deliberately separate and not implemented. The owner is determined from both `seller_stores.owner_user_id` and an active owner membership; client-supplied role claims are never trusted.

## Mandatory preflight before any application
1. Confirm production `private.is_admin()` helper signature and grants.
2. Apply to a disposable database with the exact production schema and roles.
3. Verify RLS using two unrelated authenticated users, an admin, anon and service role.
4. Test unique slug and pending invitation races under concurrent transactions.
5. Test role change/removal races, owner immutability, rollback and audit-event integrity.
6. Review SECURITY DEFINER ownership, search_path and execute grants.
7. Complete trusted invitation email delivery and verified-email policy.
8. Obtain explicit approval before applying to production.

This seller domain is separate from first-party MÉZORIA customer orders/payments, customer memberships and affiliate payouts. No seller catalogue, customer, order, theme publishing, subscription or payout ledger is enabled by these migrations.

## Seller store profile settings (staged)
Migration `20261225100000_seller_store_profile_settings.sql` adds `update_seller_store_profile(store_id, name, slug)`. The RPC derives the actor from `auth.uid()`, requires the canonical active store owner, rejects suspended/archived stores, validates the name and lowercase URL slug, locks the store row, and updates the timestamp. Unique slug collisions return a controlled error. A slug change records old/new values in the store event history. No direct browser table writes are enabled. The companion `npm run audit:seller-store-profile` checks 16 static SQL contracts.

Store theme, logo upload, custom domains, seller status review, and manager-scoped settings permissions remain separate work. The slug RPC does not create redirects or guarantee external search-engine continuity; that needs a separately designed redirect/history table before publishing.


## Seller store submission and admin review (staged)
Migration `20261225110000_seller_store_review_workflow.sql` adds an owner submission RPC and an admin review RPC. The active canonical owner may move a draft store to `in_review`. An authenticated administrator, checked server-side through `private.is_admin()`, may approve an in-review store to `published`, reject it back to `draft`, or suspend a currently published store. Review notes are capped at 500 characters, reviewer identity/time are stored, and each transition is written to the seller-store event log. No browser table writes are granted. This is a database workflow only; admin/seller UI, notification delivery, and runtime authorization tests remain outstanding.


## Seller dashboard route (staged frontend)
The `/seller-dashboard` page lists only stores for which the signed-in user has an active membership, using the existing RLS-protected membership and store reads. It calls the atomic store-creation RPC, the owner-only profile RPC, and the owner-only review-submission RPC; it does not write seller tables directly. The UI exposes submission only for draft owners and profile editing only for owners of non-suspended/non-archived stores. This is an initial onboarding/settings surface, not yet a complete seller console: catalogue, themes, orders, analytics, billing and payouts remain future modules. Run `npm run audit:seller-dashboard` and the full release audit after dependencies are installed; browser/RLS integration tests remain required.


## Admin seller management UI (staged frontend)
The admin dashboard now includes a seller-store review module. It reads seller stores and the seller event log through the admin RLS policies, filters by lifecycle status, and displays store/owner identifiers, review metadata and recent activity. Approve, reject and suspend actions call the server-authorized `review_seller_store` RPC; the browser does not update seller tables directly. Review notes are limited to 500 characters. The screen is mounted inside the existing admin route after its administrator role check. This UI depends on the staged seller migrations being applied in a test environment; it is not a claim that the feature is live in production.


## Persistent seller storefront builder (staged)
Migration `20261225120000_seller_storefront_builder.sql` adds a tenant-keyed configuration row with separate editable draft and last-published JSON snapshots. Browser roles have SELECT only; no direct insert/update/delete is granted. Active owner/manager/designer members can save bounded drafts through `save_seller_storefront_draft`; only the canonical active owner can publish, and only after the store itself is approved. The RPC validates configuration size, section count/types/text lengths and six-digit theme colours. Public/anonymous reads expose only a non-null published snapshot belonging to a store whose lifecycle status is `published`. Draft-save and publish actions are recorded in the seller event log. The frontend editor supports section add/remove/reorder, text editing, theme colours, preview, draft saving and explicit publish confirmation. Product collection sections remain placeholders until seller catalogue isolation is implemented. Custom domains, image uploads, navigation/page management, theme marketplace purchases and version rollback are not part of this release. Apply only in a disposable test database after the seller foundation and prior migrations; production remains unchanged.


## Tenant-isolated seller catalogue (staged)
Migration `20261225130000_seller_store_catalogue.sql` creates a separate `seller_store_products` domain; first-party `public.products`, orders and payment tables are not reused. Each product keeps editable `draft_data` and a separate `published_data` snapshot. Active owner/manager/catalog-editor members may save drafts through a validated RPC; only owner/manager may publish, and only after the store itself is approved. Public/anonymous reads require both a published product snapshot and a published store. Product title, slug, description, price, currency, type and optional inventory are validated server-side; browser table writes are revoked. The initial UI supports catalogue listing, draft create/edit and explicit publishing. It does not yet implement product image storage, variants, tax/shipping, checkout, digital file delivery, refunds, orders or payouts. The migrations remain staged and require disposable-database RLS and RPC integration tests before production approval.


## Public seller storefront rendering (staged)
The public route `/store/:slug` resolves only approved stores, reads the published storefront JSON snapshot and lists published seller product snapshots. Anonymous database grants are column-limited: store identity fields only, storefront `published_config` only, and product `published_data` only. Draft JSON and owner/creator identifiers are not granted to anonymous visitors. Signed-in visitors can also read public snapshots; store members retain their separate RLS-scoped draft access. A per-store unique index prevents duplicate published product URLs. This is a read-only storefront: checkout, cart, shipping, tax, digital delivery, refunds and seller payouts are not connected yet.
