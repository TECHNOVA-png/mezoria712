# MÉZORIA — Pakistan + international payment onboarding guide

Status: research-backed operational guide, checked 25 December 2026. Provider requirements and pricing can change; obtain written confirmation before applying. This is not legal, tax or banking advice.

## 1. The immediate minor/parent arrangement

The founder is under 18 until August 2027 (as currently planned). A parent's permission alone does not override a bank, wallet, gateway or card-network contract.

Before any parent-owned account is used for MÉZORIA:
- Ask the bank/wallet and gateway in writing whether a parent/guardian may be the merchant/account holder for this exact activity while the founder is a minor.
- Explain that the parent is the legal account holder and who owns/operates the brand, who controls fulfilment, and who receives settlement. Ask whether a written authorization, sole-proprietor declaration, guardian consent, or different legal structure is required.
- Confirm business-use permission, allowed products (digital downloads, online education, services, physical hoodies), refund/chargeback responsibility, transaction limits, settlement account title, and tax reporting.
- If they do not explicitly approve the arrangement, do not route business sales through that personal account. Keep that method disabled and use a provider-approved route.
- Never submit the parent's KYC while claiming the founder is the account holder or beneficial owner if that is untrue.

Do not upload identity documents or banking secrets to ChatGPT, GitHub, or MÉZORIA support chat. Submit only through the bank/provider's verified portal or branch.

## 2. What the parent may need to provide to the provider

Only what that provider requests:
- Parent's valid CNIC (front/back) and live identity/biometric verification.
- Parent-controlled phone number and email for account access, notices and OTPs.
- Bank account in the legally correct name plus a recent Bank Account Maintenance Certificate/IBAN evidence.
- Residential/business address evidence if requested.
- Merchant application and signed agreement by the actual authorized signatory.
- Brand website, public contact details, product/service description, order fulfilment, delivery, refund, cancellation, privacy and terms pages.
- Business/sole-proprietor declaration, NTN/tax certificate, registration certificate, partnership/company papers, or source-of-funds evidence where requested.
- Ownership/beneficial-owner and authorized-operator details exactly as they are.

The parent must personally control their credentials and approve/sign their own provider agreement. Never ask them to send OTP, PIN, password, CVV, full card number or online banking login to the founder or platform.

## 3. Pakistan provider comparison

### Safepay — first provider to contact
- Sandbox account can be created for technical learning; production payments require onboarding and KYC approval.
- Its published sole-proprietor/small-business/freelancer document list asks for proprietor CNIC/passport, a bank maintenance certificate for an account under the proprietorship/proprietor, and a valid NTN certificate.
- Its merchant agreement is signed by the authorized representative for the stated business type.
- Ask Safepay directly whether a parent-owned sole proprietorship is permitted for this minor-founder situation, and whether the parent's bank account, NTN and signatory details must all match.
- Public guidance: https://safepay.pk/signup
- Documents: https://safepay.helpscoutdocs.com/article/152-list-of-documents-you-need-to-provide-safepay
- Agreement signatory: https://safepay.helpscoutdocs.com/article/111-terms-of-service-and-use
- Website checklist: https://safepay.helpscoutdocs.com/article/79-website-checklist

### PayFast — second provider to compare
- Its current public FAQ advertises local methods and international Visa/Mastercard acceptance; local methods are Pakistan-only.
- The FAQ currently states NTN is mandatory for all merchants and lists a one-time setup fee. Confirm current fee, exact KYC checklist, refund support, settlement currency and international card restrictions directly before budgeting.
- Ask specifically whether a parent-owned registered/unregistered business can onboard while the founder is 17, and which person/entity owns the merchant contract.
- Public FAQ: https://premierpayfast.com/faqs/

### Bank Alfalah Alfa — alternative to ask
- The merchant self-onboarding page describes an individual/sole-proprietor merchant account with a monthly limit and biometric verification, plus a separate full merchant account route.
- This is not confirmation that a minor or a parent's personal account can be used for this brand. Ask the bank about guardian eligibility, business-use terms, limits, merchant category and settlement title.
- Portal: https://merchants.bankalfalah.com/merchantsignup/merchantselfonboarding/merchantselfonboarding

### UBL — bank acquiring option
- UBL's published payment gateway wizard asks for a UBL business account, merchant application and identity document; for sole proprietors it lists alternative evidence such as bank certificate, business registration, NTN/sales-tax, lease, ownership deed or a sole-proprietorship declaration.
- Ask UBL to confirm the exact current checklist, age eligibility, business-account title and whether international card acceptance is enabled for the proposed merchant category.
- Portal: https://ubldigital.com/Payment-Gateway-Wizard

### Faysal Bank — later comparison
- Published requirements include authorized-signatory identity documents, signed merchant data form/agreement, NTN and a Faysal Bank business account.
- This appears more suitable once the correct business/account structure is in place; confirm age and entity eligibility.
- Official page: https://www.faysalbank.com/business/digital-solutions/internet-payment-gateway

## 4. Global buyers: what "international" really means

Separate these questions:
1. Can a buyer in another country pay with their card?
2. Which currencies can checkout display and charge?
3. Which currency will the provider settle to the merchant?
4. Which countries, card types, products and business models are permitted?
5. Can the provider support marketplace split payments and third-party seller payouts?

A provider accepting international cards does not automatically mean USD settlement, every country, every card, or marketplace split payouts. Current Pakistan gateway candidates may charge international cards but settle in PKR; get written currency/FX/fee terms.

Recommended launch sequence:
- Pakistan: approved manual bank/wallet methods plus one approved local gateway.
- International first-party MÉZORIA products: activate card acceptance only after the selected provider confirms international buyers, permitted product categories, currency conversion, settlement, refunds and chargebacks.
- Marketplace sellers: do not collect third-party seller funds into a parent/founder's personal account. Require a provider that explicitly supports the platform/marketplace model, connected merchants or split settlement in the relevant countries. Until then, keep seller checkout/payouts in a controlled pilot or disabled.
- Payoneer is not assumed to be a universal website card gateway; use only eligible invoice/business-receipt workflows confirmed by Payoneer.

## 5. What MÉZORIA must display before a gateway review

- Legal merchant/account-holder name where required, brand name, contact email and customer support phone.
- Clear product descriptions, prices, currencies and delivery/fulfilment times.
- Shipping policy for physical products and country restrictions.
- Refund, cancellation, return, dispute and complaint process.
- Privacy policy, terms, seller terms and prohibited-products policy.
- HTTPS website, functioning checkout, no misleading claims, and accessible support.
- Accurate statements about who sells each item: MÉZORIA itself or an independent marketplace seller.

## 6. August 2027 ownership migration

After the founder reaches 18:
1. Confirm local age, identity, tax and business-registration obligations with FBR/SECP/bank/provider; turning 18 does not automatically create an NTN or company.
2. Open a bank account eligible for the selected business structure.
3. Apply for a fresh merchant account in the correct legal name; do not transfer a parent's login or KYC identity.
4. Complete sandbox, live approval, refund, webhook and settlement tests.
5. Reconcile every old transaction, pending order, refund, chargeback, fee and tax record under the old account holder.
6. Change payment instructions and provider configuration on a planned cutover date; keep old records and the parent responsible for old-account reconciliation.
7. Never migrate or rewrite old transaction ownership as if it had originally belonged to the new account.

## 7. Questions to send providers

1. Can a parent/guardian be the merchant/account holder for an online brand operated day-to-day by their 17-year-old child, with the parent's written consent and supervision?
2. What legal structure and exact KYC documents are required for this arrangement?
3. Must the settlement bank account title exactly match the merchant legal name?
4. Can the merchant sell digital downloads, online courses, professional services and physical apparel?
5. Are international Visa/Mastercard payments supported for Pakistan-based merchants? Which countries/cards are excluded?
6. Is settlement only PKR, or can the merchant receive USD/EUR? What FX spread, fees, reserves and settlement schedule apply?
7. Are refunds, partial refunds, chargebacks and recurring payments supported?
8. Do you support marketplace/connected-seller split settlements and seller KYC? If not, confirm that third-party seller funds cannot be routed through this account.
9. What are the setup, transaction, refund, chargeback, monthly and withdrawal fees?
10. What must be changed when the founder turns 18 and applies for their own merchant account?

## 8. Never do these things

- Never use fake country, fake company, borrowed identity or mismatched bank title.
- Never promise global checkout or USD settlement before written approval.
- Never store PAN, CVV, wallet PIN, OTP, passwords or raw bank login details.
- Never treat a screenshot or browser redirect as proof of a successful payment.
- Never enable a provider merely because its name appears in the MÉZORIA code.
