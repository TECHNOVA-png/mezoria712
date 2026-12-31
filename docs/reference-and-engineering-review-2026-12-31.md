# MÉZORIA reference and engineering review

Date: 2026-12-31
Branch: `feature/mezoria-shop-completion-20261227`

## Email material reviewed

### 2026-12-26 product and brand material
- Two vertical hoodie product films show front/back garment presentation, worn-product views, close-up branding and cinematic streetwear scenes.
- The attached MÉZORIA After Hours PDF is an editorial brand direction: restrained typography, strong negative space, dark premium art direction and a consistent collection identity.
- The Toons Culture PDF contains five product concepts and front/back print guidance. Treat it as product content, not as a dashboard design reference.

### 2026-09-26 and 2026-09-28 video material
- The laptop screen recordings show a Canva brand-identity board for NOIR Coffee: logo variations, color palette, typography, packaging, product photography and social creative. Use the *brand-system presentation* approach as a reference, not the coffee brand itself.
- The short design-tool recordings show poster/product-art composition and image layout work. They are useful for visual asset preparation and editorial consistency, not direct evidence of an admin-dashboard layout.
- No inspected attachment in these email threads provides a complete admin or customer dashboard walkthrough. Do not invent dashboard requirements from these clips.

### Vibe-coding and AI-builder emails
- The 2026-07-15 Lovable email describes prompt-driven product building as “vibe coding.” It is a marketing explanation of the workflow, not a software quality or security standard.
- The 2026-10-15 Google AI Studio email promotes AI-assisted full-stack app generation. Treat its “production-ready” positioning as a product claim, not proof that generated code is secure, correct or maintainable.
- MÉZORIA may use AI to accelerate implementation, but AI output is only a draft until reviewed, typed, tested, security-checked and validated against real user workflows.

### 2026-12-20 website development and design prompt pack
The 100-prompt pack covers sitemap and user journeys, mobile-first UX, accessibility, design systems, Shopify structure, maintainable code, security, SEO, performance, maintenance and deployment. Its quality-check pages explicitly say AI output is a starting point, not a guarantee; verify facts, originality, brand fit, privacy, platform rules and technical claims. It also warns against entering passwords, private customer information, payment details or confidential business data into tools without understanding their data controls. Use this as the project’s engineering checklist, not as code to copy blindly.

## Design direction to apply

- Keep the MÉZORIA palette: burgundy `#4B1024`, near-black `#10090D`, champagne gold `#C5A477`, and cream `#F5EBDD`.
- Use editorial product photography and real product films with deliberate cropping, readable typography and restrained motion.
- Product films belong on product detail pages with native controls, no autoplay, and a clear poster image.
- Storefront/catalogue pages should prioritize product imagery, price, variant clarity and a simple purchase path.
- Dashboard references must be based on actual workflows and usability, not decorative AI-generated panels or fabricated metrics.

## Engineering quality requirements

- Keep privileged actions behind server-side authorization and Supabase RLS; browser role checks are only navigation gates.
- Do not expose backend exception messages, credentials, payment references or private customer identifiers in user-facing UI or logs.
- Mount only the selected admin workspace; load large dashboard modules on demand.
- Keep mobile navigation scrollable and keyboard accessible; respect reduced-motion preferences.
- Validate upload MIME types and size limits, use admin-only write policies, and clean up failed uploads.
- Keep checkout totals and payment state server-authoritative, preserve idempotency on uncertain retries, and never unlock digital content before payment approval.
- Run TypeScript, dependency, route, accessibility, privacy, checkout, seller, academy and release regression checks before deployment.

## Changes implemented from this review

- Product video upload, replacement and removal controls added to the Admin Product Manager.
- Public-read/admin-write product video bucket configured with MP4, WEBM and MOV allowlist and 25 MB limit.
- Admin workspace sections now mount only when selected.
- Admin modules, seller dashboard, learner workspace, instructor workspace, shop, academy, services and affiliate pages are being split into on-demand chunks.
- Added responsive workspace navigation styles and regression coverage.
- Homepage hero now references the optimized WebP asset.
- MÉZORIA assistant code is deferred until the user opens its launcher.
- Seller subscription billing has a dedicated owner-verified route; the owner dashboard remains reachable for overdue billing recovery while store-operation routes stay gated. Admin has a separate subscription payment review workspace.

## Checkout configuration observed during review

The public payment-method RPC currently reports JazzCash and Easypaisa enabled for Pakistan. No international payment method is enabled at the time of this review, so international checkout must remain unavailable until Payoneer instructions are configured in the admin payment settings. The public RPC returns method names only, never account destinations or payment instructions.

## Remaining technical debt

The app still has a legacy-heavy `App.tsx` route shell and overlapping historical CSS rules. Route-level lazy loading and active admin-module mounting are improved, but this is not yet a fully separated domain architecture. Next engineering pass should extract the remaining checkout, product-management and dashboard shells into focused modules, consolidate duplicate CSS, reduce legacy `any` usage and review the non-blocking ESLint baseline. Do not describe the platform as fully production-ready until this cleanup and the manual release checklist are complete.

## Content handling

Email product videos, product artwork and course PDFs are reference/catalogue assets. Do not publish or upload them into the live catalogue until the final consolidated content pass and explicit product selection.
