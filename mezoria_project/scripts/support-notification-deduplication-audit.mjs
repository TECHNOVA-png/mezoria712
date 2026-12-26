import fs from 'node:fs';
import assert from 'node:assert/strict';

const migration = fs.readFileSync(new URL('../../supabase/migrations/20261226010000_dedupe_customer_support_reply_notifications.sql', import.meta.url), 'utf8');
const checks = [
  ['legacy duplicate support-reply trigger is removed', migration.includes('drop trigger if exists support_notify_customer_reply_after_message on public.support_messages')],
  ['legacy duplicate trigger function is removed after its trigger', migration.indexOf('drop trigger') >= 0 && migration.indexOf('drop function') > migration.indexOf('drop trigger')],
  ['canonical admin-reply notification trigger is preserved', migration.includes('support_notify_customer_reply_after_message') && !migration.includes('drop trigger if exists trg_notify_customer_on_admin_support_reply')],
  ['migration is idempotent', migration.includes('drop trigger if exists') && migration.includes('drop function if exists')],
];
for (const [name, passed] of checks) {
  assert.ok(passed, name);
  console.log('PASS ' + name);
}
console.log('Support notification de-duplication audit passed: ' + checks.length + ' checks.');
