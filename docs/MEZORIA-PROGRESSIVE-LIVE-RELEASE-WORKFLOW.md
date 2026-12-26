# MÉZORIA progressive live release workflow

## Goal
Keep one permanent public domain while shipping small, tested feature releases over time. Local work must never become public automatically just because a developer pushes an unfinished commit.

## Branch and environment model

- `feature/mezoria-chatbot-panels-20261221`: active development branch; GitHub Actions verifies the build and regression contracts. It is not the production deployment branch.
- `main`: intended production branch after review and merge approval.
- Hosting Preview: connected to pull requests or a dedicated preview branch, using non-production environment values and test accounts.
- Hosting Production: deploys only the approved `main` commit.
- Supabase Production: existing live project, separately controlled from frontend deployment. A frontend push must not silently apply SQL migrations or deploy Edge Functions.

## Daily development loop

1. Pull the latest development branch into the local working copy.
2. Make a focused change in VS Code.
3. Run `npm ci`, `npm run typecheck`, relevant audit scripts, `npm run build`, and local browser checks.
4. Push to the feature branch. GitHub Actions runs the same required checks.
5. Review the preview deployment (if connected) on desktop and mobile with test accounts.
6. Open/update a pull request. Merge only after the exact commit is green and the release scope is reviewed.
7. The hosting provider publishes the approved production commit to the same custom domain. Existing URLs remain unchanged.
8. Run post-deploy smoke checks and keep the prior known-good deployment available for rollback.

## What can safely ship independently

Frontend-only changes, copy, layout, navigation, public pages and UI improvements can usually ship through the above process when their backend contract already exists and tests pass.

A feature requiring a database schema, RLS/policy, storage bucket, RPC or Edge Function is a coordinated backend release. Build and test the matching frontend + SQL + function versions together in a disposable Supabase project first. Do not deploy only the frontend and assume a new backend contract exists in production.

## Customer and data continuity

- Keep the same domain and canonical host across releases.
- Keep the same production Supabase project and Auth configuration unless a separately approved migration is required.
- Do not reset or recreate production tables, users, orders, payments or storage.
- Keep migrations forward-compatible; frontend rollback does not reverse a database migration.
- Use feature flags or hide incomplete navigation until the full end-to-end flow is live.
- If a release breaks, redeploy the last known-good frontend deployment. Database changes need a separate forward-fix or documented restore plan.

## Domain and platform branding

A custom domain such as `mezoria.com` is the public address. The hosting provider's temporary preview URL is for testing only. Customers should be sent to the custom domain; hosting-provider branding is not part of MÉZORIA's own site identity. DNS and TLS must be verified at the hosting provider before public launch.

## Current verified repository posture

- Vite app root: `mezoria_project`.
- Build: `npm ci` then `npm run build`.
- Build output: `dist`.
- A Vercel SPA rewrite exists in `mezoria_project/vercel.json`.
- The feature-branch workflow runs verification only; it does not deploy production.
- A Cloudflare Pages setup and Vercel release runbook are documented as alternatives. Choose one production host before domain DNS changes; do not connect both to the same canonical domain.
- No production domain, hosting account, DNS or live deployment is verified by this document.

## Release blockers that remain separate from frontend hosting

The production payment-proof RPC and deployed Edge Function currently have a legacy contract mismatch. Branch SQL/function changes must be tested together and explicitly approved before live payment-proof hardening. The production migration history also differs from the branch; do not replay all branch migrations. Hosting the frontend does not fix these backend release blockers.

## Launch checklist

- [ ] Choose one hosting provider and connect GitHub.
- [ ] Keep feature branch as preview/development only.
- [ ] Confirm `main` is the only production deploy branch.
- [ ] Configure preview and production environment variables separately.
- [ ] Verify no service-role, Gemini or payment secrets are in browser variables.
- [ ] Verify Supabase Auth redirect URLs and Edge Function CORS for the final domain.
- [ ] Add domain and exact DNS records supplied by the hosting provider.
- [ ] Verify HTTPS, canonical redirect and nested-route refresh.
- [ ] Confirm production backend compatibility and manual-payment approval flow.
- [ ] Run mobile, desktop, auth, checkout, download and admin smoke tests.
- [ ] Record deployed commit SHA and retain a rollback deployment.
