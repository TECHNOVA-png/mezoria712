import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(new URL('../../supabase/migrations/20261225070000_create_seller_store_rpc.sql', import.meta.url), 'utf8');
const foundation = readFileSync(new URL('../../supabase/migrations/20261225060000_seller_tenancy_schema_foundation.sql', import.meta.url), 'utf8');
const checks = [
  ['RPC derives caller from auth.uid', /v_user_id uuid := auth\.uid\(\)/.test(migration)],
  ['RPC does not accept owner ID', /create_seller_store\s*\(\s*p_name text,\s*p_slug text\s*\)/.test(migration) && !/p_owner_user_id/.test(migration)],
  ['RPC rejects unauthenticated callers', /if v_user_id is null[\s\S]*Authentication required/.test(migration)],
  ['store name is trimmed and bounded', /char_length\(v_name\) < 2 or char_length\(v_name\) > 80/.test(migration)],
  ['slug is canonicalized and bounded', /lower\(btrim\(coalesce\(p_slug/.test(migration) && /char_length\(v_slug\) < 3 or char_length\(v_slug\) > 48/.test(migration)],
  ['slug syntax rejects leading/trailing hyphens', /v_slug !~ '\^\[a-z0-9\]/.test(migration)],
  ['store creation is transactional by function call', /insert into public\.seller_stores[\s\S]*insert into public\.seller_store_memberships[\s\S]*insert into public\.seller_store_events/.test(migration)],
  ['owner membership is server-derived', /values \(v_store_id, v_user_id, 'owner', true/.test(migration)],
  ['creation writes audit event', /'store_created'/.test(migration)],
  ['event metadata contains no credentials', /jsonb_build_object\('status', 'draft', 'slug', v_slug\)/.test(migration)],
  ['SECURITY DEFINER uses empty search_path', /security definer\s+set search_path = ''/i.test(migration)],
  ['public and anon execution revoked', /revoke all on function public\.create_seller_store\(text, text\) from public, anon/.test(migration)],
  ['only authenticated receives execute', /grant execute on function public\.create_seller_store\(text, text\) to authenticated/.test(migration)],
  ['slug collision returns controlled error', /when unique_violation then[\s\S]*This store slug is already in use/.test(migration)],
  ['foundation keeps browser tables read-only', /revoke all on public\.seller_stores[\s\S]*from public, anon, authenticated/.test(foundation)],
  ['first-party commerce remains untouched', !/public\.orders|public\.payments|public\.order_items/.test(migration + foundation)],
];
for (const [name, passed] of checks) assert.equal(passed, true, 'Seller store RPC audit failed: ' + name);
console.log('Seller store RPC audit passed (' + checks.length + ' assertions).');
