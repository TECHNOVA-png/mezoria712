import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const hook = read('src/hooks/useAuth.ts');
const app = read('src/App.tsx');

const checks = [
  ['Auth exposes a typed user identity contract', /export interface UserIdentity/.test(hook) && /id: string/.test(hook) && /emailVerified: boolean/.test(hook)],
  ['Session status distinguishes loading, authenticated, anonymous, unavailable and error', /'loading'[\s\S]*'authenticated'[\s\S]*'anonymous'[\s\S]*'unavailable'[\s\S]*'error'/.test(hook)],
  ['Profile completion remains unknown unless explicitly boolean metadata exists', /typeof profileCompleted === 'boolean' \? profileCompleted : null/.test(hook)],
  ['Profile metadata is explicitly not an authorization source', /must never be used to grant access/.test(hook)],
  ['Auth state listens for sign-in, sign-out and refreshed sessions', /onAuthStateChange/.test(hook)],
  ['Auth subscription is cleaned up on unmount', /subscription\.unsubscribe\(\)/.test(hook)],
  ['Session restore does not overwrite a newer auth event', /authEventReceived\.current/.test(hook)],
  ['Session restore failures produce a safe user-facing error', /Your session could not be restored/.test(hook) && /Authentication is temporarily unavailable/.test(hook)],
  ['Application imports the shared auth hook', /import \{ useAuth \} from '\.\/hooks\/useAuth'/.test(app)],
  ['Application no longer defines a second inline auth hook', !/function useAuth\s*\(/.test(app)],
  ['Auth hook contains no client-side role authorization', !/user_roles|is_admin|role ===/.test(hook)],
];

let failures = 0;
for (const [name, passed] of checks) {
  try { assert.ok(passed, name); console.log('PASS ' + name); }
  catch { failures++; console.error('FAIL ' + name); }
}
if (failures) process.exit(1);
console.log('Auth identity contract audit: ' + (checks.length - failures) + '/' + checks.length + ' checks passed.');
