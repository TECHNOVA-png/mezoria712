# MÉZORIA — 545-Step Marketplace & Website Studio Engineering Backlog

**Branch:** `feature/mezoria-chatbot-panels-20261221`  
**Status:** implementation backlog, not a claim that these 545 items are already built. This extends the earlier 225-step plan.

## Current verified frontend checkpoint

- `/website-builder`, `/seller-studio`, `/themes` and `/studio-editor` are registered.
- Theme concepts and seller workspace are previews, not a live marketplace.
- The editor supports local section editing, reordering, deletion and desktop/tablet/mobile preview widths.
- Editor demo drafts are stored in this browser's local storage only; they are not synced to an account, database or public storefront.
- Seller tenancy, theme sales, merchant checkout, live billing, ledger settlement and withdrawals are not active.

## 25 delivery tracks · 545 tasks

### Track 01 — Product vision & marketplace scope (22 tasks)

1. Define requirements and ownership for merchant personas.
2. Specify data fields and validation for supported regions.
3. Design state transitions for store categories.
4. Document permissions and trust boundaries for merchant personas.
5. Define failure and retry behaviour for supported regions.
6. Create audit and observability events for store categories.
7. Write acceptance and regression tests for merchant personas.
8. Define requirements and ownership for supported regions.
9. Specify data fields and validation for store categories.
10. Design state transitions for merchant personas.
11. Document permissions and trust boundaries for supported regions.
12. Define failure and retry behaviour for store categories.
13. Create audit and observability events for merchant personas.
14. Write acceptance and regression tests for supported regions.
15. Define requirements and ownership for store categories.
16. Specify data fields and validation for merchant personas.
17. Design state transitions for supported regions.
18. Document permissions and trust boundaries for store categories.
19. Define failure and retry behaviour for merchant personas.
20. Create audit and observability events for supported regions.
21. Write acceptance and regression tests for store categories.
22. Approve launch scope and out-of-scope list.

### Track 02 — Architecture & service boundaries (22 tasks)

23. Define requirements and ownership for first-party commerce boundary.
24. Specify data fields and validation for marketplace service boundary.
25. Design state transitions for shared identity boundary.
26. Document permissions and trust boundaries for first-party commerce boundary.
27. Define failure and retry behaviour for marketplace service boundary.
28. Create audit and observability events for shared identity boundary.
29. Write acceptance and regression tests for first-party commerce boundary.
30. Define requirements and ownership for marketplace service boundary.
31. Specify data fields and validation for shared identity boundary.
32. Design state transitions for first-party commerce boundary.
33. Document permissions and trust boundaries for marketplace service boundary.
34. Define failure and retry behaviour for shared identity boundary.
35. Create audit and observability events for first-party commerce boundary.
36. Write acceptance and regression tests for marketplace service boundary.
37. Define requirements and ownership for shared identity boundary.
38. Specify data fields and validation for first-party commerce boundary.
39. Design state transitions for marketplace service boundary.
40. Document permissions and trust boundaries for shared identity boundary.
41. Define failure and retry behaviour for first-party commerce boundary.
42. Create audit and observability events for marketplace service boundary.
43. Write acceptance and regression tests for shared identity boundary.
44. Publish architecture decision records.

### Track 03 — Identity & authentication (22 tasks)

45. Define requirements and ownership for seller sign-up.
46. Specify data fields and validation for session lifecycle.
47. Design state transitions for account recovery.
48. Document permissions and trust boundaries for seller sign-up.
49. Define failure and retry behaviour for session lifecycle.
50. Create audit and observability events for account recovery.
51. Write acceptance and regression tests for seller sign-up.
52. Define requirements and ownership for session lifecycle.
53. Specify data fields and validation for account recovery.
54. Design state transitions for seller sign-up.
55. Document permissions and trust boundaries for session lifecycle.
56. Define failure and retry behaviour for account recovery.
57. Create audit and observability events for seller sign-up.
58. Write acceptance and regression tests for session lifecycle.
59. Define requirements and ownership for account recovery.
60. Specify data fields and validation for seller sign-up.
61. Design state transitions for session lifecycle.
62. Document permissions and trust boundaries for account recovery.
63. Define failure and retry behaviour for seller sign-up.
64. Create audit and observability events for session lifecycle.
65. Write acceptance and regression tests for account recovery.
66. Complete auth abuse-case review.

### Track 04 — Seller verification & onboarding (22 tasks)

67. Define requirements and ownership for business profile.
68. Specify data fields and validation for identity evidence.
69. Design state transitions for review decisions.
70. Document permissions and trust boundaries for business profile.
71. Define failure and retry behaviour for identity evidence.
72. Create audit and observability events for review decisions.
73. Write acceptance and regression tests for business profile.
74. Define requirements and ownership for identity evidence.
75. Specify data fields and validation for review decisions.
76. Design state transitions for business profile.
77. Document permissions and trust boundaries for identity evidence.
78. Define failure and retry behaviour for review decisions.
79. Create audit and observability events for business profile.
80. Write acceptance and regression tests for identity evidence.
81. Define requirements and ownership for review decisions.
82. Specify data fields and validation for business profile.
83. Design state transitions for identity evidence.
84. Document permissions and trust boundaries for review decisions.
85. Define failure and retry behaviour for business profile.
86. Create audit and observability events for identity evidence.
87. Write acceptance and regression tests for review decisions.
88. Approve onboarding policy and notices.

### Track 05 — Tenant model & ownership (22 tasks)

89. Define requirements and ownership for store ownership.
90. Specify data fields and validation for store membership.
91. Design state transitions for ownership transfer.
92. Document permissions and trust boundaries for store ownership.
93. Define failure and retry behaviour for store membership.
94. Create audit and observability events for ownership transfer.
95. Write acceptance and regression tests for store ownership.
96. Define requirements and ownership for store membership.
97. Specify data fields and validation for ownership transfer.
98. Design state transitions for store ownership.
99. Document permissions and trust boundaries for store membership.
100. Define failure and retry behaviour for ownership transfer.
101. Create audit and observability events for store ownership.
102. Write acceptance and regression tests for store membership.
103. Define requirements and ownership for ownership transfer.
104. Specify data fields and validation for store ownership.
105. Design state transitions for store membership.
106. Document permissions and trust boundaries for ownership transfer.
107. Define failure and retry behaviour for store ownership.
108. Create audit and observability events for store membership.
109. Write acceptance and regression tests for ownership transfer.
110. Prove tenant isolation with adversarial tests.

### Track 06 — Roles & permissions (22 tasks)

111. Define requirements and ownership for owner role.
112. Specify data fields and validation for editor role.
113. Design state transitions for fulfilment role.
114. Document permissions and trust boundaries for owner role.
115. Define failure and retry behaviour for editor role.
116. Create audit and observability events for fulfilment role.
117. Write acceptance and regression tests for owner role.
118. Define requirements and ownership for editor role.
119. Specify data fields and validation for fulfilment role.
120. Design state transitions for owner role.
121. Document permissions and trust boundaries for editor role.
122. Define failure and retry behaviour for fulfilment role.
123. Create audit and observability events for owner role.
124. Write acceptance and regression tests for editor role.
125. Define requirements and ownership for fulfilment role.
126. Specify data fields and validation for owner role.
127. Design state transitions for editor role.
128. Document permissions and trust boundaries for fulfilment role.
129. Define failure and retry behaviour for owner role.
130. Create audit and observability events for editor role.
131. Write acceptance and regression tests for fulfilment role.
132. Approve role-to-action permission matrix.

### Track 07 — Store setup & configuration (22 tasks)

133. Define requirements and ownership for store profile.
134. Specify data fields and validation for regional settings.
135. Design state transitions for store preferences.
136. Document permissions and trust boundaries for store profile.
137. Define failure and retry behaviour for regional settings.
138. Create audit and observability events for store preferences.
139. Write acceptance and regression tests for store profile.
140. Define requirements and ownership for regional settings.
141. Specify data fields and validation for store preferences.
142. Design state transitions for store profile.
143. Document permissions and trust boundaries for regional settings.
144. Define failure and retry behaviour for store preferences.
145. Create audit and observability events for store profile.
146. Write acceptance and regression tests for regional settings.
147. Define requirements and ownership for store preferences.
148. Specify data fields and validation for store profile.
149. Design state transitions for regional settings.
150. Document permissions and trust boundaries for store preferences.
151. Define failure and retry behaviour for store profile.
152. Create audit and observability events for regional settings.
153. Write acceptance and regression tests for store preferences.
154. Complete first-store setup usability test.

### Track 08 — Products & catalogue (22 tasks)

155. Define requirements and ownership for product records.
156. Specify data fields and validation for collections.
157. Design state transitions for product variants.
158. Document permissions and trust boundaries for product records.
159. Define failure and retry behaviour for collections.
160. Create audit and observability events for product variants.
161. Write acceptance and regression tests for product records.
162. Define requirements and ownership for collections.
163. Specify data fields and validation for product variants.
164. Design state transitions for product records.
165. Document permissions and trust boundaries for collections.
166. Define failure and retry behaviour for product variants.
167. Create audit and observability events for product records.
168. Write acceptance and regression tests for collections.
169. Define requirements and ownership for product variants.
170. Specify data fields and validation for product records.
171. Design state transitions for collections.
172. Document permissions and trust boundaries for product variants.
173. Define failure and retry behaviour for product records.
174. Create audit and observability events for collections.
175. Write acceptance and regression tests for product variants.
176. Approve catalogue schema and migration plan.

### Track 09 — Media & digital assets (22 tasks)

177. Define requirements and ownership for image uploads.
178. Specify data fields and validation for private digital files.
179. Design state transitions for media metadata.
180. Document permissions and trust boundaries for image uploads.
181. Define failure and retry behaviour for private digital files.
182. Create audit and observability events for media metadata.
183. Write acceptance and regression tests for image uploads.
184. Define requirements and ownership for private digital files.
185. Specify data fields and validation for media metadata.
186. Design state transitions for image uploads.
187. Document permissions and trust boundaries for private digital files.
188. Define failure and retry behaviour for media metadata.
189. Create audit and observability events for image uploads.
190. Write acceptance and regression tests for private digital files.
191. Define requirements and ownership for media metadata.
192. Specify data fields and validation for image uploads.
193. Design state transitions for private digital files.
194. Document permissions and trust boundaries for media metadata.
195. Define failure and retry behaviour for image uploads.
196. Create audit and observability events for private digital files.
197. Write acceptance and regression tests for media metadata.
198. Complete file validation and malware scanning review.

### Track 10 — Inventory & fulfilment (22 tasks)

199. Define requirements and ownership for stock movements.
200. Specify data fields and validation for reservations.
201. Design state transitions for fulfilment events.
202. Document permissions and trust boundaries for stock movements.
203. Define failure and retry behaviour for reservations.
204. Create audit and observability events for fulfilment events.
205. Write acceptance and regression tests for stock movements.
206. Define requirements and ownership for reservations.
207. Specify data fields and validation for fulfilment events.
208. Design state transitions for stock movements.
209. Document permissions and trust boundaries for reservations.
210. Define failure and retry behaviour for fulfilment events.
211. Create audit and observability events for stock movements.
212. Write acceptance and regression tests for reservations.
213. Define requirements and ownership for fulfilment events.
214. Specify data fields and validation for stock movements.
215. Design state transitions for reservations.
216. Document permissions and trust boundaries for fulfilment events.
217. Define failure and retry behaviour for stock movements.
218. Create audit and observability events for reservations.
219. Write acceptance and regression tests for fulfilment events.
220. Prove no negative stock under concurrency.

### Track 11 — Customers & orders (22 tasks)

221. Define requirements and ownership for customer records.
222. Specify data fields and validation for order snapshots.
223. Design state transitions for order lifecycle.
224. Document permissions and trust boundaries for customer records.
225. Define failure and retry behaviour for order snapshots.
226. Create audit and observability events for order lifecycle.
227. Write acceptance and regression tests for customer records.
228. Define requirements and ownership for order snapshots.
229. Specify data fields and validation for order lifecycle.
230. Design state transitions for customer records.
231. Document permissions and trust boundaries for order snapshots.
232. Define failure and retry behaviour for order lifecycle.
233. Create audit and observability events for customer records.
234. Write acceptance and regression tests for order snapshots.
235. Define requirements and ownership for order lifecycle.
236. Specify data fields and validation for customer records.
237. Design state transitions for order snapshots.
238. Document permissions and trust boundaries for order lifecycle.
239. Define failure and retry behaviour for customer records.
240. Create audit and observability events for order snapshots.
241. Write acceptance and regression tests for order lifecycle.
242. Prove customer and order tenant isolation.

### Track 12 — Payments & checkout (22 tasks)

243. Define requirements and ownership for manual payment methods.
244. Specify data fields and validation for payment evidence.
245. Design state transitions for checkout idempotency.
246. Document permissions and trust boundaries for manual payment methods.
247. Define failure and retry behaviour for payment evidence.
248. Create audit and observability events for checkout idempotency.
249. Write acceptance and regression tests for manual payment methods.
250. Define requirements and ownership for payment evidence.
251. Specify data fields and validation for checkout idempotency.
252. Design state transitions for manual payment methods.
253. Document permissions and trust boundaries for payment evidence.
254. Define failure and retry behaviour for checkout idempotency.
255. Create audit and observability events for manual payment methods.
256. Write acceptance and regression tests for payment evidence.
257. Define requirements and ownership for checkout idempotency.
258. Specify data fields and validation for manual payment methods.
259. Design state transitions for payment evidence.
260. Document permissions and trust boundaries for checkout idempotency.
261. Define failure and retry behaviour for manual payment methods.
262. Create audit and observability events for payment evidence.
263. Write acceptance and regression tests for checkout idempotency.
264. Approve provider, legal and payment operational review.

### Track 13 — Refunds, disputes & chargebacks (22 tasks)

265. Define requirements and ownership for refund requests.
266. Specify data fields and validation for dispute evidence.
267. Design state transitions for reserve movements.
268. Document permissions and trust boundaries for refund requests.
269. Define failure and retry behaviour for dispute evidence.
270. Create audit and observability events for reserve movements.
271. Write acceptance and regression tests for refund requests.
272. Define requirements and ownership for dispute evidence.
273. Specify data fields and validation for reserve movements.
274. Design state transitions for refund requests.
275. Document permissions and trust boundaries for dispute evidence.
276. Define failure and retry behaviour for reserve movements.
277. Create audit and observability events for refund requests.
278. Write acceptance and regression tests for dispute evidence.
279. Define requirements and ownership for reserve movements.
280. Specify data fields and validation for refund requests.
281. Design state transitions for dispute evidence.
282. Document permissions and trust boundaries for reserve movements.
283. Define failure and retry behaviour for refund requests.
284. Create audit and observability events for dispute evidence.
285. Write acceptance and regression tests for reserve movements.
286. Approve dispute handling and accounting rules.

### Track 14 — Theme creator ecosystem (22 tasks)

287. Define requirements and ownership for creator profiles.
288. Specify data fields and validation for theme submissions.
289. Design state transitions for licence records.
290. Document permissions and trust boundaries for creator profiles.
291. Define failure and retry behaviour for theme submissions.
292. Create audit and observability events for licence records.
293. Write acceptance and regression tests for creator profiles.
294. Define requirements and ownership for theme submissions.
295. Specify data fields and validation for licence records.
296. Design state transitions for creator profiles.
297. Document permissions and trust boundaries for theme submissions.
298. Define failure and retry behaviour for licence records.
299. Create audit and observability events for creator profiles.
300. Write acceptance and regression tests for theme submissions.
301. Define requirements and ownership for licence records.
302. Specify data fields and validation for creator profiles.
303. Design state transitions for theme submissions.
304. Document permissions and trust boundaries for licence records.
305. Define failure and retry behaviour for creator profiles.
306. Create audit and observability events for theme submissions.
307. Write acceptance and regression tests for licence records.
308. Verify creator rights and resale permission process.

### Track 15 — Theme runtime & rendering (22 tasks)

309. Define requirements and ownership for component registry.
310. Specify data fields and validation for theme schema.
311. Design state transitions for rendering sandbox.
312. Document permissions and trust boundaries for component registry.
313. Define failure and retry behaviour for theme schema.
314. Create audit and observability events for rendering sandbox.
315. Write acceptance and regression tests for component registry.
316. Define requirements and ownership for theme schema.
317. Specify data fields and validation for rendering sandbox.
318. Design state transitions for component registry.
319. Document permissions and trust boundaries for theme schema.
320. Define failure and retry behaviour for rendering sandbox.
321. Create audit and observability events for component registry.
322. Write acceptance and regression tests for theme schema.
323. Define requirements and ownership for rendering sandbox.
324. Specify data fields and validation for component registry.
325. Design state transitions for theme schema.
326. Document permissions and trust boundaries for rendering sandbox.
327. Define failure and retry behaviour for component registry.
328. Create audit and observability events for theme schema.
329. Write acceptance and regression tests for rendering sandbox.
330. Complete theme runtime security review.

### Track 16 — Visual editor (22 tasks)

331. Define requirements and ownership for page composition.
332. Specify data fields and validation for section settings.
333. Design state transitions for responsive preview.
334. Document permissions and trust boundaries for page composition.
335. Define failure and retry behaviour for section settings.
336. Create audit and observability events for responsive preview.
337. Write acceptance and regression tests for page composition.
338. Define requirements and ownership for section settings.
339. Specify data fields and validation for responsive preview.
340. Design state transitions for page composition.
341. Document permissions and trust boundaries for section settings.
342. Define failure and retry behaviour for responsive preview.
343. Create audit and observability events for page composition.
344. Write acceptance and regression tests for section settings.
345. Define requirements and ownership for responsive preview.
346. Specify data fields and validation for page composition.
347. Design state transitions for section settings.
348. Document permissions and trust boundaries for responsive preview.
349. Define failure and retry behaviour for page composition.
350. Create audit and observability events for section settings.
351. Write acceptance and regression tests for responsive preview.
352. Complete editor accessibility and recovery review.

### Track 17 — Content & navigation (22 tasks)

353. Define requirements and ownership for page content.
354. Specify data fields and validation for menus and footer.
355. Design state transitions for SEO metadata.
356. Document permissions and trust boundaries for page content.
357. Define failure and retry behaviour for menus and footer.
358. Create audit and observability events for SEO metadata.
359. Write acceptance and regression tests for page content.
360. Define requirements and ownership for menus and footer.
361. Specify data fields and validation for SEO metadata.
362. Design state transitions for page content.
363. Document permissions and trust boundaries for menus and footer.
364. Define failure and retry behaviour for SEO metadata.
365. Create audit and observability events for page content.
366. Write acceptance and regression tests for menus and footer.
367. Define requirements and ownership for SEO metadata.
368. Specify data fields and validation for page content.
369. Design state transitions for menus and footer.
370. Document permissions and trust boundaries for SEO metadata.
371. Define failure and retry behaviour for page content.
372. Create audit and observability events for menus and footer.
373. Write acceptance and regression tests for SEO metadata.
374. Approve content publishing and moderation rules.

### Track 18 — Publishing & domains (22 tasks)

375. Define requirements and ownership for draft snapshots.
376. Specify data fields and validation for platform subdomains.
377. Design state transitions for custom domains.
378. Document permissions and trust boundaries for draft snapshots.
379. Define failure and retry behaviour for platform subdomains.
380. Create audit and observability events for custom domains.
381. Write acceptance and regression tests for draft snapshots.
382. Define requirements and ownership for platform subdomains.
383. Specify data fields and validation for custom domains.
384. Design state transitions for draft snapshots.
385. Document permissions and trust boundaries for platform subdomains.
386. Define failure and retry behaviour for custom domains.
387. Create audit and observability events for draft snapshots.
388. Write acceptance and regression tests for platform subdomains.
389. Define requirements and ownership for custom domains.
390. Specify data fields and validation for draft snapshots.
391. Design state transitions for platform subdomains.
392. Document permissions and trust boundaries for custom domains.
393. Define failure and retry behaviour for draft snapshots.
394. Create audit and observability events for platform subdomains.
395. Write acceptance and regression tests for custom domains.
396. Complete publish rollback and DNS/TLS drills.

### Track 19 — Plans & entitlements (22 tasks)

397. Define requirements and ownership for seller plans.
398. Specify data fields and validation for usage limits.
399. Design state transitions for subscription lifecycle.
400. Document permissions and trust boundaries for seller plans.
401. Define failure and retry behaviour for usage limits.
402. Create audit and observability events for subscription lifecycle.
403. Write acceptance and regression tests for seller plans.
404. Define requirements and ownership for usage limits.
405. Specify data fields and validation for subscription lifecycle.
406. Design state transitions for seller plans.
407. Document permissions and trust boundaries for usage limits.
408. Define failure and retry behaviour for subscription lifecycle.
409. Create audit and observability events for seller plans.
410. Write acceptance and regression tests for usage limits.
411. Define requirements and ownership for subscription lifecycle.
412. Specify data fields and validation for seller plans.
413. Design state transitions for usage limits.
414. Document permissions and trust boundaries for subscription lifecycle.
415. Define failure and retry behaviour for seller plans.
416. Create audit and observability events for usage limits.
417. Write acceptance and regression tests for subscription lifecycle.
418. Approve pricing and plan terms before activation.

### Track 20 — Fees, tax & invoices (22 tasks)

419. Define requirements and ownership for commission schedule.
420. Specify data fields and validation for fee disclosures.
421. Design state transitions for tax invoices.
422. Document permissions and trust boundaries for commission schedule.
423. Define failure and retry behaviour for fee disclosures.
424. Create audit and observability events for tax invoices.
425. Write acceptance and regression tests for commission schedule.
426. Define requirements and ownership for fee disclosures.
427. Specify data fields and validation for tax invoices.
428. Design state transitions for commission schedule.
429. Document permissions and trust boundaries for fee disclosures.
430. Define failure and retry behaviour for tax invoices.
431. Create audit and observability events for commission schedule.
432. Write acceptance and regression tests for fee disclosures.
433. Define requirements and ownership for tax invoices.
434. Specify data fields and validation for commission schedule.
435. Design state transitions for fee disclosures.
436. Document permissions and trust boundaries for tax invoices.
437. Define failure and retry behaviour for commission schedule.
438. Create audit and observability events for fee disclosures.
439. Write acceptance and regression tests for tax invoices.
440. Complete legal and tax review; keep fees disabled pending approval.

### Track 21 — Ledger & settlement (21 tasks)

441. Define requirements and ownership for double-entry ledger.
442. Specify data fields and validation for settlement batches.
443. Design state transitions for reconciliation.
444. Document permissions and trust boundaries for double-entry ledger.
445. Define failure and retry behaviour for settlement batches.
446. Create audit and observability events for reconciliation.
447. Write acceptance and regression tests for double-entry ledger.
448. Define requirements and ownership for settlement batches.
449. Specify data fields and validation for reconciliation.
450. Design state transitions for double-entry ledger.
451. Document permissions and trust boundaries for settlement batches.
452. Define failure and retry behaviour for reconciliation.
453. Create audit and observability events for double-entry ledger.
454. Write acceptance and regression tests for settlement batches.
455. Define requirements and ownership for reconciliation.
456. Specify data fields and validation for double-entry ledger.
457. Design state transitions for settlement batches.
458. Document permissions and trust boundaries for reconciliation.
459. Define failure and retry behaviour for double-entry ledger.
460. Create audit and observability events for settlement batches.
461. Write acceptance and regression tests for reconciliation.

### Track 22 — Withdrawals & payout rails (21 tasks)

462. Define requirements and ownership for payout destinations.
463. Specify data fields and validation for withdrawal requests.
464. Design state transitions for payout provider adapters.
465. Document permissions and trust boundaries for payout destinations.
466. Define failure and retry behaviour for withdrawal requests.
467. Create audit and observability events for payout provider adapters.
468. Write acceptance and regression tests for payout destinations.
469. Define requirements and ownership for withdrawal requests.
470. Specify data fields and validation for payout provider adapters.
471. Design state transitions for payout destinations.
472. Document permissions and trust boundaries for withdrawal requests.
473. Define failure and retry behaviour for payout provider adapters.
474. Create audit and observability events for payout destinations.
475. Write acceptance and regression tests for withdrawal requests.
476. Define requirements and ownership for payout provider adapters.
477. Specify data fields and validation for payout destinations.
478. Design state transitions for withdrawal requests.
479. Document permissions and trust boundaries for payout provider adapters.
480. Define failure and retry behaviour for payout destinations.
481. Create audit and observability events for withdrawal requests.
482. Write acceptance and regression tests for payout provider adapters.

### Track 23 — Analytics & growth (21 tasks)

483. Define requirements and ownership for store analytics.
484. Specify data fields and validation for campaign attribution.
485. Design state transitions for merchant reports.
486. Document permissions and trust boundaries for store analytics.
487. Define failure and retry behaviour for campaign attribution.
488. Create audit and observability events for merchant reports.
489. Write acceptance and regression tests for store analytics.
490. Define requirements and ownership for campaign attribution.
491. Specify data fields and validation for merchant reports.
492. Design state transitions for store analytics.
493. Document permissions and trust boundaries for campaign attribution.
494. Define failure and retry behaviour for merchant reports.
495. Create audit and observability events for store analytics.
496. Write acceptance and regression tests for campaign attribution.
497. Define requirements and ownership for merchant reports.
498. Specify data fields and validation for store analytics.
499. Design state transitions for campaign attribution.
500. Document permissions and trust boundaries for merchant reports.
501. Define failure and retry behaviour for store analytics.
502. Create audit and observability events for campaign attribution.
503. Write acceptance and regression tests for merchant reports.

### Track 24 — Security, privacy & compliance (21 tasks)

504. Define requirements and ownership for RLS policies.
505. Specify data fields and validation for audit logs.
506. Design state transitions for privacy requests.
507. Document permissions and trust boundaries for RLS policies.
508. Define failure and retry behaviour for audit logs.
509. Create audit and observability events for privacy requests.
510. Write acceptance and regression tests for RLS policies.
511. Define requirements and ownership for audit logs.
512. Specify data fields and validation for privacy requests.
513. Design state transitions for RLS policies.
514. Document permissions and trust boundaries for audit logs.
515. Define failure and retry behaviour for privacy requests.
516. Create audit and observability events for RLS policies.
517. Write acceptance and regression tests for audit logs.
518. Define requirements and ownership for privacy requests.
519. Specify data fields and validation for RLS policies.
520. Design state transitions for audit logs.
521. Document permissions and trust boundaries for privacy requests.
522. Define failure and retry behaviour for RLS policies.
523. Create audit and observability events for audit logs.
524. Write acceptance and regression tests for privacy requests.

### Track 25 — Operations, QA & launch (21 tasks)

525. Define requirements and ownership for automated regression suite.
526. Specify data fields and validation for support operations.
527. Design state transitions for release monitoring.
528. Document permissions and trust boundaries for automated regression suite.
529. Define failure and retry behaviour for support operations.
530. Create audit and observability events for release monitoring.
531. Write acceptance and regression tests for automated regression suite.
532. Define requirements and ownership for support operations.
533. Specify data fields and validation for release monitoring.
534. Design state transitions for automated regression suite.
535. Document permissions and trust boundaries for support operations.
536. Define failure and retry behaviour for release monitoring.
537. Create audit and observability events for automated regression suite.
538. Write acceptance and regression tests for support operations.
539. Define requirements and ownership for release monitoring.
540. Specify data fields and validation for automated regression suite.
541. Design state transitions for support operations.
542. Document permissions and trust boundaries for release monitoring.
543. Define failure and retry behaviour for automated regression suite.
544. Create audit and observability events for support operations.
545. Write acceptance and regression tests for release monitoring.

## Global release gates

1. Keep MÉZORIA's own shop, Academy, affiliate programme and memberships separate from third-party merchant commerce.
2. Never trust browser-provided store IDs, prices, balances, commission amounts, roles or payout states. Enforce authorization server-side and with RLS.
3. No real seller balances or withdrawals until payout rails, KYC, supported jurisdictions, tax/legal obligations and reconciliation are independently verified.
4. Do not activate real fees or subscriptions until exact pricing and terms are approved.
5. The previously quoted disposable Supabase branch cost is $0.01344/hour. Do not create it unless the user explicitly approves that cost.
6. No production migrations, Edge Function deployments, Auth changes, payment configuration, PR merge or public deployment without explicit approval.
7. Release evidence must include typecheck, production build, browser tests, accessibility tests, cross-tenant isolation, concurrency, security and rollback checks.
