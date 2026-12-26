# Academy international checkout — implementation and release gate

## Confirmed parity gap

General product checkout already selects PKR for Pakistan and USD for other countries, and uses the configured Payoneer option for international manual payments. Physical products and COD remain Pakistan-only.

Academy checkout is different today:
- `create-course-order` rejects every country other than PK.
- Its payment-method allowlist contains JazzCash, Easypaisa and bank transfer only.
- `create_course_order_atomic` accepts only those methods, stores PKR totals, and hardcodes `country_code = PK`.

Do not add a client-side country selector or remove the Edge Function country check alone. That would create a misleading checkout and the database RPC would still reject or misrepresent the order.

## Required paired change

Create the next SQL migration with the Supabase CLI command `supabase migration new academy_international_course_checkout` (do not hand-invent its timestamped filename). Then update the RPC and Edge Function together.

The RPC contract must accept explicit country and currency, validate the canonical course price under a row lock, calculate the payable total server-side, persist matching order/payment currencies and metadata, preserve idempotency and pending-order reuse, and allow only:
- PK: enabled JazzCash, Easypaisa or bank transfer in PKR.
- Non-PK: Payoneer only, in USD, only when Payoneer is enabled and instructions are configured.

For a PKR-priced course sold internationally, convert using the server-configured USD/PKR rate and round consistently. For a USD-priced course sold in Pakistan, convert to PKR. Never trust a client-submitted amount, currency, country or exchange rate.

Manual proof submission and explicit admin verification remain mandatory before enrolment. Affiliate commission creation must remain idempotent and use the finalized order currency. Existing pending orders must be returned with their original country, currency, payment method and instructions.

Physical hoodie checkout and COD must remain rejected outside Pakistan.

## Required regression cases

- Pakistan PKR + each enabled local method.
- International USD + Payoneer.
- Disabled/missing Payoneer instructions.
- Currency, country, rate and total tampering.
- PKR-priced and USD-priced courses in both markets.
- Duplicate request key and reused pending order preserve original terms.
- Proof required; no enrolment before admin approval.
- Affiliate conversion and commission retries are idempotent.
- International physical products and COD remain rejected.

## Environment limitation

The current working runtime has no Supabase CLI and no linked local database, and no staging project has been approved. Therefore the paired migration cannot be generated and validated safely here. Do not apply SQL to production or deploy only one side of the contract. Generate the migration from the local repo with the CLI, then validate it against a disposable local Supabase stack or approved staging project before release.
