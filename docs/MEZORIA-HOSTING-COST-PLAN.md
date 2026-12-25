# MÉZORIA hosting and launch cost plan

## Recommended launch architecture
- Frontend: Cloudflare Pages Free, connected to GitHub.
- Application root: `mezoria_project`.
- Build command: `npm run build`.
- Build output directory: `dist`.
- Backend/database/auth/storage: keep the existing Supabase project.
- Source and change review: GitHub pull request workflow.
- Domain: purchase separately and connect through Cloudflare Pages.

Cloudflare Pages is suitable for the current React + Vite frontend because it is a static build. Keep checkout/payment verification, seller permissions, private downloads and secrets on Supabase/server-side functions; never put service-role keys in frontend variables.

## Budget
| Item | Expected launch cost |
|---|---:|
| Cloudflare Pages Free | PKR 0/month |
| Existing Supabase | Depends on current project plan and usage |
| Custom domain | Separate annual registration/renewal |
| SSL/CDN | Included by Cloudflare Pages for supported custom-domain setup |
| GitHub | Existing repository workflow; no separate hosting server needed |

The user's PKR 1,000–2,000 monthly target is achievable for frontend hosting while using the free static-hosting allowance, but the domain is an annual expense and Supabase, email, AI, payment provider and file-storage usage may create separate costs. Do not promise that the entire business stack will always fit inside this budget.

## Cloudflare Pages setup (manual dashboard step)
1. Create a Cloudflare account and open Workers & Pages.
2. Choose Pages > Create application > Connect to Git.
3. Authorize GitHub and select `TECHNOVA-png/mezoria712`.
4. Select the production branch only after PR #2 is reviewed and merged. Until then, use a preview deployment.
5. Set Root directory to `mezoria_project`.
6. Framework preset: Vite.
7. Build command: `npm run build`.
8. Build output directory: `dist`.
9. Add frontend variables from the existing safe environment example:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
10. Deploy the preview, test nested routes, authentication, product pages and checkout flows, then promote the reviewed release branch.
11. Add the custom domain in Pages > Custom domains and follow the DNS instructions. For an apex domain, Cloudflare requires the domain to be added as a Cloudflare zone and nameservers pointed to Cloudflare. For a subdomain, configure the CNAME as instructed in the Pages dashboard.
12. Update Supabase Auth redirect URLs and allowed origins to the final HTTPS domain, then retest login, password reset and OAuth if enabled.

## Domain pricing caution
Registrar promotions can require multi-year upfront payment. Compare the due-today amount and renewal amount before checkout; do not budget from the promotional monthly equivalent. Example Hostinger Pakistan listings currently show .com renewal pricing separately from promotional first-year/three-year offers. Prices can change.

## Safety and cost controls
- Never publish Supabase service-role keys, Gemini keys, SMTP passwords or payment secrets in `VITE_*` variables or Git.
- Browser-exposed Supabase publishable/anon key is acceptable only with correct RLS and RPC authorization.
- Keep production secrets in Supabase secrets or the hosting provider's protected server-side secret store.
- Enable billing alerts for Supabase and any paid provider; do not activate paid AWS/Cloudflare products unless the owner approves.
- Keep backups and a rollback release before switching the custom domain.
- Cloudflare Pages Free currently documents 500 builds/month, 1 concurrent build, 20,000 files per site and 25 MiB max asset size. Re-check current limits before launch.

## AWS Amplify alternative
The repository also has an `amplify.yml` build specification. AWS Amplify Basic is a separate $0/month option with published allowances. It is not required if Cloudflare Pages is chosen. Avoid enabling unrelated AWS services (S3, Bedrock, databases, WAF or other resources) without checking their independent pricing.

## Current status
This document and hosting headers are repository preparation only. No Cloudflare account has been connected, no DNS changed, no domain purchased, and no production deployment has been performed.
