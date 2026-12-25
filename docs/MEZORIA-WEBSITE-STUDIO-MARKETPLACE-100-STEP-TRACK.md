# MÉZORIA Website Studio + Marketplace — 100-Step Delivery Track

Status: staged delivery plan plus initial frontend previews. This document does not claim seller tenancy, theme sales, store publishing, billing or payouts are live.

Branch: `feature/mezoria-chatbot-panels-20261221`
PR #2 remains draft/open. Production database and payment services are unchanged.

## Current implementation checkpoint

- `/website-builder`: Website Studio introduction.
- `/seller-studio`: seller workspace preview, no live balance or store mutations.
- `/themes`: interactive theme concept gallery with category filters and selected concept details.
- Navigation and footer expose Website Studio and Theme Market.
- Theme cards are concept-only; there are no downloads, purchases or creator payouts.
- Store registration, editor persistence, custom domains, billing and payouts are not implemented.
- Latest GitHub Actions query has not returned workflow runs; local build and browser checks remain pending.

## 100-step delivery track

### Product & discovery

1. Confirm merchant personas and launch countries.
2. Separate first-party MÉZORIA commerce from third-party merchant commerce.
3. Define merchant onboarding eligibility and verification evidence.
4. Define store lifecycle states and transition permissions.
5. Define seller, owner, manager, designer and support roles.
6. Define plan entitlements independently from subscription prices.
7. Define usage limits for stores, products, pages, staff and media.
8. Define no-money preview mode that cannot create payable transactions.
9. Define launch success metrics with data minimisation.
10. Write acceptance criteria for the first merchant release.

### Identity & tenancy

11. Design seller profiles linked to Supabase Auth, not user metadata.
12. Design store ownership records and immutable ownership history.
13. Design store membership and role assignment records.
14. Design invitations with hashed, expiring, single-use tokens.
15. Design store slug reservations and collision-safe allocation.
16. Design tenant-scoped audit events with actor and target.
17. Design membership revocation and owner-transfer safeguards.
18. Prohibit support impersonation by default and define audited exception policy.
19. Write cross-tenant read/write denial tests.
20. Define account closure and store transfer handling.

### Store operations

21. Design store settings for name, locale, currency and contact channels.
22. Design store status workflow: draft, review, published, suspended, archived.
23. Design store profile and public metadata.
24. Design tenant-scoped product catalogue records.
25. Design product variants and per-store SKU uniqueness.
26. Design collections and merchandising order.
27. Design inventory movements as append-only events.
28. Design customer records with store-scoped identity boundaries.
29. Design store orders and immutable order-item snapshots.
30. Design order status and fulfilment transition rules.

### Theme marketplace

31. Define a versioned allowlisted theme component schema.
32. Define a safe section registry with approved component types only.
33. Define theme metadata, author, version and compatibility fields.
34. Define responsive breakpoint and preview rules.
35. Define theme asset manifest and MIME/size limits.
36. Define image upload validation and malware scanning.
37. Define theme submission and moderation states.
38. Define theme licence types and permitted usage.
39. Define purchase and entitlement records separate from store orders.
40. Define theme update, changelog and rollback behaviour.

### Website editor

41. Design editor workspace shell and store context selector.
42. Design page list and page creation workflow.
43. Design section insertion, deletion and reordering.
44. Design section settings schemas with strict validation.
45. Design typography and colour token controls.
46. Design image selection and focal-point controls.
47. Design product collection and featured-product blocks.
48. Design navigation and footer editors.
49. Design autosave with optimistic concurrency and conflict resolution.
50. Design immutable published snapshots and restore-to-version flow.

### Publishing & domains

51. Define draft preview URLs with short-lived signed tokens.
52. Define public storefront resolution by verified store slug.
53. Define publish validation for broken links and missing content.
54. Define immutable publish snapshot generation.
55. Define rollback to a previous published snapshot.
56. Define custom-domain ownership verification.
57. Define DNS setup instructions and verification lifecycle.
58. Define TLS provisioning and renewal monitoring.
59. Define domain detach, transfer and cooldown safeguards.
60. Define abuse suspension and public storefront takedown process.

### Plans & billing

61. Create seller-specific plan catalogue separate from customer memberships.
62. Define server-enforced plan entitlements and feature flags.
63. Define usage metering periods and reset semantics.
64. Define subscription state and grace-period transitions.
65. Define upgrade/downgrade proration policy.
66. Define cancellation and data-retention grace period.
67. Define versioned commission schedules with effective dates.
68. Define seller fee-disclosure acceptance records.
69. Define refund and chargeback commission adjustments.
70. Keep all plan prices and fees inactive until explicit approval.

### Ledger & payouts

71. Design integer-minor-unit ledger entries with currency consistency.
72. Define balanced debit/credit posting invariants.
73. Define immutable source references and idempotency keys.
74. Define pending, reserved, available and paid-out balance derivation.
75. Define reserve/hold policy for refunds and disputes.
76. Define withdrawal limits only after provider review.
77. Define payout destination verification and masked display.
78. Define withdrawal preview showing gross, deductions and net.
79. Define manual review and dual-approval thresholds.
80. Define payout failure/reversal using compensating entries.

### Security, privacy & operations

81. Implement RLS policy matrix for every tenant-owned table.
82. Add RPC authorization checks for every seller mutation.
83. Reject browser-supplied price, commission, balance and payout status.
84. Add cross-tenant automated tests for all CRUD paths.
85. Add invitation replay and expiry tests.
86. Add slug collision and race-condition tests.
87. Add ledger idempotency and concurrent withdrawal tests.
88. Add theme upload content, size and executable-payload tests.
89. Add audit-log access, export and retention controls.
90. Add privacy export and verified deletion rules for seller data.

### Quality & staged launch

91. Create a disposable test environment with no production customer data.
92. Apply reviewed migrations only to the disposable environment.
93. Run typecheck, lint, production build and route audits.
94. Run storefront preview and mobile responsive browser tests.
95. Run keyboard navigation and screen-reader accessibility checks.
96. Run checkout regression tests for existing MÉZORIA products.
97. Run Academy manual-payment and download-unlock regression tests.
98. Run seller onboarding and store permission end-to-end tests.
99. Launch a no-money preview with clear DEMO labels and feedback capture.
100. Require owner approval, legal/provider review and rollback evidence before billing or payouts.

## Release gates

- Do not repurpose first-party `orders`, `payments`, customer `memberships` or affiliate payout tables as seller marketplace records.
- Do not create a paid Supabase test branch until the owner explicitly approves the previously disclosed $0.01344/hour cost.
- No production migrations, Edge Function deployments, Auth changes, real seller charges, payout-provider connections, merge or deployment without explicit approval.
- Payment, commission and withdrawal features remain disabled until provider capability, jurisdiction, legal/tax treatment and reconciliation are reviewed.
- Static source checks alone are not evidence of production safety.
