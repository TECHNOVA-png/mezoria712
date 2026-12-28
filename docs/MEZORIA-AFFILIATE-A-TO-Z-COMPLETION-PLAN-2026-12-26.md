# MÉZORIA Affiliate & Partner Ecosystem — A-to-Z Build Plan

Date: 2026-12-26  
Active implementation branch: feature/mezoria-shop-completion-20261227

## Product rules
- MÉZORIA owns the affiliate programme, attribution, commissions, reporting and payout workflow.
- No Shopify, eBay, Etsy or third-party marketplace account/API is required.
- Applications require at least 500 genuine followers and public audience proof. Admin verification is mandatory; follower count alone never auto-approves an applicant.
- Partners with 500–999 verified followers receive a sequential MÉZORIA promotional username (for example, `mezoria_official00001`). Partners with 1,000+ verified followers may promote through their own verified social media account; this is a social-account rule, not a payout-account rule.
- Every promotional video must tag MÉZORIA's official social account and mention the brand in its caption or description. Exact official handles must be configured by the brand before campaign launch.
- Referral clicks are analytics only. Commissions require an eligible, verified order/service conversion and admin review.
- No guaranteed income, instant approval or automatic payout promises.
- Verified paid MÉZORIA hoodie orders are included alongside digital products and eligible courses in the order-review commission subtotal. COD hoodie commissions are created only after delivery and confirmed cash collection.
- Each approved commission is held for 14 full days from its commission-recorded timestamp before payout eligibility. The database payout RPC enforces `available_at`; held commissions must not appear in available-to-request balances.
- Payout requests are review-only. An admin must verify and record an external transaction reference; the app does not transfer money.
- Never collect passwords, OTPs, card numbers, PINs or bank login credentials.

## Existing branch implementation
- Authenticated affiliate application with server-side 500+ follower and public-proof validation.
- Manual admin verification, approve/reject, sequential public partner ID and separate referral code.
- Referral query capture, session-level click deduplication, UTM source/campaign tracking and server-side approved-partner lookup.
- Referral attribution through Shop and Academy checkout, self-referral exclusion, duplicate-safe conversion/commission creation and eligible-subtotal calculation.
- Partner dashboard for clicks, conversions, commission records and payout history.
- Admin workspace for application review, follower proof, per-partner future commission rate, traffic/conversion analytics and commission review.
- Atomic payout-request RPC and admin payout approve/reject/mark-paid flow with transaction reference.
- Existing security/lifecycle audits are included in the release script, including the complete affiliate revenue lifecycle audit.

## Completion batches
### Batch A — Application and eligibility
- [x] Authenticated application and server-side input validation.
- [x] Minimum 500 follower threshold and public proof URL.
- [x] Applicant selects one primary social platform and supplies its matching profile URL for manual follower verification.
- [x] 500–999 vs. 1,000+ promotional identity rule; only the lower tier receives a custom MÉZORIA username.
- [x] Every promotional video must tag/mention MÉZORIA's official social account (brand must supply exact handles).
- [x] Applicants must accept the promotional identity, tagging and conduct rules; acceptance timestamp is stored server-side.
- [x] Manual follower verification before approval.
- [x] Prevent duplicate applications and keep pending applicants' referral codes inactive.
- [x] Application form stores no payout method or destination before approval; approved partners add a payout destination only when they are ready to request payment.
- [x] State that applications are manually reviewed, timing varies and submission does not guarantee approval; status is visible in the partner page.

### Batch B — Referral tracking and attribution
- [x] Referral code capture and session-level click deduplication.
- [x] Server-side click abuse guard: random browser UUID is SHA-256 hashed, no raw IP or visitor token is stored, per-partner visitor clicks are deduplicated for 30 minutes and limited to 10 per rolling hour.
- [x] Server-verifiable first-party referral sessions expire after 30 days; Shop and Academy checkout must present the same anonymous visitor token and approved referral code. Campaign rates/category eligibility are snapshotted on the click session.
- [x] Service enquiry stores the anonymous visitor token only with an approved referral; paid-Service conversion verifies that the enquiry was submitted inside the 30-day click window. It now proves the original and most recent qualifying click both predated enquiry submission, so a post-enquiry click cannot refresh an expired session; it also rejects missing/swapped campaign snapshots, preventing a campaign-excluded service from falling back to the default commission rate.
- [x] Attribute clicks only to approved partner codes.
- [x] Store bounded landing path and UTM source/campaign.
- [x] Pass saved referral code into Shop and Academy checkout.
- [x] Exclude self-referrals.
- [x] Include physical hoodie line totals in verified paid-order commission calculations; merchandise is credited only after admin payment approval and remains subject to the 14-day hold.
- [x] Duplicate-safe conversion and commission creation.
- [x] Add admin-managed campaign codes, active/paused/archived status, category eligibility and commission rates; approved partners can select campaign-specific referral links from their dashboard. Referral campaign codes are captured separately from UTM analytics and rates/category rules are snapshotted at checkout or service-enquiry attribution; excluded categories earn no commission under that campaign, and existing commissions are not recalculated. Duplicate-safe conversion recovery verifies the saved campaign ID and commission-rate snapshot.
- [x] Add paid-service referral conversion: service enquiries carry a referral code and anonymous visitor token; the database resolves it to an approved partner and records the attribution timestamp. An admin can record a conversion only after the proposal is accepted and the full invoice payment is verified with invoice and transaction references. Enquiries and quotes never create commissions.
- [ ] Review click abuse thresholds and analytics retention against real traffic before launch; browser tokens are pseudonymous and not a substitute for CAPTCHA/WAF controls against sophisticated botnets.

### Batch C — Commission ledger and partner dashboard
- [x] Pending/approved/reversed commission lifecycle and admin review; refund/cancellation handling is tied to the exact commission reservation, not a partner-wide payout flag.
- [x] Partner dashboard shows clicks, conversions, commission and payout records.
- [x] Per-partner commission rates apply to future eligible conversions; existing records are not recalculated.
- [x] Commission reversal requires a partner-visible reason and stores the admin actor and review timestamp.
- [x] Append-only commission event ledger records creation, status changes, reversal flags, amount/currency and actor/reason context.
- [x] Order cancellation/refund automatically reverses pending or approved commissions only when no payout is reserved; paid or payout-reserved commissions are flagged for manual reconciliation instead of being silently reversed. Admin and partner dashboards surface the flag.
- [x] Payouts reserve exact commission rows with amount/currency snapshots; legacy requested/approved/paid payout batches are backfilled FIFO to prevent double-paying old commissions.
- [x] Admin commission availability now subtracts exact active payout reservations (including paid batches), displays reserved totals separately, and the payout-paid ledger retains the reviewing admin actor.
- [x] Commission reversal is protected by a database trigger against concurrent active/paid payout reservations; the admin endpoint returns a conflict response when the database guard wins the race.
- [x] Admin reversal now uses a single database RPC that locks the affiliate row before the commission row, matching payout-request lock order and preventing a reversal/request race.
- [x] Legacy payout backfill processes payout batches chronologically and allocates only commission amounts that were created and past their 14-day hold by that payout timestamp; prior payout reservations are subtracted before allocating later batches.
- [x] If historical commissions cannot fully cover a legacy payout at its timestamp, the backfill leaves it partially/unreserved rather than assigning future earnings; the paid-settlement database guard blocks any incomplete payout from being marked paid.
- [x] Static regression audit verifies chronological allocation, affiliate/currency isolation, creation/availability cutoffs, prior-reservation subtraction, amount bounds, incomplete-history handling and idempotent inserts. This remains a source-contract audit, not a live historical-data reconciliation.
- [x] Payout cannot be marked paid unless its reserved commission rows reconcile exactly to payout amount/currency and none has a refund/reversal flag; rejecting a payout releases its reservations.
- [x] Append-only commission ledger also records payout reservation, release and paid events.
- [x] Payout review stores the authenticated administrator ID and timestamps; payout paid/released ledger events retain the reviewer attribution.
- [x] Add downloadable CSV partner statement covering clicks, conversions, commissions and payouts, with spreadsheet-formula injection protection.
- [x] Add date/currency filters to the downloadable partner statement.

### Batch D — Payouts and finance controls
- [x] Atomic payout request from approved payable balance.
- [x] Database-enforced 14-day hold per commission; payout RPC only reserves rows with `available_at <= now()`.
- [x] Partner available-balance display excludes commissions still on hold.
- [x] Block duplicate open payout requests and prevent over-requesting through the database RPC.
- [x] Admin approve/reject/mark-paid workflow and transaction reference requirement.
- [x] Clearly state that recording a payout does not initiate a transfer.
- [x] Payout destinations are collected only from approved partners; the application does not collect payout credentials. Sensitive login secrets, OTPs, PINs and card security codes are rejected.
- [x] Partners can explicitly choose one available payout currency per request; server RPC validates the currency and reserves only that currency's eligible commission rows. PKR and foreign-currency balances are never combined.
- [ ] Reconcile multi-currency payout balances and reversal behaviour in an isolated staging database.
- [x] Show pending, 14-day-held and payout-available commission balances separately in the admin workspace.

### Batch E — QA and release
- [x] Application/review, click security, commission review, payout request, payout review and revenue lifecycle contract audits exist.
- [x] Complete revenue lifecycle audit is now part of `npm run audit:release`.
- [ ] Run the complete release audit on the latest branch commit and fix any failures, including hoodie commission, social-tier, click/session attribution, service conversion, commission ledger, automatic refund reversal, payout-input validation and held-balance checks.
- [ ] Run staging end-to-end tests for application, approval, click, Shop/Academy/paid-Service conversion, commission reversal, payout request, duplicate requests and payout reconciliation.
- [x] Add verified full-refund workflow for affiliate-attributed paid Services: admin-only Edge Function, unique refund reference/enquiry, atomic service-role RPC, immutable refund record, and exact conversion/commission reversal.
- [x] Reverse pending/approved service commission only when no payout reservation exists; flag paid or reserved commission for payout reconciliation instead of deleting or silently reversing it.
- [x] Add service-refund admin action to Service Operations inbox and include endpoint type-check plus refund/recovery assertions in CI.
- [ ] Exercise service refund RPC, duplicate reference, paid commission, payout-reserved commission and rollback paths in isolated staging; partial refunds are intentionally unsupported until a prorating policy is approved.
- [ ] Confirm production migration compatibility and backup/restore before deployment; do not blindly apply branch migrations to the existing production schema.
- [ ] Verify responsive partner/admin dashboards on actual Android, tablet and desktop devices.

## Release constraints
1. Feature-branch code and SQL are not production deployment evidence.
2. Do not modify production data, payout details, payment settings or secrets without explicit approval.
3. Do not claim that a click is a sale, a commission is payable before review, or a payout has been transferred merely because it is marked paid.
4. Keep final partner promotional assets and campaign content deferred to the consolidated content-upload pass.


## Partner-rule consistency check — 28 Dec 2026

- Corrected the published partner rules so verified paid hoodie orders are commission-eligible, matching the order-review implementation.
- Pakistan COD hoodie commission is created only after delivery is marked complete and actual cash collection is confirmed by an administrator.
- Added regression assertions to the affiliate commission audit to keep the published rules aligned with the server-side order-review behaviour.
- These are branch code/documentation checks only. Full release audit and isolated staging end-to-end verification remain outstanding.

## Payout rejection atomicity hardening — 26 Dec 2026

- Added `reject_affiliate_payout(p_payout_id, p_admin_user_id, p_admin_note)`, a service-role-only database RPC. The Edge Function verifies the signed-in admin before invoking it.
- The RPC locks the payout row, checks that it is still requested/approved, writes the rejected status and reviewer metadata, and deletes only that payout's exact commission reservations in the same database transaction.
- Reservation-release ledger events now retain the authenticated admin actor even though the transaction is executed with the service-role client.
- If any reservation release or ledger trigger fails, PostgreSQL rolls back both the payout rejection and all reservation deletions; there is no partially rejected payout with stranded reservations.
- Static audit updated. This migration remains branch-only until reviewed and rehearsed against an isolated staging database.


## Paid-Service refund hardening — 26 Dec 2026

- Migration `20261226330000_affiliate_service_refund_reconciliation.sql` creates a restricted refund record, adds service refund audit fields, and exposes a service-role-only atomic RPC. The Edge Function authenticates the administrator before calling it.
- The RPC locks the enquiry/conversion/commission rows, rejects duplicate refunds, snapshots the full quoted amount/currency and verified reference, and updates only the commission belonging to that service conversion.
- Pending/approved commissions without a payout reservation are reversed. Paid or payout-reserved commissions are flagged for manual reconciliation; they are not erased or silently clawed back.
- Admin Service Operations exposes the action only after an affiliate-attributed service payment is recorded. This is branch implementation, not proof of a live refund or staging database test.
