# MÉZORIA — Interactive Experience & Retention Roadmap

Status: proposal/backlog only. This document does not mean the features are implemented or enabled.
Design direction: premium editorial commerce + a useful creator/learning workspace. Keep the existing MÉZORIA palette: burgundy #4B1024, near-black #10090D, champagne #C5A477, cream #F5EBDD.

## Product principle
Every interaction must help visitors discover, decide, create, learn, earn, or return. Motion is progressive enhancement, never a barrier. Do not add fake counters, fake reviews, fake scarcity, forced popups, autoplay audio, or dark patterns.

## Experience layer — visual and motion
1. Scroll storytelling on the home hero and selected section transitions; native scrolling remains in control.
2. Layered depth/parallax on a few hero visuals, with reduced-motion and low-power fallbacks.
3. Kinetic typography used sparingly for the brand statement and section transitions.
4. Bento-style discovery sections for Shop, Academy, Services, and Affiliate.
5. Editorial product storytelling with image reveal, color/size selection, and tactile but restrained hover states.
6. Optional 3D hoodie/product viewer only when optimized real product assets are available; 2D image gallery remains the reliable fallback.
7. Smooth page transitions and skeleton/loading states; no scroll-jacking.
8. Dark/cream theme consistency and accessible contrast; keyboard and touch interactions equivalent to hover.
9. Respect prefers-reduced-motion, pause nonessential motion offscreen, lazy-load 3D/media, and target good Core Web Vitals on mobile.

## Return-use features — genuine utility
1. Personal dashboard: Continue learning, recent downloads, saved products, service enquiry status, affiliate stats.
2. Continue Learning: resume last lesson, progress, next class, assignment deadlines.
3. Weekly learning planner with reminders that users can control.
4. Course progress, quizzes, certificates, and milestone celebrations; no fake streak pressure.
5. Saved products / wishlist and recently viewed items.
6. Product comparison and hoodie size guide; Pakistan-only eligibility shown before checkout.
7. Creator toolkit: downloadable templates, checklists, prompt collections, and mini calculators.
8. Personalized recommendations based on declared interests and activity, with controls to edit/clear preferences.
9. Search across products, courses, services, and articles with filters.
10. Useful notification centre: order/payment status, class updates, service replies, affiliate milestones; granular opt-in preferences.
11. Weekly challenge or learning sprint with real deliverables and optional participation.
12. Referral progress and transparent affiliate earnings ledger; no guaranteed-income claims.
13. Blog/resource collections with bookmarks and reading progress.
14. PWA installability and optional push notifications only after explicit consent and proper server setup.

## Interactive tools that can attract first-time visitors
1. Digital product finder quiz: recommend a planner/template based on goal.
2. Course pathway finder: suggest a learning route based on skill level and goal.
3. Service brief builder: guided project scope that creates a real enquiry.
4. Hoodie gift finder / size guide.
5. Earnings and commission calculator with clear illustrative assumptions, not income promises.
6. Free mini resource library with account optional for public samples; email capture only with consent.
7. AI Study Guide / AI Tutor with usage limits, privacy notice, and safe fallback.
8. Prompt playground with editable prompts and copy/download actions.
9. Website/business launch checklist generator.
10. Portfolio / creator profile builder as a later-stage feature.

## Community and loyalty — later, after moderation and operations are ready
1. Monthly public creative challenge and showcase gallery.
2. Learner project submissions and moderated featured work.
3. Optional achievement badges tied to completed work.
4. Verified partner spotlights and transparent case studies.
5. User feedback/voting for future templates and course topics.
Do not build open direct messaging or an unmoderated public feed in the first release.

## Phased delivery
### Phase 1 — visual foundation
- Audit current routes/components before changing them.
- Define shared motion tokens, page transition rules, reduced-motion behavior, responsive breakpoints.
- Refresh home hero and selected section reveals; add subtle hover/focus states.
- Preserve all existing routes, checkout, admin, and account flows.
Acceptance: mobile scroll stays native; no horizontal overflow; reduced-motion works; no significant bundle/performance regression.

### Phase 2 — discovery and conversion
- Search/filter improvements, product/course/service finders, saved items.
- Clear product detail and course detail pages; visible Pakistan-only hoodie restriction.
- Service brief builder and useful free samples.
Acceptance: every action reaches a working route/API; analytics events avoid personal/sensitive data.

### Phase 3 — repeat-use workspace
- Dashboard continue-learning and recent activity.
- Progress, bookmarks, notifications preferences, learning planner.
- Creator toolkit and weekly optional challenges.
Acceptance: server-side authorization, RLS, privacy controls, empty/error/loading states, tests.

### Phase 4 — advanced immersive features
- 3D hoodie viewer / product spin with optimized assets and 2D fallback.
- Optional PWA install/push with consent.
- Moderated showcase and partner highlights.
Acceptance: performance budget, moderation workflow, content reporting, privacy review.

## Suggested implementation stack
- Keep React + Vite + TypeScript + Supabase.
- Prefer CSS transforms and native CSS scroll-driven animation where supported; progressive fallback for other browsers.
- Use Framer Motion only if already installed/approved in dependency review; do not add a heavy 3D engine before asset/performance proof.
- For true 3D, evaluate Three.js / React Three Fiber only for a single opt-in product viewer, lazy-loaded on demand.
- Use Supabase RLS and server-side Edge Functions for saved items, progress, notifications, and user-generated submissions.
- Add analytics only for privacy-reviewed, minimal events; no tracking without appropriate consent.

## First implementation order
1. Audit existing home page and motion dependencies.
2. Implement one polished responsive home-page scroll-story section as a pilot.
3. Add reduced-motion and mobile/performance checks.
4. Validate with Playwright and visual review before rolling the pattern across routes.
5. Then build the first useful repeat-use feature: Continue Learning + Saved Items.
