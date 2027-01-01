import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const migration = fs.readFileSync(path.join(process.cwd(), '..', 'supabase', 'migrations', '20270101111500_consolidate_public_site_settings_read_policy.sql'), 'utf8');
assert.match(migration, /drop policy if exists "Public read brand and homepage settings"/i);
assert.match(migration, /drop policy if exists "Public read currency settings"/i);
assert.match(migration, /create policy "Public read approved site settings"/i);
assert.match(migration, /to anon, authenticated/i);
assert.match(migration, /brand_settings','homepage_settings','currency_settings/i);
assert.match(migration, /or \(select private\.is_admin\(\)\)/i);
assert.doesNotMatch(migration, /using\s*\(\s*true\s*\)/i);
console.log('Public site-settings policy audit passed: only the three approved public keys or admins are readable.');
