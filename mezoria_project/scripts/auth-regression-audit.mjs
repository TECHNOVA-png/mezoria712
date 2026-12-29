import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const authStart = source.indexOf('function AuthPage(');
const authEnd = source.indexOf('\nfunction Cart(', authStart);
assert.notEqual(authStart, -1, 'AuthPage component exists');
assert.notEqual(authEnd, -1, 'AuthPage component has a clear boundary');
const auth = source.slice(authStart, authEnd);

assert.doesNotMatch(auth, /result\.error\.message|error instanceof Error\?error\.message/, 'Raw provider error details must not be displayed.');

const checks = [
  ['Login uses Supabase password authentication', /signInWithPassword\(\{email:email\.trim\(\),password\}\)/],
  ['Registration uses Supabase sign-up', /supabase\.auth\.signUp\(/],
  ['Registration stores the learner full name', /data:\{full_name:name\.trim\(\)\}/],
  ['Registration has an email confirmation redirect', /emailRedirectTo:window\.location\.origin\+'\/dashboard'/],
  ['Forgot-password uses Supabase reset email', /resetPasswordForEmail\(/],
  ['Reset links return to the login route', /redirectTo:window\.location\.origin\+'\/login'/],
  ['Missing Supabase configuration is handled', /Supabase is not configured/],
  ['Authentication errors are shown safely without exposing provider messages', /Sign-in failed\. Check your details and try again\./],
  ['Unexpected errors have a safe fallback', /Authentication is temporarily unavailable/],
  ['Busy state always resets in finally', /finally\s*\{\s*setBusy\(false\);\s*\}/],
  ['Submit button prevents duplicate requests', /<button disabled=\{busy\}/],
  ['Email field has native validation and autocomplete', /type="email" autoComplete="email" required maxLength=\{254\}/],
  ['Password field enforces minimum length and autocomplete', /type="password" autoComplete=\{mode==='login'\?'current-password':'new-password'\} minLength=\{8\} required/],
  ['Registration confirmation message is present', /Account created\. Check your email to confirm your account/],
  ['Forgot-password response avoids account enumeration', /If this email is registered, a password reset link has been sent/],
  ['Login, registration and reset links are reachable', /to="\/forgot-password".*to="\/register"|to="\/login"/s],
];

let passed = 0;
for (const [name, pattern] of checks) {
  try {
    assert.match(auth, pattern);
    passed += 1;
    process.stdout.write('PASS ' + name + '\n');
  } catch {
    process.stderr.write('FAIL ' + name + '\n');
    process.exitCode = 1;
  }
}
process.stdout.write('\nAuthentication regression audit: ' + passed + '/' + checks.length + ' checks passed.\n');
