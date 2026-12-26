# MÉZORIA browser QA matrix

This checklist is the manual browser pass required before the feature branch is approved for launch. CI static audits and the production preview HTTP smoke test do **not** replace these checks.

## Test environments
- Chromium desktop: 1440 × 900 and 1280 × 800
- Tablet: 768 × 1024 (portrait) and 1024 × 768 (landscape)
- Mobile: 390 × 844 and 360 × 800
- Also check keyboard-only navigation and reduced-motion preference.

## Public browsing
- [ ] Home page loads with no uncaught browser-console errors.
- [ ] Every header, footer and mobile-menu link reaches the intended route.
- [ ] Direct URL refresh works on every public route.
- [ ] Shop loading, populated, empty and backend-error states are distinguishable.
- [ ] Product details handle missing, unpublished and unavailable products.
- [ ] Contact form validates required fields, email format and long input.
- [ ] External links use safe target/rel behavior and open the expected destination.
- [ ] Images have useful alternative text or are explicitly decorative.
- [ ] No horizontal overflow at any target viewport.

## Navigation and accessibility
- [ ] Skip link is first keyboard focus target and moves focus to main content.
- [ ] Mobile navigation opens/closes by button and Escape.
- [ ] Closed mobile navigation cannot receive keyboard focus.
- [ ] Focus indicators remain visible on links, buttons and form controls.
- [ ] Dialogs/drawers expose correct accessible names and expanded/hidden state.
- [ ] Reduced-motion setting suppresses nonessential motion.
- [ ] Text zoom at 200% does not hide essential actions.

## Authentication
- [ ] Register validates input and prevents duplicate submission.
- [ ] Existing-account login succeeds with a dedicated test account.
- [ ] Incorrect credentials show a safe, useful error.
- [ ] Forgot-password flow does not disclose whether an email is registered.
- [ ] Password reset link returns to the correct site route.
- [ ] Sign-out clears authenticated navigation and dashboard access.

## Customer account
- [ ] Signed-out visitor is prompted to sign in on protected dashboard routes.
- [ ] Customer A cannot read or mutate Customer B notifications, tickets, orders or memberships.
- [ ] Notification read-one and read-all states update correctly.
- [ ] Order history distinguishes pending, verified, rejected and cancelled states.
- [ ] Support ticket creation and status refresh work for the signed-in customer.
- [ ] Membership and course progress show correct empty/loading/error states.
- [ ] Downloads appear only after server-side payment approval and use expiring signed URLs.

## Checkout and payment safety
- [ ] Cart survives refresh and handles unavailable local storage gracefully.
- [ ] Checkout rejects empty, oversized and unsupported payment-proof files.
- [ ] Transaction reference length and required fields are validated.
- [ ] Repeated submit does not create duplicate orders.
- [ ] JazzCash and Easypaisa instructions match the approved site settings.
- [ ] Test only with a dedicated test account and a clearly labelled non-production/test payment.
- [ ] Confirm no customer download is granted before an admin verifies proof.
- [ ] Do not perform a live payment, approve a real order or alter production customer data during QA.

## Admin
- [ ] Non-admin account cannot open admin routes or invoke admin mutations.
- [ ] Admin overview loads expected counts and useful empty/error states.
- [ ] New order/payment/enrolment/affiliate/refund events appear while feed is open.
- [ ] Sound and browser-notification preferences behave as labelled.
- [ ] Admin can update a test support ticket and sees failure rollback.
- [ ] Admin payment review checks proof and product-file availability before approval.
- [ ] Admin changes are verified against a dedicated test record only.

## Release sign-off
- [ ] CI workflow passes on the exact PR head commit.
- [ ] Production build and bundle credential audit pass.
- [ ] Manual desktop/tablet/mobile pass completed and screenshots recorded.
- [ ] Authenticated customer and admin flows completed with dedicated test accounts.
- [ ] Product files and payment destination details verified before accepting orders.
- [ ] Domain, environment variables, Supabase redirect URLs and production deployment settings reviewed.
- [ ] PR reviewed and explicitly approved before merge; deployment separately approved.

## Current automation boundary
The repository currently has source-level regression audits and a production preview route smoke test. These are useful automated checks, but they do not execute a real browser, authenticate test users, inspect visual layout, or prove a live Supabase payment workflow. Do not mark the manual items complete based on CI alone.

## Automated Playwright smoke coverage
The CI browser smoke script is `scripts/browser-smoke.mjs` and runs against the built Vite preview. It currently checks:
- Direct HTTP navigation and rendered application shell on 31 route paths, including a not-found probe.
- Four viewport sizes: 390 × 844, 360 × 800, 768 × 1024 and 1024 × 768.
- Horizontal document overflow at each target viewport.
- Mobile menu open/close state, Escape-key dismissal, focus remaining on the menu toggle, `aria-hidden` state, native `inert` behavior and Tab skipping the closed drawer.
- Skip link is the first keyboard focus target and moves focus to `#main-content`.
- Reduced-motion emulation disables the skip-link transition.
- Login and registration forms reject missing fields and passwords shorter than eight characters; valid local QA values pass native validation. Password-reset requires a valid email and does not expose a password field. No credentials are submitted and no auth requests are triggered.
- Contact form independently rejects short messages and malformed email while the other fields are valid, and accepts valid local QA values without sending a message.
- Customer order payment-proof UI enforces supported file MIME types, non-empty/10 MB size bounds, trimmed 4–120 character transaction references, and disables concurrent submissions while an order action is in flight.
- Uncaught browser page errors during the exercised routes.

This is an unauthenticated UI smoke test. It does not submit credentials, contact a real customer, create orders, upload payment proofs, approve payments, verify signed downloads, or prove backend authorization. The manual checklist above remains required for those scenarios. The workflow pins its browser runner to Ubuntu 24.04 and Playwright 1.58.2 for reproducible Chromium installation.
