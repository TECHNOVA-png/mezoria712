import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sql = readFileSync(new URL('../../supabase/migrations/20261225060000_seller_tenancy_schema_foundation.sql', import.meta.url), 'utf8');
const checks = [
  ['seller stores are distinct from first-party orders', /create table if not exists public\.seller_stores/.test(sql) && !/alter table public\.orders/.test(sql)],
  ['store ownership references auth users', /owner_user_id uuid not null references auth\.users\(id\) on delete restrict/.test(sql)],
  ['store slug has case-insensitive unique index', /seller_stores_slug_lower_uidx[\s\S]*lower\(slug\)/.test(sql)],
  ['membership is unique per store and user', /unique \(store_id, user_id\)/.test(sql)],
  ['owner membership cannot be deactivated', /check \(role <> 'owner' or is_active = true\)/.test(sql)],
  ['invitation roles exclude owner', /role in \('manager','catalog_editor','designer','analyst','support_readonly'\)/.test(sql)],
  ['invitation stores token hash only', /token_hash text not null unique/.test(sql) && !/raw_token/.test(sql)],
  ['invitation token hash is not selectable by browser roles', /grant select \\(id, store_id, email, role, status, expires_at, created_by, accepted_by, accepted_at, created_at\\)[\\s\\S]*on public\\.seller_store_invitations to authenticated/.test(sql)],
  ['pending invitation email is unique per store', /seller_store_one_pending_invite_email_uidx/.test(sql)],
  ['all four tables enable RLS', (sql.match(/enable row level security/g) || []).length === 4],
  ['browser roles receive no table mutations', /revoke all on public\.seller_stores[\s\S]*from public, anon, authenticated/.test(sql)],
  ['authenticated users receive select only', /grant select on public\.seller_stores[\s\S]*to authenticated/.test(sql)],
  ['membership helper uses auth.uid', /m\.user_id = \(select auth\.uid\(\)\)/.test(sql)],
  ['store events constrain event types', /ownership_transferred/.test(sql) && /event_type text not null check/.test(sql)],
  ['migration leaves first-party checkout untouched', !/public\.orders|public\.payments|public\.order_items/.test(sql)],
];
for (const [name, passed] of checks) assert.equal(passed, true, 'Seller tenancy migration audit failed: ' + name);
console.log('Seller tenancy migration audit passed (' + checks.length + ' assertions).');
