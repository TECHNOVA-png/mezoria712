# MÉZORIA Global Commerce Product Blueprint

Status: product requirements and delivery sequence  
Target market: Pakistan + international merchants  
Profit ambition: PKR 30–60 million net profit per month (ambition, not forecast or guarantee)

## Product thesis

MÉZORIA should become a global, multi-tenant commerce operating system for independent sellers, creators, educators and service businesses. It should help a merchant launch a storefront, sell physical and digital products, accept locally appropriate payments, fulfil orders, manage stock and suppliers, market products, understand true profit, and use AI tools without needing a collection of disconnected apps.

The platform is the recurring-revenue core. MÉZORIA-owned stores and content channels may validate features and create distribution, but their accounts, financials and brands must remain separate from platform finances.

## Commercial model

Build multiple revenue lines, each with clear accounting:

1. SaaS subscriptions: Free/Starter, Growth, Pro and Business tiers with transparent limits.
2. Transaction/platform fee: configurable by plan, disclosed before checkout, with refunds and chargebacks reflected in the ledger.
3. Paid themes and storefront add-ons: one-time and recurring licences, versioning and seller usage rights.
4. AI usage credits: metered by provider, model, duration/resolution and actual cost; margin and per-job caps.
5. Marketplace commissions: services, themes, digital products and approved supplier integrations.
6. Education: courses, cohorts, certificates and optional memberships.
7. Optional professional services: setup, migration, branding and store optimisation.

Do not count GMV, seller balances, pending payments, tax withheld, refundable deposits or uncollected invoices as MÉZORIA revenue or net profit.

## Monthly profit reality check

The ambition is PKR 30–60m net profit each month. Illustrative revenue needed before tax and financing costs:

| Net margin | For PKR 30m net profit | For PKR 60m net profit |
|---|---:|---:|
| 10% | PKR 300m/month | PKR 600m/month |
| 20% | PKR 150m/month | PKR 300m/month |
| 30% | PKR 100m/month | PKR 200m/month |

These are arithmetic scenarios, not a forecast. The operating dashboard must report revenue recognised, gross margin, payment fees, AI/provider costs, refunds, support, marketing/CAC, payroll, infrastructure, taxes and net profit separately. Growth must be gated by contribution margin and retention, not GMV alone.

## Global + Pakistan requirements

### Country and currency foundation
- Country directory with ISO country codes, region/state, postal rules, phone validation and supported/unsupported service flags.
- Store base currency and buyer display currency kept distinct; use an FX-rate provider with timestamp, source and rate snapshot on each order.
- Never silently convert seller balances. Payout currency, conversion fee and FX rate must be explicit.
- Locale-aware number/date formatting, translated storefront content, timezone-safe order timestamps and RTL-ready layout.
- Country-specific checkout rules, product availability, shipping restrictions, tax settings and required legal disclosures.
- Multi-warehouse and ship-from country support before claiming global fulfilment.

### Payments and seller settlement
- Provider adapter interface, not a hard-coded single gateway.
- Pakistan: manual bank transfer/wallet proof workflow initially; evaluate Raast-enabled merchant acquiring and licensed local gateways subject to merchant eligibility and provider approval.
- International: card/wallet providers only where the merchant's country, entity, bank account, product category and platform model are eligible.
- Separate payment intent, payment proof, verification, captured amount, fee, settlement, refund, dispute and payout states.
- Idempotency keys, webhook signature verification, replay protection, reconciliation reports and immutable audit events.
- Marketplace split payments and seller payouts only after legal/provider approval and a safeguarded ledger design. No platform custody or automated transfers by implication.
- Do not store card data, wallet PINs, OTPs or banking passwords.

### Shipping, tax and compliance
- Shipping zones, weight/dimension rules, carrier quotes, delivery estimates, tracking events, return labels and delivery exception handling.
- Cross-border duties/taxes disclosure where known; do not promise DDP or a delivery time without a carrier/provider contract.
- Merchant onboarding/KYC and beneficial-owner checks where required; seller identity and tax registration fields with role-based access.
- Configurable tax rules by jurisdiction, tax-inclusive/exclusive display, invoice numbering, tax reports and audit export. Never hard-code tax advice or assume a single Pakistan rate applies to every seller/product.
- Privacy/data export/deletion workflows, consent records, retention policy, breach response and access logs.
- Terms, privacy, refund/return, shipping, acceptable-use, AI-use and seller policy templates with country-specific review before launch.
- Fraud controls: velocity limits, suspicious order flags, address/email risk signals, proof reuse detection, account takeover protection and manual review queues.
- Accessibility, security testing, backups, disaster recovery and incident response.

## Core merchant product modules

1. Store creation, custom domain, SSL, theme marketplace, page builder, navigation, blog, SEO metadata, sitemap and structured data.
2. Product catalogue: physical, digital downloads, services, subscriptions, bundles, gift cards and configurable product options (size, colour, material, licence).
3. Inventory: variants, SKU/barcode, multiple locations, reservations, stock adjustments, purchase orders, supplier records, weighted-average/FIFO costing as selected, low-stock alerts and stocktake.
4. Checkout: shipping/tax calculation, discounts, coupons, abandoned-cart recovery, guest checkout, local payment options, order confirmation and fraud review.
5. Orders: fulfilment, split shipment, cancellation, partial/full refunds, return merchandise authorisation, exchanges, dispute tracking and customer notifications.
6. Customer CRM: profiles, consent, order history, segments, notes, support tickets, lifetime value and export.
7. Business finance: chart of accounts, double-entry journal, cashbook, receivables/payables, supplier settlements, payout reconciliation, fees, taxes, refunds, COGS and period close.
8. Analytics: gross sales, net sales, GMV, recognised revenue, contribution margin, CAC, LTV, repeat purchase, conversion funnel, refund rate and cohort retention.
9. Marketing: email/SMS integrations, coupons, referral/affiliate tracking, landing pages, social catalogue feeds, product SEO and campaign attribution.
10. Team: roles, least-privilege permissions, approval thresholds, activity log and staff invitations.
11. Import/export: CSV templates, product/order/customer migration, validation preview, rollback and exportable audit records.
12. API/webhooks: documented versioned API, signed webhooks, rate limits, API keys with scopes, rotation and usage logs.

## AI Studio (provider-agnostic)

Use an adapter/registry so the product is not locked to one API:
- Text-to-video, image-to-video, product ad, multi-scene storyboard, short-form video, voiceover, captions and resize/export.
- Image generation/editing, background removal, product photography enhancement and ad creative variations.
- Product descriptions, SEO metadata, translations, FAQ/support drafts, campaign plans and email drafts.
- AI support assistant grounded in the seller's own catalogue, policies and order permissions.
- Seller analytics assistant with read-only access by default; financial/order mutations require explicit confirmation and permission checks.
- Store/theme assistant that proposes changes and previews them before publishing.
- Provider/model registry stores capabilities, supported countries, output limits, pricing and availability.
- API secrets only in server-side secrets vault/Edge Functions; never expose provider keys in browser bundles.
- Asynchronous job queue with idempotency, retries, timeout, cancellation, moderation, output storage and deletion controls.
- Credit ledger: reserve estimated credits, settle actual usage, release unused reservation, cap per job/user/day/month, prevent negative balances and show provider cost/markup.
- Never claim an output is generated until provider completion is confirmed. Show failed/refunded job status accurately.
- Keep AI video providers replaceable; OpenAI Sora API must not be assumed available. Verify current provider docs, country access and pricing before enabling a model.

## Marketplace and ecosystem
- Theme/template marketplace with creator verification, version history, compatibility tests, licence terms, reviews and revenue-share ledger.
- Services marketplace with portfolios, scoped briefs, quote/contract milestones, escrow only if a compliant licensed provider is available, delivery acceptance and dispute workflow.
- Digital product marketplace with creator verification, malware scanning, private object storage, signed expiring download URLs and piracy/abuse reporting.
- Supplier directory and integrations with explicit seller consent; supplier quality, delivery performance and returns metrics.
- Affiliate/partner programme with fraud-resistant attribution, clear commission rules, hold period, reversals for refunds/chargebacks, tax/KYC checks and payout eligibility.
- Education/academy as an optional vertical, not forced into every merchant's main navigation.

## Platform operations and trust
- Super-admin console for seller onboarding, risk queues, disputes, abuse reports, plans, feature flags, fees, provider health and audit history.
- Tenant isolation enforced in database policies and server functions; never trust a client-supplied store_id without membership checks.
- Separate platform ledger from seller ledger; double-entry accounting for platform fees, seller payable, provider fees, refunds and payouts.
- Monitoring for uptime, queue lag, failed webhooks, payment mismatch, AI cost spikes and suspicious account activity.
- Backups with restore drills, dependency scanning, secret rotation, vulnerability response and production release checklist.
- Support centre, status page, incident communication and searchable documentation.

## Delivery order

### P0 — correctness and trust (before public launch)
- Verify tenant isolation/RLS and server-side authorization for every seller RPC.
- Complete refunds, partial refunds, returns and order status consistency.
- Replace profit estimates with a double-entry ledger and reconciled settlement model.
- Add variants and inventory reservation correctness.
- Add seller/customer terms, privacy, refund/shipping policies, tax data export and audit logs.
- End-to-end tests for signup, store creation, product publish, checkout, payment proof, verification, fulfilment, refund and payout review.

### P1 — launch-ready commerce
- Storefront SEO, custom domains, theme/page builder, mobile performance and accessibility.
- Country/currency/locale foundation; supported-country matrix and checkout availability.
- Shipping zones, carrier adapter, delivery estimates and tracking.
- Product variants, bundles, coupons, abandoned cart, customer CRM and notifications.
- Seller subscription plans, billing state, usage limits and platform fee transparency.

### P2 — growth and differentiation
- Theme and digital product marketplaces, affiliate attribution, service marketplace.
- Provider-agnostic AI Studio with cost controls and limited beta.
- Marketing integrations, analytics cohorts, import/migration tools and public API/webhooks.
- Multi-location inventory, purchase orders, supplier performance and advanced reports.

### P3 — scale
- Native mobile apps after responsive PWA validation.
- Multi-warehouse, B2B/wholesale, multi-store portfolio, advanced tax integrations and regional payment providers.
- AI shopping/search integrations only with permissioned product feeds, checkout standards and fraud controls.
- Enterprise plans, SSO, audit exports and dedicated support.

## Launch gates and metrics

Do not open a country/provider until its eligibility, contracts, support, tax and refund path are confirmed. Do not turn on AI models until price, region, output policy, latency, storage and unit economics are tested.

Track weekly:
- Activated stores, time to first published product, time to first paid order.
- 30/90-day active sellers, seller churn, subscription MRR and expansion MRR.
- GMV separately from platform revenue and seller payouts.
- Conversion rate, checkout failure rate, payment success rate and settlement delay.
- Refund/chargeback/fraud rate, on-time fulfilment and support response time.
- AI cost per completed job, credit margin, failed-job rate and repeat usage.
- CAC, payback period, LTV, gross margin and net profit by product line and country.

## Evidence notes (research checked 25 Dec 2026)

- DHL's 2026 ecommerce report highlights cross-border demand, delivery-related cart abandonment, payment choice and the need to make AI useful and trustworthy: https://www.dhl.com/global-en/microsites/ec/ecommerce-insights/insights/reports/2026-ecommerce-trends-report.html
- Pakistan's Second National E-Commerce Policy draft highlights payment interoperability, logistics, cross-border trade, privacy and cybersecurity: https://www.pcs.gov.pk/news-detail/pakistan-finalizes-second-national-e-commerce-policy-accelerate-digital-economy-growth
- FBR's Finance Act 2025 circular describes Pakistan's e-commerce withholding framework; implementation must be reviewed against current law and the seller's facts: https://download1.fbr.gov.pk/Docs/2025841183918948CircularNo01of2025-26IncomeTax.pdf
- Pakistan corporate tax/e-commerce summary: https://taxsummaries.pwc.com/Pakistan/Corporate/Taxes-on-corporate-income
- 2026 marketplace seller research reports a strong focus on margin, AI operations and reducing manual work: https://www.channelengine.com/en/blog/2026-marketplace-seller-research-findings-profitability-and-ai

This document is a product/engineering blueprint, not legal, tax or investment advice. Obtain qualified local advice and provider approval before enabling regulated payment, tax or marketplace-custody flows.
