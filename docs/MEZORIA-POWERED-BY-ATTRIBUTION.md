# MÉZORIA — Powered-by Attribution

**Status:** reusable frontend component and product specification only. It is not yet mounted on a live seller storefront because public multi-tenant storefront publishing is not implemented.

## Product behaviour
- Show a discreet “Powered by MÉZORIA” credit in the footer of every published seller-owned storefront.
- Keep typography and spacing compatible with the active theme; use a low-contrast but readable treatment, never a blocking badge, pop-up or overlay.
- Make the attribution link to the canonical MÉZORIA platform URL supplied by trusted storefront configuration.
- Render on public storefront pages, including store home, collection and product pages. Do not add it to private seller admin, editor previews, customer account pages or payment-provider pages.
- Keep the credit outside seller-editable page blocks and theme JSON so normal content edits cannot remove it.
- The reusable component accepts only absolute HTTP(S) URLs and uses safe external-link attributes. A missing or invalid URL renders a non-clickable credit rather than linking to an unsafe destination.
- Support keyboard focus, screen readers, narrow screens, dark/light themes and reduced-motion settings. The attribution itself must not require animation.

## Plan and seller fairness
- Default policy: attribution remains enabled for all plans at launch.
- Do not invent a paid “remove branding” entitlement until pricing, seller terms and plan entitlements are explicitly approved.
- If a future plan changes attribution rules, enforce that entitlement from trusted server-side store configuration; never trust a browser toggle.
- Disclose the attribution in seller onboarding and seller terms before a seller publishes a store.

## SEO and analytics
- Do not add keyword stuffing or hidden links.
- Use a normal crawlable link to the canonical MÉZORIA homepage.
- Attribute clicks with privacy-respecting aggregate analytics only after the platform analytics/consent policy is defined. Do not place personal data in query strings.
- The seller’s own canonical URLs, page titles, descriptions and structured data remain independent.

## Implementation boundary
The reusable component is at src/components/studio/PoweredByMezoria.tsx. The actual storefront renderer must pass a trusted canonical platform URL and mount it in the shared public storefront footer. Do not claim the feature is live until a published storefront route exists and an end-to-end test verifies it.

## Acceptance checks
1. Attribution appears exactly once on each public seller storefront page.
2. Attribution is absent from private seller tools and third-party checkout pages.
3. Seller page-block edits cannot delete or duplicate it.
4. Link destination is the configured canonical platform URL, not seller-controlled input.
5. Only HTTP(S) destinations are rendered as links.
6. Keyboard and screen-reader users can identify and activate the link.
7. Mobile layouts do not overflow or cover content.
8. Every theme inherits the shared footer treatment without executing uploaded JavaScript.
9. No removal toggle appears until an approved plan entitlement exists.
10. Automated checks and a real browser storefront smoke test pass before release.
