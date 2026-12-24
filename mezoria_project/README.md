# MÉZORIA

React + Vite + TypeScript + Supabase storefront.

## Local setup
1. Install Node.js 20.19+ or 22.12+.
2. Run `npm ci` from this folder.
3. The local `.env.local` file is configured for the connected MÉZORIA Supabase project. It contains only the public publishable key; never use a service-role key in frontend code.
4. Run `npm run dev`.
5. Before deployment, run `npm run build` and `npm run lint`.

## Store and payment flow
- Shop and product detail pages fetch published products from Supabase.
- Digital products without a private customer download file are shown as preparing and cannot be added to cart.
- Checkout creates orders through the `create-order` Edge Function, uploads proof to the private `payment-proofs` bucket and submits it for manual review.
- Admin approval checks that payment proof and every digital product's customer file exist before granting download access.
- Customer downloads are delivered with short-lived signed URLs by `get-my-downloads`.
- Referral URLs use `?ref=CODE`; the click is recorded and the referral code is carried into checkout. The database commission trigger records eligible commission when an order becomes paid.

Never publish private download files in the public folder. Never add a Supabase service-role key to frontend environment variables.

## Verification and release QA
- Current automated checks and their scope: see [TEST-STATUS.md](./TEST-STATUS.md).
- Complete the [browser QA matrix](./BROWSER-QA-MATRIX.md) with dedicated test accounts before approving release.
- CI audits do not replace real browser, responsive, authenticated customer/admin, or payment-flow testing.
