# MÉZORIA — Free access, paid growth, advertising and app roadmap

## Commercial promise
- Keep a useful Free tier available so new creators and merchants can start without a subscription.
- Charge for higher usage, advanced operations, premium themes, marketplace sales, team/automation capabilities and AI generation credits.
- Ads are an additional revenue stream, not a substitute for a useful product. Ads must be clearly labelled and never disguised as MÉZORIA recommendations.
- Never show ads inside checkout, payment proof, account security, admin, seller finance or other sensitive workflows.
- Do not sell personal data or target ads using private messages, payment records, order details or sensitive attributes.

## Suggested plan structure (prices and limits require product validation)
- Free: one starter storefront, core catalogue, basic order handling, limited storage/usage, community documentation; may see clearly labelled ads on eligible public/free surfaces.
- Creator: more products and storage, digital products, basic analytics and custom branding controls.
- Growth: advanced storefront, marketing, integrations, team access and higher usage limits.
- Business: multiple stores, advanced permissions, exports, automation, priority support and larger quotas.
- Enterprise: negotiated limits, SSO, audit exports, support commitments and custom integrations.
- AI credits are metered separately by model/provider, resolution, duration and completed output. Free monthly credits, if offered, must be capped by a budget.
- Premium themes and marketplace add-ons can be sold separately; licence and refund rules must be visible before purchase.

Do not publish prices or promise unlimited AI until cost, payment fees, tax, support and contribution margin are measured.

## Revenue sources
1. SaaS subscriptions.
2. Transparent platform fee on successful transactions, with refunds/chargebacks reversing the applicable fee.
3. Theme/template licences and premium storefront add-ons.
4. AI generation credits with provider cost and margin monitoring.
5. Marketplace commission on approved themes, digital products and services.
6. Optional creator/education products and paid professional services.
7. Clearly disclosed advertising placements on eligible free/public pages.

GMV, seller funds, pending payments, sales tax, payment reserves and seller payouts are not MÉZORIA revenue.

## Advertising controls
- Start with first-party sponsorship placements or a vetted ad network only after consent, privacy, legal and brand-safety review.
- Maintain an explicit placement allowlist: public learning/resource pages, public marketplace discovery pages and selected public editorial content.
- Block ads on login, signup, checkout, order confirmation, payment upload, wallet/payout, seller financial dashboards, admin, support conversations and account settings.
- Label each placement "Advertisement" or "Sponsored".
- Apply regional consent requirements, age-appropriate restrictions, frequency caps, category exclusions and ad reporting.
- Never place third-party ad scripts on pages containing payment forms or private customer data.
- Ads must not influence search ranking or organic product recommendations unless explicitly marked sponsored.

## Payment integration strategy
- Architecture is provider-agnostic. Each adapter must declare supported merchant countries, seller legal types, buyer countries, currencies, card networks, wallet rails, settlement currencies, refunds, disputes, webhook verification and onboarding documents.
- Current manual methods: bank transfer, JazzCash and Easypaisa only where account terms permit business receipts; retain transaction reference, proof file in private storage, reviewer, decision and audit trail.
- Payoneer: use only for the account features and commercial transaction types approved for the user's account. Payment Requests are not assumed to be a consumer-cart acquiring gateway.
- Visa/Mastercard: process only through an approved acquiring bank/payment gateway. MÉZORIA must never store PAN/CVV. Hosted checkout/tokenisation is preferred.
- Candidate providers for later review: MCB eGate, Bank Alfalah Alfa, JazzCash Business, Easypaisa merchant services and other licensed providers. No provider is enabled until written eligibility, fees, settlement, refund and integration terms are confirmed.
- Do not use personal accounts to disguise business volume or circumvent KYC/merchant rules. A personal wallet is not automatically a merchant gateway.
- Provider credentials live only in server-side secrets; webhook signatures and idempotency are mandatory.
- Reconcile every payment, fee, refund and settlement against a ledger. Never mark a payment paid from a browser redirect alone.

## Business registration milestone
Target window supplied by founder: 10–20 August 2027. Treat as a planning target, not a promise that any provider will approve an account. Before that window, prepare legal structure options, business name availability, business address, ownership/beneficial-owner records, tax registration questions, bank documentation, privacy/terms/refund/shipping policies and forecast transaction volumes. Obtain Pakistan legal/tax advice before selecting entity type or filing. Re-check provider eligibility and current law immediately before registration.

## App strategy
- Phase 1: installable responsive PWA (this repository) using the same React app and Supabase backend.
- PWA offline support is intentionally limited to the public app shell. Authentication, private records, payments, checkout mutations and seller data remain network-only.
- Phase 2: validate install prompts, push notification permission, deep links, app update lifecycle and Android/iOS device behaviour.
- Phase 3: native React Native/Expo clients after core PWA workflows are stable. Reuse API contracts and shared business logic; do not duplicate authorization in the mobile client.
- Mobile release requires signed builds, privacy disclosures, app-store policy review, crash monitoring, secure token storage and end-to-end payment tests.

## Launch gates
- Free plan quotas and paid prices tested against actual cost-to-serve.
- Ads consent, placement allowlist and privacy policy reviewed.
- Payment providers approved in writing; sandbox and live tests completed.
- Refunds, disputes, seller payouts and financial ledger reconciled.
- PWA install/offline/update tests on Android and iOS browsers.
- No production payment or bank account activation without owner approval.
