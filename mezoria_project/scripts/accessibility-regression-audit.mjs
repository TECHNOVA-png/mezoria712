import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const shell = read('src/components/layout/SiteShell.tsx');
const css = read('src/index.css');
const app = read('src/App.tsx');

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
  ['Close controls have accessible names', /aria-label="Close navigation"/.test(shell) && /aria-label="Close menu"/.test(shell)],
  ['Reduced-motion preference disables skip-link animation', /prefers-reduced-motion:reduce\)\{\.skip-link\{transition:none\}\}/.test(css)],
  ['Primary contact form uses native required and email validation', /type="email" maxLength=\{254\}/.test(app) && /Your message<textarea required/.test(app)],
];

let failed = 0;
for (const [name, pattern] of checks) {
  try { assert.ok(pattern, name); console.log('PASS ' + name); }
  catch { failed++; console.error('FAIL ' + name); }
}
if (failed) process.exit(1);
console.log('Keyboard and accessibility regression audit: ' + checks.length + '/' + checks.length + ' checks passed.');
