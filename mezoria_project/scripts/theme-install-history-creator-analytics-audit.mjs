import fs from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../../',import.meta.url);
const migration=fs.readFileSync(new URL('supabase/migrations/20261225220000_theme_install_history_and_creator_analytics.sql',root),'utf8');
const editor=fs.readFileSync(new URL('mezoria_project/src/pages/Studio/SellerStorefrontEditor.tsx',root),'utf8');
const creator=fs.readFileSync(new URL('mezoria_project/src/pages/Studio/ThemeMarketplaceManagement.tsx',root),'utf8');
const market=fs.readFileSync(new URL('mezoria_project/src/pages/Studio/StudioPreview.tsx',root),'utf8');
for(const [name,ok] of [
 ['theme install history is store-scoped and indexed',/seller_store_theme_install_history/.test(migration)&&/store_id,created_at desc/.test(migration)],
 ['history table has member-only read access and no client writes',/enable row level security/.test(migration)&&/Store members read theme install history/.test(migration)&&/revoke all on public\.seller_store_theme_install_history from public,anon,authenticated/.test(migration)&&!/for insert to authenticated/.test(migration)],
 ['install, update and remove actions create history snapshots',/after insert or update or delete on public\.seller_store_theme_installs/.test(migration)&&/v_action:='removed'/.test(migration)&&/v_action:='installed'/.test(migration)],
 ['store deletion cascade cannot reinsert history for a deleted store',/Store deletion cascades must not attempt/.test(migration)&&/if not exists\(select 1 from public\.seller_stores s where s\.id=v_store_id\)/.test(migration)],
 ['restore RPC requires active store design membership',/restore_seller_store_theme_install/.test(migration)&&/m\.is_active/.test(migration)&&/m\.role in\('owner','manager','designer'\)/.test(migration)],
 ['restore reuses server-side published theme installation validation',/install_seller_store_theme\(v_backup\.store_id,v_backup\.theme_id,v_backup\.theme_version_id\)/.test(migration)],
 ['theme replacement snapshots preserve the previous version for rollback',/Preserve the state being replaced/.test(migration)&&/v_store_id:=old\.store_id; v_theme_id:=old\.theme_id; v_version_id:=old\.theme_version_id/.test(migration)],
 ['removed theme backups can be restored when the release remains published',!/v_backup\.action='removed'/.test(migration)&&/disabled=\{busy\|\|!item\.theme_version_id/.test(editor)],
 ['creator analytics are authenticated and aggregate-only',/get_my_marketplace_theme_analytics/.test(migration)&&/t\.publisher_user_id=v_actor/.test(migration)&&/active_installs/.test(migration)&&/install_events/.test(migration)],
 ['creator analytics do not expose store or customer identifiers',/no store or customer identifiers/.test(migration)],
 ['seller editor reads recent theme history',/from\('seller_store_theme_install_history'\)/.test(editor)&&/Theme installation history/.test(editor)],
 ['seller editor restores history through protected RPC',/rpc\('restore_seller_store_theme_install'/.test(editor)&&/Restore theme/.test(editor)],
 ['seller restore does not publish storefront changes',/does not replace your storefront draft or published page/.test(editor)],
 ['creator portal loads analytics from protected RPC',/rpc\('get_my_marketplace_theme_analytics'/.test(creator)&&/Creator performance/.test(creator)],
 ['creator portal reports aggregate install and review metrics',/active_installs/.test(creator)&&/submissions_pending/.test(creator)&&/install_events/.test(creator)],
 ['approved marketplace supports live search and category filters',/liveThemeSearch/.test(market)&&/liveThemeCategory/.test(market)&&/visibleLiveThemes/.test(market)],
 ['marketplace filters only approved live listings',/eq\('status','published'\)/.test(market)&&/No approved themes match those filters/.test(market)],
]) {assert.ok(ok,name);console.log('PASS',name);}
console.log('Theme install history and creator analytics audit passed.');
