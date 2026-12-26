# MÉZORIA Payment Checkout — implementation notes

## Recommended checkout decision

**Build one MÉZORIA checkout UI with server-side provider adapters. Do not build a card processor ourselves.**

Primary Pakistan candidate: Safepay hosted checkout.  
Secondary Pakistan candidate: PayFast.  
Bank backup: Bank Alfalah Alfa Gateway.  
Additional candidates: NIFT ePay, MCB eGate and HBL IPG, subject to current merchant onboarding.

The SBP public authorised PSO/PSP list identifies NIFT, Avanza Premier/PayFast and Safepay as having e-commerce gateway commercial operations in its published list. Re-check the latest SBP list at onboarding; authorization is not a guarantee that a provider will approve MÉZORIA or support every product category. https://www.sbp.org.pk/PS/PDF/List-PSOs-PSPs.pdf

## What checkout should look like

1. Buyer enters email, country, billing details and shipping address only when physical goods require it.
2. Server creates a pending order and calculates all prices, currency, shipping, discounts and tax. Never trust client totals.
3. Buyer sees only methods enabled for that seller, currency, buyer country and merchant agreement.
4. Card payments use the provider's hosted checkout/redirect or hosted fields. MÉZORIA never stores PAN, CVV or OTP.
5. Wallet/QR/manual bank payments show approved merchant instructions or a provider-generated payment request.
6. Payment state changes only after a verified provider webhook or a trusted manual reconciliation action.
7. Fulfilment begins only after the correct amount, currency, order reference and final payment state have been verified.
8. Refunds and disputes create ledger events and reconcile against provider settlement reports.

## Pakistan method strategy

- Safepay: first integration candidate for hosted checkout, subject to approval and product/category acceptance.
- PayFast: second integration candidate; confirm the exact supported payment methods, international-card acceptance, rates, refunds and settlement in writing.
- Bank Alfalah Alfa: backup; its official page advertises instant merchant account options for individuals/sole proprietors as well as corporate onboarding.
- JazzCash Business and Easypaisa merchant: manual merchant/QR options now; API integration only with approved merchant credentials and documented callbacks.
- Raast P2M: use an approved merchant participant/acquirer flow. Never treat a static personal QR screenshot as an automatically verified online payment.
- Payoneer: do not offer as generic consumer cart checkout unless Payoneer explicitly approves that product and account use case.
- MCB eGate and HBL IPG: bank options to evaluate after eligibility; MCB's published FAQ requires a Pakistan-registered business and MCB business account; HBL's published FAQ has HBL account/business requirements. Verify current rules directly.

## International buyer support

- A Pakistan merchant's gateway may settle in PKR even when a foreign-issued Visa/Mastercard is accepted. Show the order currency and warn that the card issuer may apply FX conversion.
- Do not promise USD/GBP settlement to a Pakistani merchant unless the provider agreement explicitly supports it.
- For global merchants/sellers, each merchant must connect a gateway that is eligible for their country, legal entity, bank and business category.
- Marketplace split settlement/payouts require separate legal/provider approval and a proper seller ledger. Do not pool seller funds into a founder's personal wallet.

## Security and compliance

- API secrets only in Supabase Edge Function secrets or a server-side secret manager.
- Webhook signature verification over the raw request body; reject invalid signatures and replayed event IDs.
- Idempotency for checkout creation, capture, refund and webhook processing.
- Verify provider reference, internal order reference, amount, currency and merchant account before marking paid.
- Use integer minor units and snapshot the exchange rate, fees and pricing at order creation.
- Use least-privilege RPCs, RLS and immutable payment audit events.
- Never store card PAN/CVV, OTP, wallet PIN, banking password or raw authentication credentials.
- Rate-limit checkout, proof uploads and webhook endpoints; scan proof uploads and keep them in private storage.
- Daily reconciliation: orders vs provider transactions vs settlement bank credits vs fees vs refunds/chargebacks.
- Manual proof status is pending until staff verifies it. A screenshot is not payment confirmation.

## Before signing a provider

Ask for written answers on:
- Can a Pakistan-based sole proprietor/individual with CNIC and NTN onboard before company incorporation?
- Which products are allowed (SaaS subscriptions, digital downloads, AI credits, marketplace commissions, physical goods)?
- Visa, Mastercard, UnionPay, foreign-issued cards, 3DS, wallet, Raast P2M and recurring billing availability.
- Settlement currency, settlement delay, minimum payout, reserves and bank-account name requirements.
- Setup/monthly/per-transaction fees, FED/tax, refunds, chargebacks and dispute fees.
- Hosted checkout, sandbox, webhook signature method, idempotency and SDK support.
- Refund APIs, partial refunds, recurring subscriptions and international card acceptance.
- Whether MÉZORIA can process payments for third-party sellers or only its own sales.

## No live integration yet

This repository currently defines a provider-neutral public contract only. No real merchant credentials, API calls, webhook handlers or live charges have been added. Implement a provider adapter only after the merchant account and official API documentation are available. Never invent endpoints or use production secrets in browser code.
