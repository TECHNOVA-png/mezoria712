# MÉZORIA — 225-Step Website Studio, Theme Market & Seller Platform Delivery Plan

**Branch:** `feature/mezoria-chatbot-panels-20261221`  
**Status:** staged engineering roadmap; not a claim that all 225 capabilities are implemented.

## Existing frontend checkpoint

- `/website-builder`: Website Studio introduction.
- `/seller-studio`: no-money seller workspace preview.
- `/themes`: interactive theme concept gallery.
- `/studio-editor`: local interactive section editor demo; changes are in-memory only and are not saved to a user account or published.
- Navigation includes the Studio Editor demo.
- Store tenancy, persistent editing, real theme purchases, billing and payouts remain unimplemented.

## Delivery plan

### Product strategy & launch scope

1. Define merchant personas and launch countries.
2. Separate platform-owned commerce from independent merchant stores.
3. Set initial supported store categories and prohibited categories.
4. Define merchant onboarding eligibility.
5. Define launch-day feature scope versus later roadmap.
6. Set store, product, page and media usage limits.
7. Define free preview versus paid plan boundaries.
8. Define measurable activation and retention metrics.
9. Write merchant support service levels.
10. Define merchant feedback and beta programme.
11. Define platform fee disclosure principles.
12. Document seller responsibilities and prohibited practices.
13. Define acceptable-use and content moderation workflow.
14. Create a launch dependency register.
15. Write acceptance criteria for each launch milestone.

### Identity, access & tenancy

16. Define seller identity linked to Supabase Auth.
17. Define store ownership and owner history.
18. Define store membership records.
19. Define owner, manager, editor, fulfilment and analyst roles.
20. Define per-action permission matrix.
21. Design invitation tokens with hashing and expiry.
22. Define invitation revocation and replay protection.
23. Design safe ownership transfer workflow.
24. Define member removal and access revocation.
25. Define session and account recovery safeguards.
26. Define tenant context resolution on the server.
27. Never trust tenant IDs from browser payloads.
28. Define support access without silent impersonation.
29. Design tenant-scoped audit events.
30. Write cross-tenant isolation test matrix.

### Store setup & merchant onboarding

31. Design store creation wizard.
32. Validate and reserve unique store slugs.
33. Define store name and public profile validation.
34. Define country and operating region selection.
35. Define default currency and timezone settings.
36. Define store contact details and visibility controls.
37. Define store logo and brand asset setup.
38. Define store status transitions.
39. Define draft onboarding save and resume.
40. Define merchant verification checklist.
41. Define review, rejection and resubmission states.
42. Define onboarding notification events.
43. Define store owner terms acceptance record.
44. Define onboarding audit history.
45. Create guided first-store checklist.

### Catalogue, products & inventory

46. Design tenant-scoped product records.
47. Define product status lifecycle.
48. Define physical, digital and service product types.
49. Define product variants and option schemas.
50. Enforce per-store SKU uniqueness.
51. Define product media ordering and alt text.
52. Define collections and categories.
53. Define product tags and search metadata.
54. Define price and currency validation.
55. Define sale price and scheduled sale rules.
56. Define stock as append-only inventory movements.
57. Define stock reservation and release rules.
58. Define low-stock thresholds and alerts.
59. Define bulk CSV import validation.
60. Define product archive without deleting order history.

### Orders, customers & fulfilment

61. Design store-scoped customer records.
62. Define customer privacy and data minimisation.
63. Design order header and immutable item snapshots.
64. Define order number generation per store.
65. Define order lifecycle and allowed transitions.
66. Define fulfilment status lifecycle.
67. Define shipping address snapshot rules.
68. Define shipping methods and zone configuration.
69. Define manual payment status and evidence workflow.
70. Define refund request and review workflow.
71. Define cancellation and stock restoration behaviour.
72. Define shipment tracking fields and notifications.
73. Define customer order history access.
74. Define order export permissions and audit.
75. Test store A cannot read store B customers or orders.

### Theme market & creator licensing

76. Define theme submission metadata.
77. Define theme creator identity and verification.
78. Define theme version and compatibility schema.
79. Define allowlisted component registry.
80. Define theme licence categories.
81. Define licence scope and store-count limits.
82. Define creator rights and resale evidence.
83. Define theme moderation queue.
84. Define malware and archive scanning pipeline.
85. Define asset MIME, size and dimension limits.
86. Reject executable theme scripts and arbitrary HTML.
87. Define preview sandbox and signed preview tokens.
88. Define theme purchase entitlement records.
89. Define creator revenue share accounting.
90. Define takedown, refund and licence revocation process.

### Visual editor & content model

91. Define page and section JSON schema.
92. Define section registry and schema versioning.
93. Define page tree and section ordering.
94. Define editor workspace and store context.
95. Define drag-and-drop keyboard alternatives.
96. Define section insert, duplicate and delete.
97. Define heading, paragraph and button settings.
98. Define image picker and crop/focal point controls.
99. Define product grid and collection blocks.
100. Define navigation and footer editing.
101. Define global colour and typography tokens.
102. Define mobile, tablet and desktop preview modes.
103. Define autosave with revision numbers.
104. Define edit conflict and recovery experience.
105. Define accessibility checks for editor-generated pages.

### Publishing, hosting & domains

106. Define unpublished draft and public snapshot separation.
107. Define publish validation pipeline.
108. Define preview URL token expiry.
109. Define slug-based storefront resolution.
110. Define immutable published snapshot storage.
111. Define publish rollback workflow.
112. Define platform subdomain provisioning.
113. Define custom domain ownership verification.
114. Define DNS record instructions and checks.
115. Define TLS certificate issue and renewal monitoring.
116. Define domain transfer and detach safeguards.
117. Define redirect and canonical URL policy.
118. Define sitemap and robots policy.
119. Define CDN cache invalidation.
120. Define storefront suspension and restore process.

### Plans, subscriptions & entitlements

121. Define seller plan catalogue separate from learner memberships.
122. Define plan entitlements on the server.
123. Define feature limit enforcement on every write path.
124. Define usage periods and reset timezone.
125. Define subscription state machine.
126. Define upgrade and downgrade policy.
127. Define cancellation and grace-period rules.
128. Define failed payment retry and suspension rules.
129. Define plan-change audit records.
130. Define plan pricing currency and tax display.
131. Define promotional plan eligibility.
132. Define plan entitlement cache invalidation.
133. Define plan usage dashboard.
134. Define billing history and invoices.
135. Keep all plan prices inactive until approved.

### Fees, commissions & tax handling

136. Define versioned platform commission schedule.
137. Define fee effective dates and immutable snapshots.
138. Define gross sale and net seller proceeds calculation.
139. Define refund-related commission adjustments.
140. Define chargeback and dispute reserve policy.
141. Define theme creator revenue share rules.
142. Define withdrawal fee disclosure policy.
143. Prefer transparent provider pass-through fees.
144. Define tax responsibility and merchant notices.
145. Define fee calculation in integer minor units.
146. Define currency rounding and precision rules.
147. Define fee preview before merchant acceptance.
148. Define commission reconciliation report.
149. Define fee schedule admin approval workflow.
150. Keep real fees disabled until legal and provider review.

### Ledger, payouts & reconciliation

151. Design immutable double-entry ledger.
152. Define currency-specific ledger accounts.
153. Define balanced posting invariant.
154. Define idempotent source transaction references.
155. Define pending, reserved, available and paid-out states.
156. Define settlement and availability timing.
157. Define withdrawal eligibility calculation.
158. Define payout destination verification.
159. Define withdrawal preview with net amount.
160. Define maker-checker approval thresholds.
161. Define payout provider adapter boundary.
162. Define payout failure and reversal entries.
163. Define refund and dispute reserve movements.
164. Define daily reconciliation and exception queue.
165. Do not enable payouts without supported rails and approval.

### Security, privacy & abuse prevention

166. Create RLS matrix for all tenant tables.
167. Add server-side authorization to every mutation RPC.
168. Reject client-controlled balances, fees and payout states.
169. Add cross-tenant CRUD regression tests.
170. Add invitation replay and brute-force limits.
171. Add rate limits for login, preview and public endpoints.
172. Validate and scan theme uploads.
173. Prevent stored XSS and unsafe URL schemes.
174. Add CSRF and origin review where applicable.
175. Define audit-log retention and access controls.
176. Define privacy export coverage for merchant records.
177. Define verified deletion and financial retention exceptions.
178. Add abuse report and moderation tooling.
179. Add incident response and credential rotation runbook.
180. Complete independent security review before real launch.

### Analytics, marketing & integrations

181. Define privacy-conscious store analytics events.
182. Define product view and conversion metrics.
183. Define checkout funnel measurement.
184. Define traffic source attribution rules.
185. Define analytics date range and timezone handling.
186. Define CSV report export permissions.
187. Define discount and coupon model.
188. Define campaign and announcement banners.
189. Define abandoned cart policy and consent controls.
190. Define email integration provider interface.
191. Define webhook signing and replay protection.
192. Define API token scopes and rotation.
193. Define integration health and error logs.
194. Define data export and portability controls.
195. Avoid exposing another tenant's analytics or customer identifiers.

### Quality assurance & migration

196. Create disposable test environment without customer data.
197. Document migration dependency order.
198. Apply reviewed migrations only to test environment.
199. Run schema drift and rollback checks.
200. Run typecheck and production build.
201. Run route and navigation audits.
202. Run mobile, tablet and desktop browser tests.
203. Run keyboard and screen-reader checks.
204. Run tenant isolation and permission tests.
205. Run concurrent slug and inventory tests.
206. Run checkout and manual payment regressions.
207. Run ledger idempotency and reconciliation tests.
208. Run theme upload and rendering security tests.
209. Run load, rate-limit and failure-recovery tests.
210. Record evidence and unresolved risks for each release gate.

### Launch, support & continuous improvement

211. Launch invitation-only no-money preview.
212. Label all demo balances and sample stores clearly.
213. Collect merchant usability feedback.
214. Track onboarding completion and editor activation.
215. Publish merchant help centre and setup guides.
216. Train support on tenant access boundaries.
217. Define escalation for payment and payout disputes.
218. Define status page and incident communications.
219. Define backup and restore drills.
220. Define dependency and vulnerability update cadence.
221. Review moderation and abuse reports weekly.
222. Review conversion and retention metrics monthly.
223. Release features behind server-controlled flags.
224. Require explicit owner approval before production billing.
225. Create post-launch review and next-quarter roadmap.

## Mandatory safety gates

- Keep first-party MÉZORIA shop tables, customer memberships and affiliate payouts separate from marketplace seller data.
- Do not create the paid Supabase test branch without explicit approval of the previously disclosed $0.01344/hour cost.
- Do not apply migrations, deploy functions, change Auth settings, connect payout rails, enable real fees, merge or deploy without explicit approval.
- No production seller balances or withdrawals until supported provider rails, legal/tax requirements, KYC and reconciliation are verified.
- All tenant mutations must be server-authorized and protected by RLS; browser-provided balances, prices, fees and payout status are never authoritative.
- Require typecheck, build, browser, accessibility, regression and cross-tenant evidence before release.
