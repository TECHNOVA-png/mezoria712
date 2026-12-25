import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const sql = readFileSync(new URL('../../supabase/migrations/20261225120000_seller_storefront_builder.sql', import.meta.url), 'utf8');
const checks = [
  ['storefront config is tenant-keyed', /store_id uuid primary key references public\.seller_stores/.test(sql)],
  ['RLS enabled and browser writes revoked', /enable row level security/.test(sql) && /revoke all on public\.seller_storefront_configs from public, anon, authenticated/.test(sql)],
  ['public can read published snapshots only', /published_config is not null[\s\S]*s\.status = 'published'/.test(sql)],
  ['draft RPC validates JSON object and size', /jsonb_typeof\(p_config\) <> 'object'[\s\S]*65536/.test(sql)],
  ['section count and types are bounded', /jsonb_array_length\(v_sections\) < 1[\s\S]*> 40/.test(sql) && /'hero','text','products','banner'/.test(sql)],
  ['theme colours require six-digit hex', /theme,accent[\s\S]*#[0-9A-Fa-f]\{6\}/.test(sql)],
  ['only active editor roles can save drafts', /m\.role in \('owner','manager','designer'\)/.test(sql)],
  ['publishing is owner-only and requires approved store', /v_status <> 'published'[\s\S]*m\.role = 'owner'/.test(sql)],
  ['draft and publish actions are audited', /'storefront_draft_saved'/.test(sql) && /'storefront_published'/.test(sql)],
  ['anonymous access exposes published snapshot columns only',/grant select \(store_id,published_config,published_at\) on public\.seller_storefront_configs to anon/.test(sql)],
  ['RPCs are not executable by anon', /revoke all on function public\.save_seller_storefront_draft[\s\S]*revoke all on function public\.publish_seller_storefront/.test(sql)],
];
for (const [name, ok] of checks) assert.equal(ok, true, 'Seller storefront audit failed: ' + name);
console.log('Seller storefront database audit passed (' + checks.length + ' assertions).');
