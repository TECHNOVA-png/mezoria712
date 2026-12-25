import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const sql=readFileSync(new URL('../../supabase/migrations/20261225130000_seller_store_catalogue.sql',import.meta.url),'utf8');
const checks=[
['catalogue is tenant scoped',/store_id uuid not null references public\.seller_stores/.test(sql)],
['draft and published snapshots are separate',/draft_data jsonb not null[\s\S]*published_data jsonb/.test(sql)],
['public reads require published product and store',/status = 'published' and published_data is not null[\s\S]*s\.status = 'published'/.test(sql)],
['browser direct writes are revoked',/revoke all on public\.seller_store_products from public,anon,authenticated/.test(sql)],
['product input is bounded and validated',/32768[\s\S]*title must contain 2 to 120[\s\S]*5,000 characters/.test(sql)],
['slug and price are validated',/v_slug !~ '\^\[a-z0-9\]/.test(sql)&&/v_price <= 0/.test(sql)],
['only catalogue roles save drafts',/m\.role in \('owner','manager','catalog_editor'\)/.test(sql)],
['only owner and manager publish',/m\.role in \('owner','manager'\) and m\.is_active = true/.test(sql)],
['product updates do not change public snapshot before publish',/set draft_data = v_payload,updated_at/.test(sql)&&/published_data = draft_data,status = 'published'/.test(sql)],
['anonymous product reads expose published snapshot columns only',/grant select \(id,store_id,status,published_data,published_at\) on public\.seller_store_products to anon/.test(sql)],
['published product slugs are unique per store',/seller_store_products_published_slug_uidx/.test(sql)],
['public store identity is column-limited',/grant select \(id,name,slug,status,created_at\) on public\.seller_stores to anon/.test(sql)],
['RPCs are not executable by anon',/revoke all on function public\.save_seller_store_product[\s\S]*revoke all on function public\.publish_seller_store_product/.test(sql)],
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller catalogue audit failed: '+name);
console.log('Seller catalogue database audit passed ('+checks.length+' assertions).');
