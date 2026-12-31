import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const editor = readFileSync(new URL('../src/pages/Studio/SellerStorefrontEditor.tsx', import.meta.url), 'utf8');
const sql = readFileSync(new URL('../../supabase/migrations/20261225120000_seller_storefront_builder.sql', import.meta.url), 'utf8');
const checks = [
  ['storefront config is tenant-keyed', sql.includes('store_id uuid primary key references public.seller_stores')],
  ['RLS enabled and browser writes revoked', sql.includes('enable row level security') && sql.includes('revoke all on public.seller_storefront_configs from public, anon, authenticated')],
  ['public reads require a published snapshot and store', sql.includes('published_config is not null') && sql.includes("s.status = 'published'")],
  ['draft RPC validates JSON object and size', sql.includes("jsonb_typeof(p_config) <> 'object'") && sql.includes('octet_length(p_config::text) > 65536')],
  ['section count and types are bounded', sql.includes('jsonb_array_length(v_sections) < 1') && sql.includes('jsonb_array_length(v_sections) > 40') && sql.includes("'hero','text','products','banner'")],
  ['storefront config version is constrained', sql.includes("p_config ->> 'version'") && sql.includes("<> '1'")],
  ['section identifiers must be unique', sql.includes("count(distinct value ->> 'id')") && sql.includes('unique ID')],
  ['section headings cannot be blank', sql.includes("char_length(pg_catalog.btrim(coalesce(v_section ->> 'title',''))) < 1")],
  ['server validates image URL protocol and credentials', sql.includes("^https://[^/[:space:]]+([/?#][^[:space:]]*)?$") && sql.includes("from '^https://[^/]*@'")],
  ['theme colours require six-digit hex', sql.includes("theme,accent") && sql.includes("theme,background") && sql.includes("theme,text") && sql.includes('[0-9A-Fa-f]{6}')],
  ['only active editor roles can save drafts', sql.includes("m.role in ('owner','manager','designer')")],
  ['publishing is owner-only and requires approved store', sql.includes("v_status <> 'published'") && sql.includes("m.role = 'owner'")],
  ['draft and publish actions are audited', sql.includes("'storefront_draft_saved'") && sql.includes("'storefront_published'")],
  ['anonymous access exposes published snapshot columns only', sql.includes('grant select (store_id,published_config,published_at) on public.seller_storefront_configs to anon')],
  ['RPCs are not executable by anon', sql.includes('revoke all on function public.save_seller_storefront_draft') && sql.includes('revoke all on function public.publish_seller_storefront')],
];
for (const [name, ok] of checks) assert.equal(ok, true, 'Seller storefront audit failed: ' + name);
const editorChecks = [
  ['theme palette presets are available',editor.includes('Store theme presets') && editor.includes('MÉZORIA Burgundy')],
  ['desktop tablet and mobile preview modes are available',editor.includes('previewMode') && editor.includes("'mobile'?'min(100%,390px)'")],
  ['sections can be duplicated',editor.includes('function duplicateSection') && editor.includes('Duplicate selected')],
  ['section images can be removed',editor.includes('Remove section image')],
  ['section images are validated as HTTPS before saving',editor.includes("parsed.protocol!=='https:'") && editor.includes('embedded credentials')],
  ['responsive sticky editor action bar offers preview, save and publish actions',editor.includes('aria-label="Storefront editor actions"') && editor.includes("position:'sticky'") && editor.includes('Open storefront ↗') && editor.includes("'Save draft'") && editor.includes('>Publish</button>')]
];
for (const [name,ok] of editorChecks) assert.equal(ok,true,'Seller storefront editor audit failed: '+name);
console.log('Seller storefront database and editor audit passed ('+(checks.length+editorChecks.length)+' assertions).');
