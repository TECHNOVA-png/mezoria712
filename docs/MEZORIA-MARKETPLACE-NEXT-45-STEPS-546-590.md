# MÉZORIA Marketplace — Next 45 Engineering Steps (546–590)

**Status:** implementation sequence / engineering specification. These are not claims that the features are already live.  
**Target branch:** `feature/mezoria-chatbot-panels-20261221`  
**Safety boundary:** no production migration, Edge Function deployment, Auth setting change, payout activation, paid infrastructure, merge, or public launch without explicit approval.

## Implementation progress — 25 December 2026

This section records code that exists on the feature branch; a checked item is not a production release claim.

- **Step 546 — partially completed:** confirmed the app's session hook was inline in `src/App.tsx`; the legacy `src/context/AuthContext.tsx` and `CartContext.tsx` files are empty on this branch. The new shared hook is extracted, but a full repository-wide import/dead-code trace is still required before removing either empty file.
- **Step 547 — implemented in the frontend:** added a typed `UserIdentity` contract with user ID, email, email-verification state and nullable profile-completion metadata.
- **Step 549 — not implemented:** a shared route-guard strategy has not yet been added. Existing admin checks remain local to the admin experience.
- **Step 550 — reinforced in code:** the identity contract explicitly marks profile metadata as display-only; it is not an authorization claim. Server-side role enforcement remains mandatory.
- **Step 551 — partially implemented:** session restore failures are represented as safe auth state; dedicated route-level expired-session UX and safe return-path handling remain open.
- Added `scripts/auth-identity-contract-audit.mjs` with 11 regression assertions and registered it in `audit:release`. CI verification for the newest commit is pending.

## Current baseline and blockers

- PR #2 is open, draft, and unmerged.
- The current Studio editor is a local browser demo. Its draft persistence is not account-backed.
- The repository's `src/context/AuthContext.tsx` and `CartContext.tsx` paths currently resolve to empty files on the branch. The app uses a Supabase client from `src/config/supabase`; confirm the real session/role implementation before relying on any assumed context.
- The paid Supabase test branch was not created. Do not create it until the user explicitly approves its hourly cost.
- Existing first-party MÉZORIA shop, Academy, affiliate and services must remain separate from seller-owned stores.

## 45-step execution sequence

### A. Foundation and access model
546. Inventory the actual auth/session implementation and remove duplicate or dead auth abstractions only after import tracing.
547. Define a typed `UserIdentity` contract: user ID, verified email, session state and profile completion.
548. Define server-authoritative role claims for customer, seller, store staff, theme creator, support and platform admin.
549. Add a single route-guard strategy for signed-in, seller, store-member and platform-admin routes.
550. Ensure UI role checks are treated as presentation only; every privileged action must be checked server-side.
551. Add session-expiry, revoked-session and unauthorized-state UX with safe return paths.
552. Add a seller capability matrix so plan limits and account status never become scattered UI booleans.

### B. Seller onboarding and store ownership
553. Design a seller application flow with business/display name, country, store category and contact verification.
554. Add draft, submitted, under-review, approved, rejected and suspended onboarding states.
555. Require explicit acceptance/version capture for seller terms before submission.
556. Define store ownership and membership invariants: one owner, scoped staff roles, auditable invitations.
557. Add invitation lifecycle with expiry, one-time acceptance and owner-controlled revocation.
558. Design seller verification review queue with reviewer, reason codes and audit history.
559. Block publishing and payouts for unapproved, suspended or incomplete seller accounts.

### C. Tenant-safe data architecture
560. Inspect the live schema and branch migrations to choose reuse versus isolated store-commerce tables.
561. Define tenant keys and ownership relationships for stores, pages, catalogues, customers, orders and media.
562. Write a threat-model checklist for cross-tenant reads, writes, storage paths, exports and background jobs.
563. Draft RLS policies for store owners and staff using membership records, not client-supplied store IDs.
564. Add negative test cases proving seller A cannot read or mutate seller B's records.
565. Define immutable audit events for ownership changes, staff changes, publishing and money movement.
566. Keep platform admin access explicit, narrow, logged and separate from ordinary seller roles.

### D. Storefront and visual builder
567. Define a versioned, allowlisted JSON component schema for storefront sections; never execute arbitrary uploaded theme JavaScript.
568. Specify page types: home, product, collection, about, contact, policy and custom landing page.
569. Define editor operations: add, remove, reorder, duplicate, edit settings and responsive visibility.
570. Add draft version history with restore points and clear autosave status.
571. Define preview tokens that are short-lived, scoped to one store and read-only.
572. Define publish snapshots so a failed edit cannot partially replace a live storefront.
573. Specify accessibility requirements for keyboard navigation, contrast, labels and reduced motion.

### E. Themes and creator marketplace
574. Define theme metadata, compatibility version, preview images, supported blocks and changelog.
575. Require proof of ownership/licensing and prohibit resale of third-party themes without redistribution rights.
576. Define submission, automated validation, human review, approval, rejection and takedown states.
577. Define theme purchase entitlements and licence scope (single store, multi-store or subscription) before checkout.
578. Define creator earnings ledger separately from affiliate commissions and seller sales balances.

### F. Commerce, fees and release readiness
579. Specify seller product types: physical, digital download, service and subscription, each with its own fulfilment rules.
580. Define store-level checkout boundaries so a buyer never unknowingly combines unrelated sellers into one payment.
581. Define fee calculation on the server with versioned fee schedules, transparent preview and no hidden deductions.
582. Define seller ledger entries as append-only; corrections use compensating entries, never silent edits.
583. Define payout eligibility, KYC, supported payout rails, reserves, refunds and dispute holds before enabling withdrawals.
584. Define store analytics events with tenant-scoped aggregation and privacy-safe retention.
585. Define abandoned-cart recovery as opt-in messaging with frequency caps and unsubscribe controls.
586. Define buyer-facing order status, digital delivery, refund request and seller support workflows.
587. Add migration dry-run, rollback plan and data-integrity checks for every tenant-schema release.
588. Add automated tests for tenant isolation, role escalation, price tampering, replayed checkout and duplicate webhooks.
589. Add a release checklist covering mobile/tablet/desktop, accessibility, performance, backups, monitoring and incident response.
590. Run staging acceptance with synthetic accounts and synthetic payments; only then request separate approval for production rollout.

## Product ideas that can make MÉZORIA distinctive

1. **AI Store Launch Assistant:** asks a few business questions and drafts store structure, product copy, navigation and brand palette; user reviews before publishing.
2. **One-click demo store:** let new sellers explore a fully populated sample store without creating real orders or payments.
3. **Creator profile + mini-store:** one public page for portfolio, services, digital products, courses and social links.
4. **Theme try-before-buy:** preview a theme with the seller's own sample products before purchase.
5. **Digital product protection:** expiring signed download links, download limits and purchase-linked access.
6. **Bundle builder:** combine templates, courses and services into a clearly priced package.
7. **Seller growth coach:** explain traffic, conversion, repeat buyers and product performance in plain language.
8. **Customer loyalty wallet:** points, store credits and referral rewards with transparent terms.
9. **Multilingual storefronts:** language-ready content with seller-reviewed translations.
10. **Local + global selling modes:** country-aware shipping, currency display and product availability; never imply unsupported payment rails.
11. **Service booking workspace:** briefs, milestones, files, revisions and approvals for service sellers.
12. **Learning-to-earning paths:** connect Academy lessons to portfolio projects, services and store launch tasks.
13. **Creator collab marketplace:** approved creators can offer photography, design, copywriting and store setup services.
14. **Trust centre:** verified seller indicators, clear refund policies, delivery estimates and report-a-store flow.
15. **MÉZORIA Launch Challenges:** guided 7-day store launch tasks, progress badges and optional community showcases.

## Release gates

- No live seller onboarding until identity, role enforcement, tenant RLS and storage isolation pass tests.
- No theme marketplace checkout until licence, entitlement, refund and creator-ledger rules are approved.
- No seller withdrawals until legal, tax, KYC and Pakistan-compatible payout-provider checks are complete.
- No production schema changes until a disposable test environment exists and the user explicitly approves any associated cost.
- No merge or deployment without separate explicit approval.
