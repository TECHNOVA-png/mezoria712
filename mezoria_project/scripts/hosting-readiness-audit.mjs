import { readFileSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';

const headersPath = new URL('../public/_headers', import.meta.url);
const headers = readFileSync(headersPath, 'utf8');
const hostingDoc = readFileSync(new URL('../../docs/MEZORIA-HOSTING-COST-PLAN.md', import.meta.url), 'utf8');
const amplify = readFileSync(new URL('../../amplify.yml', import.meta.url), 'utf8');
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
assert.ok(headers.includes('X-Content-Type-Options: nosniff'));
assert.ok(headers.includes('Referrer-Policy: strict-origin-when-cross-origin'));
assert.ok(headers.includes('X-Frame-Options: DENY'));
assert.ok(headers.includes('/assets/*') && headers.includes('immutable'));
assert.ok(!headers.includes('camera=()') && !headers.includes('microphone=()'), 'Do not block VirtualFit or voice features by default');
assert.ok(hostingDoc.includes('Cloudflare Pages Free') && hostingDoc.includes('VITE_SUPABASE_URL'));
assert.ok(hostingDoc.includes('service-role') && hostingDoc.includes('No Cloudflare account has been connected'));
assert.ok(amplify.includes('appRoot: mezoria_project') && amplify.includes('baseDirectory: dist'));
assert.equal(pkg.scripts.build, 'tsc -b && vite build');
assert.ok(existsSync(new URL('../vite.config.ts', import.meta.url)));
console.log('Hosting configuration and security-header audit passed.');
