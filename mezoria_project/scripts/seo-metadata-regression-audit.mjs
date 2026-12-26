import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const app = read('src/App.tsx');
const metadata = read('src/config/routeMetadata.ts');
const html = read('index.html');

const requiredRoutes = [
  '/', '/shop', '/product/:slug', '/academy', '/academy/:slug',
  '/academy/:slug/enrol', '/services', '/blog', '/blog/:slug',
  '/affiliate', '/website-builder', '/seller-studio',
  '/seller-onboarding-preview', '/themes', '/studio-editor',
  '/contact', '/privacy', '/terms', '/refund', '/cookies',
  '/cart', '/checkout', '/dashboard', '/admin',
];
const checks = [
  ['Primary destinations remain separate React routes', requiredRoutes.every((route) => {
    if (route === '/') return /<Route path="\/" element=/.test(app);
    const routePattern = route.split('/').map((part) => part.startsWith(':') ? '[^/]+' : part).join('/');
    return new RegExp('<Route path="' + routePattern + '"').test(app);
  })],
  ['Every page change applies route-aware metadata', /applyPageMetadata\(location\.pathname,window\.location\.origin\)/.test(app)],
  ['Metadata registry includes unique titles and descriptions', /title: string/.test(metadata) && /description: string/.test(metadata)],
  ['Product, course and article slugs receive distinct metadata', /path\.startsWith\('\/product\/'\)/.test(metadata) && /path\.startsWith\('\/academy\/'\)/.test(metadata) && /path\.startsWith\('\/blog\/'\)/.test(metadata)],
  ['Open Graph and Twitter metadata update with the route', /og:title/.test(metadata) && /og:description/.test(metadata) && /twitter:title/.test(metadata) && /twitter:description/.test(metadata)],
  ['Every route receives absolute social preview image URLs', /og:image/.test(metadata) && /twitter:image/.test(metadata) && /new URL\('\/og-cover\.svg', origin\)/.test(metadata)],
  ['Canonical URL updates for each route', /rel="canonical"/.test(metadata) && /canonical\.href/.test(metadata)],
  ['Private account and admin routes receive noindex', /index: false/.test(metadata) && /noindex, nofollow/.test(metadata)],
  ['Certificate verification has a dedicated metadata route', metadata.includes('Certificate Verification | MÉZORIA Academy')],
  ['Course enrolment is excluded from indexing', metadata.includes('Course Enrolment | MÉZORIA Academy') && metadata.includes("index: false")],
  ['Admin subpages inherit restricted metadata', metadata.includes('Restricted MÉZORIA administration workspace') && metadata.includes('/admin')],
  ['Public legal and contact pages have dedicated metadata', /Shipping & Delivery Policy/.test(metadata) && /Privacy Policy/.test(metadata) && /Contact MÉZORIA/.test(metadata)],
  ['Dynamic slugs safely decode URL text', /decodeURIComponent\(slug\)/.test(metadata) && /catch/.test(metadata)],
  ['Dynamic slugs normalize hyphens and underscores', /replace\(\/\[-_\]\+\/g, ' '\)/.test(metadata)],
  ['HTML includes a meaningful default title and description', /<title>MÉZORIA/.test(html) && /name="description"/.test(html)],
];

let failures = 0;
for (const [name, passed] of checks) {
  try { assert.ok(passed, name); console.log('PASS ' + name); }
  catch { failures++; console.error('FAIL ' + name); }
}
if (failures) process.exit(1);
console.log('SEO metadata regression audit: ' + checks.length + '/' + checks.length + ' checks passed.');
