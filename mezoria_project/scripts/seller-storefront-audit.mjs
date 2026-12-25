import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const editor = readFileSync(new URL('../src/pages/Studio/SellerStorefrontEditor.tsx', import.meta.url), 'utf8');
const sql = readFileSync(new URL('../../supabase/migrations/20261225120000_seller_storefront_builder.sql', import.meta.url), 'utf8');
const checks = [
  ['storefront config is tenant-keyed', /store_id uuid primary key references public\\.seller_stores/.test(sql)],
  ['RLS enabled and browser writes revoked', /enable row level security/.test(sql) && /revoke all on public\\.seller_storefront_configs from public, anon, authenticated/.test(sql)],
  ['public can read published snapshots only', /published_config is not null[\\s\\S]*s\\.status = 'published'/.test(sql)],
  ['draft RPC validates JSON object and size', /jsonb_typeof\\(p_config\\) <> 'object'[\\s\\S]*65536/.test(sql)],
  ['section count and types are bounded', /jsonb_array_length\\(v_sections\\) < 1[\\s\\S]*> 40/.test(sql) && /'hero','text','products','banner'/.test(sql)],
  ['storefront config version is constrained', sql.includes("p_config ->> 'version'") && sql.includes("<> '1'")],
  ['section identifiers must be unique', /count\\(distinct value ->> 'id'\\)/.test(sql) && sql.includes('unique ID')],
  ['section headings cannot be blank', sql.includes("char_length(pg_catalog.btrim(coalesce(v_section ->> 'title',''))) < 1")],
  ['server validates image URL protocol and credentials', sql.includes("^https://[^/[:space:]]+([/?#][^[:space:]]*)?$") && sql.includes("from '^https://[^/]*@'")],
  ['theme colours require six-digit hex', /theme,accent[\\s\\S]*#[0-9A-Fa-f]\\{6\\}/.test(sql)],
  ['only active editor roles can save drafts', /m\\.role in \\('owner','manager','designer'\\)/.test(sql)],
  ['publishing is owner-only and requires approved store', /v_status <> 'published'[\\s\\S]*m\\.role = 'owner'/.test(sql)],
  ['draft and publish actions are audited', /'storefront_draft_saved'/.test(sql) && /'storefront_published'/.test(sql)],
  ['anonymous access exposes published snapshot columns only',/grant select \\(store_id,published_config,published_at\\) on public\\.seller_storefront_configs to anon/.test(sql)],
  ['RPCs are not executable by anon', /revoke all on function public\\.save_seller_storefront_draft[\\s\\S]*revoke all on function public\\.publish_seller_storefront/.test(sql)],
];
for (const [name, ok] of checks) assert.equal(ok, true, 'Seller storefront audit failed: ' + name);
const editorChecks = [
  ['theme palette presets are available',editor.includes('Store theme presets') && editor.includes('MÉZORIA Burgundy')],
  ['desktop tablet and mobile preview modes are available',editor.includes('previewMode') && editor.includes("'mobile'?'min(100%,390px)'")],
  ['sections can be duplicated',editor.includes('function duplicateSection') && editor.includes('Duplicate selected')],
  ['section images can be removed',editor.includes('Remove section image')],
  ['section images are validated as HTTPS before saving',editor.includes("parsed.protocol!=='https:'") && editor.includes('embedded credentials')]
];
for (const [name,ok] of editorChecks) assert.equal(ok,true,'Seller storefront editor audit failed: '+name);
console.log('Seller storefront database and editor audit passed ('+(checks.length+editorChecks.length)+' assertions).');
