# MÉZORIA — payment account ownership & onboarding plan

This plan keeps checkout usable while the founder is not yet eligible to contract with a provider independently. It is an operational checklist, not legal or tax advice.

## Phase A — interim, parent/guardian-approved setup

- The named bank or wallet account holder remains the legal/account provider's account holder. Never label a parent/guardian's account as the founder's own account.
- Use a parent/guardian-owned facility only when the account holder knows about and expressly permits the activity, and the bank, wallet and payment provider terms allow the intended business use.
- Do not share or store account passwords, wallet PINs, OTPs, card numbers, CVV, or online-banking credentials in MÉZORIA.
- Keep a transaction register: order ID, amount, currency, payment channel, proof reference, reviewer, decision, timestamps, refund status and settlement reconciliation. Restrict access to payment proof.
- Keep manual payments in `pending_review` (or the existing equivalent) until an authorised reviewer independently confirms receipt. A screenshot or buyer redirect is not proof of settlement.
- Do not open a merchant account using another person's identity while presenting the founder as its owner. Do not bypass age, KYC, tax, or merchant eligibility checks.
- Before enabling any provider, confirm its current written terms for account holder age, parent/guardian involvement, business use, required documents, permitted products, settlement account ownership and refunds.

## Phase B — after the founder reaches the provider's legal age threshold

- Confirm the exact age, identity, tax and business-registration requirements with the selected bank, wallet, gateway and relevant authorities. Requirements vary by provider and can change.
- Open an eligible bank account in the founder's own name and complete any required tax/business registration before applying where required.
- Apply for a new merchant account in the correct legal name. Complete KYC and sandbox/certification; never reuse a parent's credentials or merchant identity.
- Add new credentials only to server-side secret storage. Never commit secrets to Git or expose them to browser code.
- Test a small controlled payment, webhook signature verification, refunds, chargebacks, reconciliation and settlement before switching production traffic.

## Phase C — controlled migration

1. Set a documented cutover date and temporarily pause new orders if needed.
2. Reconcile all old orders, pending proofs, refunds, disputes, fees and settlements against the old account holder's statements.
3. Keep the old account holder responsible for old-account transactions and records; do not silently rewrite historical ownership.
4. Change the active provider/account configuration only after the new merchant account is approved and end-to-end tests pass.
5. Update buyer payment instructions, receipts, privacy notices and support scripts; remove old payment instructions from checkout.
6. Monitor the first settlements and refunds, then close or disable the interim route only when no unresolved transactions remain.

## Release gates

- [ ] Account holder and business owner are represented accurately.
- [ ] Provider has confirmed age, guardian, KYC and business-use eligibility.
- [ ] Settlement destination is authorised by the provider.
- [ ] No credentials or sensitive payment data are stored in source code.
- [ ] Manual proof cannot mark an order paid without trusted review.
- [ ] New provider has passed sandbox, webhook, refund and reconciliation tests.
- [ ] Old transactions remain auditable after cutover.

**Important:** An account holder's permission does not override a provider's contract or local law. If a provider does not allow the interim arrangement, keep that payment method disabled and use an approved alternative.
