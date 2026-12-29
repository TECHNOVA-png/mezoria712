# MÉZORIA Seller Access Matrix

**Status:** proposed domain contract for implementation and review. It is not a live authorization system. The TypeScript helper is a UI/domain convenience only; Supabase RLS and server-side authorization remain authoritative.

## Roles and capabilities
| Capability | Owner | Manager | Catalog editor | Designer | Analyst | Support (read-only) |
|---|---:|---:|---:|---:|---:|---:|
| Read store settings | Yes | Yes | Yes | Yes | Yes | Yes |
| Edit store settings / publish | Yes | Yes | No | No | No | No |
| Invite / revoke members | Yes | Invite only | No | No | No | No |
| Read / edit catalogue | Yes | Yes | Yes | No | Read | No |
| Read / apply themes | Yes | Yes | Read | Yes | No | No |
| Read / fulfil orders | Yes | Yes | No | No | Aggregate only | Read |
| Read customer details | Yes | Yes | No | No | No | No |
| Read analytics | Yes | Yes | No | No | Yes | No |
| Read billing | Yes | Yes | No | No | No | No |
| Manage billing | Yes | No | No | No | No | No |
| Read / request payouts | Yes | Read | No | No | No | No |
| Manage domains | Yes | No | No | No | No | No |

## Required authorization invariants
1. Every membership is scoped to one store and one authenticated user.
2. Membership must be active; pending, expired, revoked or suspended memberships grant no capability.
3. Suspended and archived stores deny ordinary member actions. A separate audited platform-operations process may exist later.
4. The owner cannot be removed by an ordinary member action. Ownership transfer requires re-authentication, explicit confirmation, audit evidence and a defined recovery path.
5. Invitations use single-use, hashed, expiring tokens and are accepted only by the intended verified account.
6. Support access is read-only, time-bounded, reason-coded and audited; no silent impersonation.
7. A browser-supplied store ID, role, owner ID or capability is never authoritative.
8. RLS policies must validate both the authenticated actor and active membership for the requested store.
9. Every mutation must re-check authorization in the server/RPC boundary at execution time.
10. Platform admin powers are separate from seller membership roles and must not be granted by adding a seller role to user-editable profile metadata.

## Cross-store denial tests
- User A cannot list, read, update or delete Store B records without active membership.
- Revoked member loses access immediately, including realtime subscriptions and signed preview links.
- A member of Store A cannot substitute Store B IDs in RPC arguments, URLs, storage paths or bulk actions.
- Designer cannot read customer PII, order/payment records, billing, payout destinations or member invitations.
- Analyst can read only explicitly approved aggregate/report fields, not customer addresses or payment proofs.
- Support read-only cannot mutate orders, products, themes, domains, billing or members.
- Suspended and archived store access is denied for all ordinary roles.
- Concurrent owner transfer/revocation cannot leave two active owners unless co-ownership is explicitly introduced and audited.

## Implementation boundary
`src/types/sellerAccess.ts` defines the proposed vocabulary and fail-closed helper for UI/domain consistency. It does not query Supabase, establish membership, or authorize an API call. Do not wire it as the only gate. Database schema, RLS policies, Edge Function/RPC checks and disposable-environment tests must be designed and reviewed before real seller access is enabled.
