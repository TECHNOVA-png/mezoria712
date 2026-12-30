import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const shell = read('src/components/layout/SiteShell.tsx');
const home = read('src/pages/Home/HomePage.tsx');
const css = read('src/index.css');
const app = read('src/App.tsx');
const customerOrders = read('src/pages/Dashboard/CustomerOrders.tsx');
const customerNotifications = read('src/pages/Dashboard/CustomerNotifications.tsx');

const checks = [
  ['A keyboard skip link is present before the site navigation', /className="skip-link" href="#main-content"/.test(shell)],
  ['The main content target is programmatically focusable', /<main id="main-content" tabIndex=\{-1\}>/.test(shell)],
  ['The skip link becomes visible on keyboard focus', /\.skip-link:focus\{[^}]*transform:translateY\(0\)/.test(css)],
  ['The skip link has a visible focus indicator', /\.skip-link:focus\{[^}]*outline:3px solid/.test(css)],
  ['Closed mobile navigation is removed from keyboard interaction', /mobile-drawer[^>]*aria-hidden=\{!open\} inert=\{!open\}/.test(shell)],
  ['Escape key closes the open mobile navigation', /event.key === 'Escape'/.test(shell) && /removeEventListener\('keydown', handleKeyDown\)/.test(shell)],
  ['Mobile menu exposes its expanded state', /aria-expanded=\{open\}/.test(shell)],
  ['Mobile menu toggle has an accessible changing label', /aria-label=\{open \? 'Close menu' : 'Open menu'\}/.test(shell)],
  ['Desktop and mobile navigation have distinct accessible names', /aria-label="Main navigation"/.test(shell) && /aria-label="Mobile navigation"/.test(shell)],
  ['Brand link accessible name includes its visible brand tagline', /aria-label="MÉZORIA LEARN · CREATE · GROW home"/.test(shell)],
  ['Instagram link accessible name includes its visible IG label', /aria-label="IG Instagram">IG/.test(shell)],
  ['WhatsApp floating link accessible name includes its visible text', /aria-label="Chat with us — MÉZORIA on WhatsApp"/.test(shell)],
  ['Product-card links use their visible content as the accessible name', /className="hanger-piece hanger-product-piece"/.test(home) && !/className="hanger-piece hanger-product-piece" aria-label=/.test(home)],
  ['Close controls have accessible names', /aria-label="Close navigation"/.test(shell) && /aria-label="Close menu"/.test(shell)],
  ['Reduced-motion preference disables skip-link animation', /prefers-reduced-motion:reduce\)\{\.skip-link\{transition:none\}\}/.test(css)],
  ['Primary contact form uses native required and email validation', /type="email" maxLength=\{254\}/.test(app) && /Your message<textarea required/.test(app)],
  ['Customer orders show an accessible loading and empty state', /Loading your orders/.test(customerOrders) && /No orders yet/.test(customerOrders)],
  ['Customer order list uses buttons with clear order identity and selection state', /<button type="button" key=\{o\.id\} className="order-card"/.test(customerOrders) && /setSelected\(o\.id\)/.test(customerOrders)],
  ['Customer order data queries are scoped to the authenticated owner', /auth\.getUser\(\)/.test(customerOrders) && /\.eq\('user_id',user\.id\)/.test(customerOrders)],
  ['Overlapping customer order refreshes cannot overwrite newer results', /loadSequence\.current/.test(customerOrders) && /requestSequence!==loadSequence\.current/.test(customerOrders)],
  ['Customer order updates subscribe only to the signed-in owner', /table:'orders',filter:'user_id=eq\.'\+user\.id/.test(customerOrders) && /table:'refund_requests',filter:'user_id=eq\.'\+user\.id/.test(customerOrders)],
  ['Order cancellation is limited to unpaid, unfulfilled orders with pending payment', /\['pending','awaiting_payment'\]\.includes\(active\.status\)/.test(customerOrders) && /active\.fulfilment_status==='unfulfilled'/.test(customerOrders) && /active\.payments\?\.\[0\]\?\.status==='pending'/.test(customerOrders)],
  ['Customer payment proof validates MIME type, size and transaction reference', /allowed=\['image\/png','image\/jpeg','image\/webp','application\/pdf'\]/.test(customerOrders) && /proofFile\.size>10\*1024\*1024/.test(customerOrders) && /reference\.trim\(\)\.length<4/.test(customerOrders)],
  ['Customer notifications are owner-scoped and bounded to the latest 100', /\.eq\('user_id', user\.id\)/.test(customerNotifications) && /\.limit\(100\)/.test(customerNotifications)],
  ['Customer notification updates cannot mark another user\'s record read', /\.eq\('id', id\)\s*\.eq\('user_id', user\.id\)/.test(customerNotifications)],
  ['Customer notifications provide live updates and manual refresh fallback', /postgres_changes/.test(customerNotifications) && /onClick=\{\(\) => void load\(\)\}/.test(customerNotifications)],
  ['Customer notification loading and errors are announced accessibly', /aria-live="polite"/.test(customerNotifications) && /role="alert"/.test(customerNotifications)]
  ,
  ['Customer order selection exposes its selected state to assistive technology', /aria-pressed=\{selected===o\.id\}/.test(customerOrders)],
  ['Selected order status changes are announced politely', /<p role="status" aria-live="polite">\{active\.status/.test(customerOrders)],
  ['Customer order history remains newest-first', /\.order\('created_at',\{ascending:false\}\)/.test(customerOrders)],
  ['Customer proof retries use a fresh private object path and never overwrite', /crypto\.randomUUID\(\)[\s\S]*?\.upload\(path,proofFile,\{upsert:false/.test(customerOrders)],
  ['Uncertain proof submission retains its private upload for reconciliation', /uploadedPath&&submissionRequestStarted/.test(customerOrders) && /keeping the private file for safe admin reconciliation/.test(customerOrders)],
  ['Unsubmitted proof uploads are cleaned up after pre-request failure', /uploadedPath&&!submissionRequestStarted/.test(customerOrders) && /\.remove\(\[uploadedPath\]\)/.test(customerOrders)],
  ['Order refresh ignores stale responses after unmount', /return\(\)=>\{loadSequence\.current\+=1;\}/.test(customerOrders)],
  ['Live order channel is removed when the order page unmounts', /removeChannel\(channel\)/.test(customerOrders)]
];

let failed = 0;
for (const [name, pattern] of checks) {
  try { assert.ok(pattern, name); console.log('PASS ' + name); }
  catch { failed++; console.error('FAIL ' + name); }
}
if (failed) process.exit(1);
console.log('Keyboard and accessibility regression audit: ' + checks.length + '/' + checks.length + ' checks passed.');
