import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const migration=readFileSync(new URL('../../supabase/migrations/20261225570000_seller_storefront_version_history.sql',import.meta.url),'utf8');
const ui=readFileSync(new URL('../src/pages/Studio/SellerStorefrontEditor.tsx',import.meta.url),'utf8');
const checks=[
 ['version snapshots are tenant scoped',migration.includes('store_id uuid not null references public.seller_stores')],
 ['snapshot payloads are bounded',migration.includes('octet_length(snapshot::text) <= 65536')],
 ['history table has per-store version uniqueness',migration.includes('unique (store_id, version_number)')],
 ['history is protected by RLS',migration.includes('enable row level security')&&migration.includes('Store members read storefront versions')],
 ['anonymous history access is revoked',migration.includes('revoke all on public.seller_storefront_versions from public, anon, authenticated')],
 ['history capture runs on draft insert and change',migration.includes('after insert or update of draft_config on public.seller_storefront_configs')],
 ['unchanged draft updates do not create duplicate snapshots',migration.includes('new.draft_config is not distinct from old.draft_config')],
 ['history retention is limited to 50 versions per store',migration.includes('offset 50')],
 ['restore RPC requires authentication',migration.includes('if v_actor is null then raise exception')&&migration.includes('Authentication required')],
 ['restore RPC checks active editor membership',migration.includes("m.role in ('owner','manager','designer')")&&migration.includes('m.is_active = true')],
 ['restore RPC only reads versions from the requested store',migration.includes('where id = p_version_id and store_id = p_store_id')],
 ['restore RPC updates the draft rather than published snapshot',migration.includes('set draft_config = v_snapshot')],
 ['restore RPC is not executable by anonymous users',migration.includes('revoke all on function public.restore_seller_storefront_version(uuid,uuid) from public,anon')],
 ['restore actions are recorded in seller events',migration.includes("'storefront_version_restored'")],
 ['editor loads recent version history',ui.includes("from('seller_storefront_versions')")&&ui.includes(".limit(20)")],
 ['editor can restore a selected draft version',ui.includes("rpc('restore_seller_storefront_version'")&&ui.includes('Restore draft')],
 ['restore warns that live storefront remains unchanged',ui.includes('Your published storefront will not change until you publish again')],
 ['history query failures do not block the editor',ui.includes('Version history becomes available after the storefront history migration is applied.')],
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller storefront version history audit failed: '+name);
console.log('Seller storefront version history audit passed ('+checks.length+' assertions).');
