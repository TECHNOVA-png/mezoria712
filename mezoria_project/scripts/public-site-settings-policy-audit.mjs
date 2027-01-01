import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const migration = fs.readFileSync(path.join(process.cwd(), '..', 'supabase', 'migrations', '20270101120731_consolidate_public_site_settings_read_policy.sql'), 'utf8');
assert.match(migration, /drop policy if exists "Public read brand and homepage settings"/i);
assert.match(migration, /drop policy if exists "Public read currency settings"/i);
assert.match(migration, /create policy "Public read approved site settings"/i);
assert.match(migration, /to anon, authenticated/i);
assert.match(migration, /brand_settings','homepage_settings','currency_settings/i);
assert.match(migration, /or \(select private\.is_admin\(\)\)/i);
assert.doesNotMatch(migration, /using\s*\(\s*true\s*\)/i);
console.log('Public site-settings policy audit passed: only the three approved public keys or admins are readable.');

const contactMigration = fs.readFileSync(path.join(process.cwd(), '..', 'supabase', 'migrations', '20270101120848_consolidate_contact_message_read_policy.sql'), 'utf8');
assert.match(contactMigration, /drop policy if exists admin_select_contact_messages/i);
assert.match(contactMigration, /drop policy if exists "customers read own contact messages"/i);
assert.match(contactMigration, /create policy "Admins and customers read permitted contact messages"/i);
assert.match(contactMigration, /private\.is_admin\(\)/i);
assert.match(contactMigration, /user_id = \(select auth\.uid\(\)\)/i);
console.log('Contact message read policy audit passed: admin or owning user only.');
