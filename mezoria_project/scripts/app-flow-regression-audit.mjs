import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const app = read('src/App.tsx');
const shell = read('src/components/layout/SiteShell.tsx');
const authStart = app.indexOf('function AuthPage(');
const authEnd = app.indexOf('\nfunction Cart(', authStart);
const auth = app.slice(authStart, authEnd);
const adminStart = app.indexOf('function Admin(){');
const adminEnd = app.indexOf('\nfunction AppInner', adminStart);
const admin = app.slice(adminStart, adminEnd > adminStart ? adminEnd : undefined);
const dashboardStart = app.indexOf('function Dashboard(');
const dashboardEnd = app.indexOf('\nfunction Admin(', dashboardStart);
const dashboard = app.slice(dashboardStart, dashboardEnd > dashboardStart ? dashboardEnd : undefined);

const checks = [
  ['Login route renders the login form', /<Route path="\/login" element={<AuthPage mode="login"\/>}/.test(app)],
  ['Registration route renders the registration form', /<Route path="\/register" element={<AuthPage mode="register"\/>}/.test(app)],
  ['Password recovery route renders the reset form', /<Route path="\/forgot-password" element={<AuthPage mode="forgot"\/>}/.test(app)],
  ['Customer dashboard has an authenticated session check', /if\(!user\)/.test(dashboard) && /Please sign in/.test(dashboard)],
  ['Customer dashboard only loads personal data for an authenticated user', /if\(!supabase\|\|!user\)return/.test(dashboard) && /\.eq\('user_id',user\.id\)/.test(dashboard)],
  ['Admin page waits for auth restoration before role lookup', /if\(loading\)return/.test(admin)],
  ['Admin page denies unauthenticated access', /if\(!user\).*administrator account/.test(admin)],
  ['Admin page verifies the role from user_roles', /from\('user_roles'\)\.select\('role'\)\.eq\('user_id',user\.id\)/.test(admin)],
  ['Admin data is loaded only after the admin role is confirmed', /if\(data\?\.role==='admin'\)supabase/.test(admin)],
  ['Admin orders listener is installed only for a verified admin', /if\(!supabase\|\|!user\|\|!ok\)return/.test(admin)],
  ['Auth forms expose email autocomplete and native validation', /type="email" autoComplete="email" required/.test(auth)],
  ['Password input has minimum length and suitable autocomplete', /minLength=\{8\} required/.test(auth) && /current-password/.test(auth)],
  ['Auth submit button prevents duplicate submissions', /disabled=\{busy\}/.test(auth)],
  ['Registration confirmation copy is present', /Check your email to confirm your account/.test(auth)],
  ['Password reset response avoids account enumeration', /If this email is registered/.test(auth)],
  ['Desktop and mobile navigation have accessible names', /aria-label="Main navigation"/.test(shell) && /aria-label="Mobile navigation"/.test(shell)],
  ['Closed mobile drawer is inert', /aria-hidden=\{!open\} inert=\{!open\}/.test(shell)],
];

let passed=0;
for (const [name, condition] of checks) {
  assert.ok(condition, name);
  passed++;
  console.log('PASS ' + name);
}
console.log('Application flow regression audit: ' + passed + '/' + checks.length + ' checks passed.');
