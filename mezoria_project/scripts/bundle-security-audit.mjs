import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

const dist = resolve(process.cwd(), 'dist');
const files = [];
function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) walk(path);
    else files.push(path);
  }
}
walk(dist);
const js = files.filter((path) => /\.m?js$/i.test(path));
assert.ok(js.length > 0, 'Production bundle contains no JavaScript assets');

const forbidden = [
  ['Supabase service-role environment variable', /SUPABASE_SERVICE_ROLE_KEY/i],
  ['Supabase service-role credential label', /service_role/i],
  ['Supabase secret API key prefix', /sb_secret_[A-Za-z0-9_-]{12,}/],
];
let scannedBytes = 0;
for (const path of js) {
  const source = readFileSync(path, 'utf8');
  scannedBytes += Buffer.byteLength(source);
  for (const [label, pattern] of forbidden) {
    assert.ok(!pattern.test(source), label + ' found in ' + path.replace(dist + '/', ''));
  }
}
const config = readFileSync(resolve(process.cwd(), 'src/config/supabase.ts'), 'utf8');
assert.match(config, /VITE_SUPABASE_PUBLISHABLE_KEY/, 'Browser client must use the publishable key');
assert.doesNotMatch(config, /SERVICE_ROLE|service_role/i, 'Browser Supabase config must not reference a service-role key');
console.log('Production bundle security audit passed: ' + js.length + ' JS assets, ' + scannedBytes + ' bytes scanned; no service-role credential markers found.');
