import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('index.html');
const entry = read('src/main.tsx');
const app = read('src/App.tsx');
const preview = read('scripts/preview-smoke.mjs');
const favicon = read('public/favicon.svg');
const socialCover = read('public/og-cover.svg');
const vercel = JSON.parse(read('vercel.json'));
const robots = read('public/robots.txt');
const staticHeaders = read('public/_headers');
const staticRedirects = read('public/_redirects');
const downloadsFunction = read('../supabase/functions/get-my-downloads/index.ts');
const lessonResourceFunction = read('../supabase/functions/lesson-resource-url/index.ts');
const certificateArchiveMigration = read('../supabase/migrations/20261223200000_private_certificate_pdf_archive.sql');
const courseOrderFunction = read('../supabase/functions/create-course-order/index.ts');
const adminReviewFunction = read('../supabase/functions/admin-review-order/index.ts');
const cookieConsent = read('src/components/privacy/CookieConsent.tsx');
const privacyRequestPage = read('src/pages/Privacy/PrivacyRequestPage.tsx');
const adminPrivacyRequests = read('src/pages/Admin/AdminPrivacyRequests.tsx');
const privacyMigration = read('../supabase/migrations/20261224290000_privacy_requests.sql');
const siteShell = read('src/components/layout/SiteShell.tsx');
const privacyAudit = read('scripts/privacy-regression-audit.mjs');
const privacyEventsMigration = read('../supabase/migrations/20261224300000_privacy_request_audit_and_verified_deletion.sql');
const dashboardStart = app.indexOf('function Dashboard()');
const adminStart = app.indexOf('function Admin()');
const checkoutStart = app.indexOf('function Checkout(');
const dashboard = app.slice(dashboardStart, adminStart);
const admin = app.slice(adminStart);
const checkout = app.slice(checkoutStart, app.indexOf('function Dashboard()', checkoutStart));

const checks = [
  ['Document declares English as its language', /<html lang="en">/.test(html)],
  ['Responsive viewport metadata is present', /name="viewport" content="width=device-width, initial-scale=1\.0"/.test(html)],
  ['Search description metadata is present', /name="description" content="[^"]{50,}"/.test(html)],
  ['Search indexing directive is explicit', /name="robots" content="index, follow/.test(html)],
  ['Robots file keeps admin, dashboard and checkout out of search indexing', ['/admin', '/dashboard', '/checkout'].every((route) => robots.includes('Disallow: ' + route))],
  ['Robots file leaves public pages crawlable', /Allow: \/\n/.test(robots)],
  ['Vercel enforces HTTPS with host-scoped HSTS', vercel.headers?.some((rule) => rule.headers?.some((header) => header.key === 'Strict-Transport-Security' && header.value === 'max-age=63072000; includeSubDomains')) === true],
  ['Static-host fallback headers include HTTPS HSTS and matching browser protections', staticHeaders.includes('Strict-Transport-Security: max-age=63072000; includeSubDomains') && staticHeaders.includes('Cross-Origin-Opener-Policy: same-origin') && staticHeaders.includes('Permissions-Policy: camera=(self), microphone=(self), geolocation=()')],
  ['Open Graph title is present', /property="og:title"/.test(html)],
  ['Open Graph description is present', /property="og:description"/.test(html)],
  ['Open Graph image is present', /property="og:image"/.test(html)],
  ['Twitter large-image card is configured', /name="twitter:card" content="summary_large_image"/.test(html)],
  ['Brand theme colour is declared', /name="theme-color" content="#4b1024"/.test(html)],
  ['Page has a non-empty title', /<title>[^<]+<\/title>/.test(html)],
  ['Social preview image points to a real branded SVG asset', /property="og:image" content="\/og-cover\.svg"/.test(html) && socialCover.includes('MÉZORIA')],
  ['Favicon uses the MÉZORIA burgundy and cream palette', favicon.includes('#4B1024') && favicon.includes('#F5EBDD')],
  ['Vercel keeps SPA route rewrites configured', vercel.rewrites?.some((rule) => rule.source === '/(.*)' && rule.destination === '/index.html') === true],
  ['Netlify-compatible static hosting keeps deep links on the React app', staticRedirects.trim() === '/*    /index.html   200'],
  ['Vercel sets anti-clickjacking and MIME-sniffing headers', vercel.headers?.some((rule) => rule.headers?.some((header) => header.key === 'X-Frame-Options' && header.value === 'DENY') && rule.headers?.some((header) => header.key === 'X-Content-Type-Options' && header.value === 'nosniff')) === true],
  ['Vercel sets a restrictive browser permissions policy', vercel.headers?.some((rule) => rule.headers?.some((header) => header.key === 'Permissions-Policy' && header.value.includes('camera=(self)') && header.value.includes('microphone=(self)') && header.value.includes('geolocation=()'))) === true],
  ['React root mount exists', /<div id="root"><\/div>/.test(html)],
  ['React application has an error boundary', /class AppErrorBoundary extends React\.Component/.test(entry)],
  ['Render exceptions are logged for developers', /console\.error\('MÉZORIA render error:'/.test(entry)],
  ['Customer-facing error fallback has an accessible alert', /role="alert" aria-live="assertive"/.test(entry)],
  ['Customer-facing error fallback does not print raw exception messages', !/this\.state\.error\.message/.test(entry)],
  ['Customer can refresh after a render failure', /window\.location\.reload\(\)/.test(entry)],
  ['Application mounts in React strict mode', /<React\.StrictMode>/.test(entry)],
  ['Home route is registered', /<Route path="\/" element={<Home\/>}/.test(app)],
  ['Login, registration and password reset routes exist', /<Route path="\/login"/.test(app) && /<Route path="\/register"/.test(app) && /<Route path="\/forgot-password"/.test(app)],
  ['Checkout and customer dashboard routes exist', /<Route path="\/checkout"/.test(app) && /<Route path="\/dashboard"/.test(app)],
  ['Admin route exists', /<Route path="\/admin(?:\/|")/.test(app)],
  ['Unknown paths have a not-found fallback', /<Route path="\*" element={<Static title="Page not found\."/.test(app)],
  ['Preview smoke test checks SPA root on each route', /missing the React root mount/.test(preview)],
  ['Preview smoke test validates built JS and CSS assets', /Built asset .* returned HTTP/.test(preview)],
  ['Dashboard notification reads are scoped to the signed-in owner', /markNotificationRead[\s\S]*?eq\('id',id\)\.eq\('user_id',user\.id\)/.test(dashboard)],
  ['Dashboard is not rendered with no authenticated user', /if\(!user\)return <section/.test(dashboard)],
  ['Admin data access is blocked until admin role verification', /if\(!ok\)return <section/.test(admin) && /data\?\.role==='admin'/.test(admin)],
  ['Checkout does not create orders without an authenticated user', /if\(!user\)return <section/.test(checkout)],
  ['Download endpoint parses a standard Bearer authorization header', /authHeader\.replace\(\/\^Bearer\\s\+\/i/.test(downloadsFunction)],
  ['Course order endpoint parses a standard Bearer authorization header', /replace\(\/\^Bearer\\s\+\/i/.test(courseOrderFunction)],
  ['Download endpoint validates the caller token before reading private files', /auth\.getUser\(token\)/.test(downloadsFunction) && /\.eq\(["']user_id["'], user\.id\)/.test(downloadsFunction)],
  ['Download links are short-lived signed URLs', /createSignedUrl\(row\.object_path, 300\)/.test(downloadsFunction)],
  ['Lesson resource URLs require a verified user session', lessonResourceFunction.includes('auth.getUser(token)') && lessonResourceFunction.includes('if (!token)')],
  ['Non-preview lessons require an active course enrolment before signing', lessonResourceFunction.includes('if (!lesson.is_preview)') && lessonResourceFunction.includes('.eq("user_id", user.id)') && lessonResourceFunction.includes('.eq("status", "active")')],
  ['Lesson resources are signed only from the private course-files bucket', lessonResourceFunction.includes('.from("course-files")') && lessonResourceFunction.includes('.createSignedUrl(objectPath, 600)')],
  ['Lesson resource paths reject external URLs and traversal', lessonResourceFunction.includes('objectPath.includes("..")') && lessonResourceFunction.includes('objectPath.startsWith("course-files/")') && lessonResourceFunction.includes('^https?:')],
  ['Private download and lesson links have bounded positive expirations', downloadsFunction.includes('.createSignedUrl(row.object_path, 300)') && lessonResourceFunction.includes('.createSignedUrl(objectPath, 600)')],
  ['Certificate archive bucket is private and PDF-only', certificateArchiveMigration.includes("'course-certificates', 'course-certificates', false, 5242880, array['application/pdf']")],
  ['Certificate archive has owner/admin read policies and no browser storage policies', certificateArchiveMigration.includes('using ((select auth.uid()) = user_id)') && certificateArchiveMigration.includes('using ((select private.is_admin()))') && certificateArchiveMigration.includes('Intentionally no browser policies on storage.objects')],
  ['Download authorization checks the joined order relation before signing', /row\.order_items\?\.\[0\]/.test(downloadsFunction) && /item\?\.orders\?\.\[0\]/.test(downloadsFunction)],
  ['Download metadata reads the joined product relation safely', /row\.products\?\.\[0\]/.test(downloadsFunction) && /product\?\.title/.test(downloadsFunction)],
  ['Admin review verifies both paid order and paid payment before enrolment repair', /order\.status === "paid" && currentPayment\.status === "approved" && decision === "approve"/.test(adminReviewFunction)],
  ['Paid-order enrolment repair is idempotent and does not overwrite existing enrolments', /onConflict: "user_id,course_id", ignoreDuplicates: true/.test(adminReviewFunction)],
  ['Paid-order enrolment repair is limited to courses linked to that order', /from\("order_items"\)[\s\S]*?\.select\("id,product_id,course_id,product_title,products\(download_object_path,product_type\)"\)[\s\S]*?\.eq\("order_id", orderId\)/.test(adminReviewFunction) && /paidItems \|\| \[\]/.test(adminReviewFunction) && /item\.course_id/.test(adminReviewFunction) && /courseIds\.map\(\(courseId\) => \(\{ user_id: order\.user_id, course_id: courseId, status: "active" \}\)\)/.test(adminReviewFunction)],
];

checks.push(
  ['Cookie preferences default optional categories to off and retain essential storage', /useState\(false\)/.test(cookieConsent) && (cookieConsent.match(/useState\(false\)/g)||[]).length >= 2 && /essential: true/.test(cookieConsent)],
  ['Cookie consent offers accept, reject and customize actions', /Accept all/.test(cookieConsent) && /Reject optional/.test(cookieConsent) && /Customize/.test(cookieConsent)],
  ['Cookie preferences are versioned and expire after 180 days', /version: 1/.test(cookieConsent) && /180 \* 86400000/.test(cookieConsent)],
  ['Cookie preferences are reachable after initial choice', /cookie-settings-trigger/.test(cookieConsent) && /function reopen/.test(cookieConsent)],
  ['Cookie manager explicitly does not activate unconfigured tracking tags', /No analytics tags are enabled/.test(cookieConsent) && /No marketing pixels are enabled/.test(cookieConsent)],
  ['Customer privacy request form requires authentication and bounded details', /supabase\.auth\.getUser\(\)/.test(privacyRequestPage) && /maxLength=\{2000\}/.test(privacyRequestPage)],
  ['Customer privacy requests support access, export, correction and deletion', /value:'access'/.test(privacyRequestPage) && /value:'export'/.test(privacyRequestPage) && /value:'correction'/.test(privacyRequestPage) && /value:'deletion'/.test(privacyRequestPage)],
  ['Privacy request migration enforces owner RLS and admin-only updates', /user_id = \(select auth\.uid\(\)\)/.test(privacyMigration) && /private\.is_admin\(\)/.test(privacyMigration) && /for update to authenticated/.test(privacyMigration)],
  ['Privacy requests do not expose public or anonymous table access', /revoke all on public\.privacy_requests from public, anon/.test(privacyMigration)],
  ['Privacy request admin page checks admin role before loading records', /eq\('role','admin'\)/.test(adminPrivacyRequests) && /privacy_requests/.test(adminPrivacyRequests)],
  ['Privacy centre and admin queue are registered and linked from the site footer', /path="\/privacy-request"/.test(app) && (/path="\/admin\/privacy-requests"/.test(app) || /path="\/admin\/:section\?\/:tool\?"/.test(app)) && /to="\/privacy-request"/.test(siteShell)],
  ['Cookie preferences are mounted on the public site shell', /<CookieConsent\/>/.test(siteShell) && /import CookieConsent/.test(siteShell)],
  ['Privacy regression suite is included in project scripts', /audit:privacy/.test(read('package.json')) && /Privacy regression audit/.test(privacyAudit)],
  ['Privacy request event audit runs after parent request insert/update', /after insert or update on public\.privacy_requests/.test(privacyEventsMigration)],
  ['Deletion fulfilment is blocked until identity verification is recorded', /new\.identity_verified_at is null/.test(privacyEventsMigration)],
  ['Privacy event audit preserves status metadata without copying request narratives', /privacy_request_events/.test(privacyEventsMigration) && /old_status, new_status/.test(privacyEventsMigration)]
);

let passed = 0;
for (const [name, result] of checks) {
  try {
    assert.ok(result, name);
    passed += 1;
    process.stdout.write('PASS ' + name + '\n');
  } catch {
    process.stderr.write('FAIL ' + name + '\n');
    process.exitCode = 1;
  }
}
process.stdout.write('\nLaunch readiness audit: ' + passed + '/' + checks.length + ' checks passed.\n');
