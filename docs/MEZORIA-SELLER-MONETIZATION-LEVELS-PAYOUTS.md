# MÉZORIA Seller Monetization, Membership Levels & Payouts

Status: product and financial-controls specification. Rates below are proposed launch defaults for owner review, not active charges. No live billing, commission deduction or payout is enabled by this document.

## Principles
- Make all seller charges visible before store activation and before each paid action.
- Calculate commission only on successfully captured/verified eligible sales; pending, failed, cancelled and fully refunded orders do not earn commission.
- Keep platform commission, payment-provider cost, refund/chargeback, withdrawal fee and tax as separate ledger entries.
- Never deduct a fee twice for the same service. Prefer one transparent platform revenue model plus actual payout-provider cost; any additional withdrawal service fee must be disclosed and justified.
- Do not promise instant payouts or a gateway in every country. Payout timing and supported rails depend on provider, country, KYC, currency and account eligibility.
- Seller earnings are not a bank balance or guaranteed income. Show pending, available, reserved and paid-out amounts distinctly.
- Keep seller money segregated in accounting records; never use one seller's funds to pay another seller.

## Proposed membership levels

| Level | Intended user | Proposed benefits |
|---|---|---|
| Explorer (Free) | New creators testing the platform | One store, core themes, basic product/page limits, standard support, platform commission applies |
| Starter | Small active shop | More products/pages, basic analytics, coupons, custom branding controls, lower commission |
| Growth | Growing business | Multiple stores subject to limits, advanced analytics, abandoned-cart tools, more staff seats, priority support |
| Pro | Established seller/agency | Higher store and staff limits, advanced reports, integrations, API/webhooks where safe, priority support |
| Partner / Creator | Approved theme or template creator | Creator profile, theme submissions, licence management, sales/commission reports and payout ledger |

Final prices, limits and included features must be set in an admin-controlled plan catalogue after costs and support capacity are measured. Do not promise unlimited resources.

## Proposed fee model for testing (not active)

- Store sale commission: test a 5% default for Explorer, with lower rates for paid plans (e.g. 4%, 3%, 2%). These are commercial hypotheses only; validate margins, local law, payment-provider rules and seller feedback before launch.
- Theme marketplace: separate creator revenue share, for example creator 80% / platform 20%, disclosed per listing before submission and purchase. Do not silently change the split on an existing licence.
- Withdrawal: prefer passing through the actual provider fee with a clear receipt. If a separate platform withdrawal fee is introduced, test a small fixed or percentage fee with a cap, show the exact amount before confirmation, and make it admin-configurable. Do not stack a hidden withdrawal charge on top of a high sales commission.
- Seller subscription offer approved for product configuration: 4-day free trial after the first seller store is approved and activated; then USD $3 total for the next 2 months; then USD $28 per month. The $3 is one combined introductory charge for the full two-month period, not $3 per month. This schedule is display/configuration only until an eligible billing provider, checkout, renewal, cancellation, receipts and webhook reconciliation are implemented and tested. No charge is active today. No forced paid plan to access already-earned balances.
- Taxes: show tax treatment and invoices/receipts according to seller jurisdiction and qualified legal/accounting advice.

Do not activate the example percentages until the owner explicitly approves the final fee schedule and the payout provider supports the flow.

## Seller finance dashboard

Show a date-filtered ledger with:
- Gross eligible sales.
- Discounts funded by seller vs platform.
- Refunds, cancellations and chargebacks.
- Platform commission.
- Payment-provider fees.
- Withdrawal/payout fees.
- Tax/withholding fields only when legally configured.
- Pending balance (not yet cleared).
- Available balance (eligible for withdrawal).
- Reserved balance (refund/chargeback window or review hold).
- Paid-out balance and payout history.

Every line item has a stable transaction ID, order/payout reference, currency, timestamp, status and explanation. Totals reconcile to underlying orders and payouts. Support CSV export with privacy-safe fields.

## Payout lifecycle

1. Seller completes identity/business verification required by the selected provider and jurisdiction.
2. Seller adds an eligible payout destination; destination changes require re-verification and notification.
3. Eligible order is fulfilled and payment is captured/verified.
4. Funds enter pending/reserved state for a configurable risk/refund window.
5. Risk checks pass; funds move to available.
6. Seller requests withdrawal, sees amount, currency, fee, destination, expected processing window and net amount.
7. Server re-checks ownership, available balance, minimum/maximum, KYC, sanctions/risk flags, currency and provider support.
8. Payout request is idempotently created and enters review/queued/processing/paid/failed/reversed status.
9. Admin or provider confirms settlement; ledger records immutable debit/credit entries.
10. Failed payout returns funds to available only after provider reconciliation; never silently discard or duplicate a payout.

Initial launch can use manual admin-reviewed payouts with documented reconciliation. Do not pretend a manual payout is automated. Do not store full bank credentials or card numbers; use provider tokens or minimal masked destination details.

## Admin controls

- Create/edit/archive plan catalogue and fee schedule with effective dates.
- Configure eligible countries, currencies, payout rails, minimums, limits and review windows.
- Review seller verification and payout requests with role separation.
- Hold/release balances with reason codes and audit log.
- Refund/chargeback adjustments must reference the original order and reason.
- Export reconciliation report by date, currency, seller and status.
- Two-person approval for high-value or exceptional manual payouts.
- No admin may edit ledger history; corrections are compensating entries.

## Proposed data model (not yet a migration)

- seller_plans: plan key, display name, price, billing interval, feature limits, status and effective dates.
- seller_subscriptions: seller/store, plan, status, period start/end, cancellation metadata and provider reference.
- platform_fee_schedules: fee type, rate/fixed amount, currency, cap/floor, applicable plan/country, effective dates and approval metadata.
- seller_ledger_accounts: seller/store and currency; cached balances are derived/reconciled, not the sole source of truth.
- seller_ledger_entries: immutable debit/credit, amount, currency, entry type, source reference, idempotency key and timestamps.
- seller_payout_destinations: provider token/reference, masked label, country/currency, verification status and owner.
- seller_payout_requests: requested amount, fees, net amount, destination snapshot, status, reviewer and provider reference.
- seller_payout_events: immutable status transitions and reconciliation metadata.
- seller_verifications: minimum necessary KYC state/reference; do not store raw identity documents unless a compliant provider flow requires it.
- seller_fee_disclosures: versioned fee/plan terms accepted by seller with timestamp and terms version.

Use integer minor units for money (e.g. paisa/cents), never floating-point arithmetic. Every ledger entry is immutable and idempotent. Enforce store/seller isolation with RLS and server-side authorization. Only trusted server/RPC paths may post ledger entries; browser clients cannot set balances, fees, payout status or plan entitlement.

## Critical security and compliance requirements

- Separate marketplace theme creator proceeds from merchant customer-sale proceeds.
- Do not commingle first-party MÉZORIA store payments with tenant merchant funds.
- Do not describe MÉZORIA as holding deposits, escrow or providing a wallet until legal and provider review confirms the model is permitted.
- Payment provider must support the merchant's country, business type, settlement currency and marketplace/platform model; check split-payment and connected-account capabilities before designing automatic payouts.
- Verify webhook signatures, timestamps and replay/idempotency; never accept client-reported payment success.
- Enforce payout limits, velocity checks, account-change cooldown, risk holds, duplicate-request protection and audit trail.
- Add terms for seller eligibility, prohibited goods, refunds, chargebacks, reserves, negative balances, suspension, disputes and termination.
- Obtain jurisdiction-specific legal/tax advice before collecting fees, facilitating third-party sales or paying creators.

## Launch sequence

### Phase A — no-money simulation
- Build plan/fee catalogue in read-only/admin preview mode.
- Build ledger UI using seeded test fixtures clearly labelled DEMO, not real balances.
- Test rounding, refunds, partial refunds, duplicate webhooks and payout failures in a disposable environment.

### Phase B — manual payout pilot
- Select one supported country/currency and one verified payout method.
- Complete provider and legal review.
- Enable a small invited seller pilot with manual admin review, transparent fee disclosure and reconciliation.

### Phase C — automated payouts
- Only after provider connected-account/split-settlement support, KYC, webhook verification, fraud controls and reconciliation are tested.
- Add scheduled payouts, provider status sync, retries with idempotency and exception queue.

### Phase D — subscriptions and tiers
- Launch paid levels only after plan limits, cancellation, renewals, taxes, invoices and support policies are ready.

## Acceptance tests

- Seller A cannot read or alter Seller B's ledger, payout destination, plan or withdrawal request.
- Client cannot create a payout, increase available balance, set payment as verified or change commission.
- Pending/unverified/cancelled/refunded orders do not produce withdrawable earnings.
- Partial refunds proportionally reverse eligible commission according to disclosed rules.
- Duplicate webhook or retry cannot double-credit a sale or double-pay a withdrawal.
- Payout failure restores the correct amount exactly once after reconciliation.
- Fee preview equals the posted ledger amount; rounding is deterministic in minor units.
- Seller sees and accepts the exact fee/plan version before it takes effect.
- Admin hold/release, manual adjustment and payout approvals are audited.
- Reports reconcile by seller, currency, period and source transaction.

## Immediate next implementation task

First inspect existing payments/orders/refunds schema and current manual-payment lifecycle. Then design a ledger migration and UI behind feature flags in a disposable test database. Do not deploy payout code, activate charges, alter production balances or create live billing until explicit owner approval and provider/legal checks.