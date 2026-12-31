# MÉZORIA manual release checklist

Do not deploy until the automated workflow is green and these checks pass against the final preview build.

## Responsive shell
- [ ] Verify 360 px, 390 px, 768 px, 1024 px, 1280 px and 1440 px widths.
- [ ] Header contains only Home, Shop, Academy, Affiliate, Sell and Blog.
- [ ] Mobile drawer opens, closes, traps no focus, and all links work.
- [ ] Opportunities launcher does not cover cookie settings, checkout actions or footer content.
- [ ] No horizontal page overflow; only intended tab bars and navigation rails scroll horizontally.

## Shop and product detail
- [ ] Product cards show correct image, title, price and stock state.
- [ ] Physical products are restricted to Pakistan.
- [ ] Variant selection updates price/availability and prevents unavailable combinations.
- [ ] Product video loads only on the product page, has native controls and does not autoplay.
- [ ] Product gallery images have useful alt text and do not shift layout while loading.

## Checkout and payment
- [ ] Only server-enabled payment methods are shown.
- [ ] Pakistan methods match the current admin configuration.
- [ ] International checkout stays blocked when no international method is configured.
- [ ] COD is offered only for Pakistan-only physical carts.
- [ ] Checkout retry keeps its idempotency reference and does not create duplicate orders.
- [ ] Payment proof remains private; digital access is not unlocked before admin approval.
- [ ] A rejected payment does not incorrectly restock delivered COD orders.

## Customer account
- [ ] Customer can see only their own orders, downloads, support tickets and notifications.
- [ ] Downloads require approved payment and valid signed access.
- [ ] Support ticket replies and status changes show safe errors on network failure.

## Seller workspace
- [ ] Non-sellers cannot access seller tools.
- [ ] Approved seller can manage their own draft, in-review and published store only.
- [ ] Suspended and archived stores are blocked from store operations.
- [ ] Owner can still access billing recovery while store operations are paused.
- [ ] Manager/staff cannot see owner-only billing, payout or private proof data.
- [ ] Subscription schedule displays 4 free days, $3 total for the next 2 months, then $28/month.
- [ ] Subscription payment proof is private and requires admin review; no automatic charge is implied.

## Admin workspace
- [ ] Only the selected admin module mounts; switching modules does not retain stale forms.
- [ ] Seller subscription, payout, domain and payment review pages are reachable.
- [ ] Admin can access private payment proofs; non-admin users cannot.
- [ ] Raw transaction references, user IDs and backend exception messages are not exposed in activity logs or UI.
- [ ] Admin changes are reflected in the customer/seller views after refresh.

## Academy and instructor
- [ ] Student sees only their enrolled courses, lessons, progress and certificates.
- [ ] Instructor sees only assigned classes and learner records permitted by role.
- [ ] Course files remain private and unlock only after approval.

## Accessibility and reliability
- [ ] All interactive controls work with keyboard only.
- [ ] Focus indicator is visible and contrast is sufficient.
- [ ] Reduced-motion preference is respected.
- [ ] Loading, empty, success and error states are present.
- [ ] Broken links, dead buttons, empty form submissions and failed network requests are handled.
- [ ] Browser console contains no credentials, payment instructions, private identifiers or raw backend errors.

## Release gate
- [ ] TypeScript checks pass.
- [ ] Dependency vulnerability audit passes.
- [ ] Security, RLS, seller, checkout, dashboard and admin regression audits pass.
- [ ] Production bundle credential scan passes.
- [ ] Lighthouse performance, accessibility, SEO and best-practices checks are reviewed.
- [ ] No deployment occurs until all applicable checks are complete.
