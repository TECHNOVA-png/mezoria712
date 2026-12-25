import fs from 'node:fs';
import assert from 'node:assert/strict';
const migration=fs.readFileSync(new URL('../../supabase/migrations/20261225210000_theme_release_history_and_licence_controls.sql',import.meta.url),'utf8');
const portal=fs.readFileSync(new URL('../src/pages/Studio/ThemeMarketplaceManagement.tsx',import.meta.url),'utf8');
const market=fs.readFileSync(new URL('../src/pages/Studio/StudioPreview.tsx',import.meta.url),'utf8');
for(const [name,ok] of [
 ['rollback only copies previously published release from creator-owned theme',/publisher_user_id=v_actor and status='published'/.test(migration)&&/status='published'/.test(migration)&&/v_source\.manifest/.test(migration)],
 ['rollback creates a draft rather than replacing live version',/compatibility_min,compatibility_max,status\)[\s\S]*?'draft'/.test(migration)],
 ['creator may withdraw only own pending submission',/creator_user_id<>v_actor or v_row\.status<>'pending'/.test(migration)&&/status='withdrawn'/.test(migration)],
 ['admin-only theme archive RPC',/not \(select private\.is_admin\(\)\)/.test(migration)&&/status='archived'/.test(migration)],
 ['admin archive writes a moderation event',/values\(null,p_theme_id,v_actor,'archived'/.test(migration)],
 ['approved licence records reject update and delete',/before update or delete on public\.marketplace_theme_licence_records/.test(migration)&&/immutable audit evidence/.test(migration)],
 ['creator portal supports multiple safe section types and limits',/Theme layout sections/.test(portal)&&/draftSections.length>=40/.test(portal)&&/value=\"products\"/.test(portal)],
 ['creator portal exposes approved release history',/marketplace_theme_versions/.test(portal)&&/status','published'/.test(portal)],
 ['creator portal creates rollback as new submission',/rpc\('create_marketplace_theme_rollback_draft'/.test(portal)&&/Restore a previous release/.test(portal)],
 ['creator portal can withdraw pending submission',/rpc\('withdraw_marketplace_theme_submission'/.test(portal)&&/Withdraw pending submission/.test(portal)],
 ['admin moderation timeline shows recent archive and review actions',/marketplace_theme_review_events/.test(portal)&&/Moderation activity/.test(portal)],
 ['public marketplace previews only approved manifest versions',/eq\\('status','published'\\)/.test(market)&&/CURRENT RELEASE PREVIEW/.test(market)&&/compatibility_min<=1/.test(market)],
 ['admin review renders safe manifest preview',/Safe theme preview/.test(portal)&&/item\\.version\\?\\.manifest\\?\\.sections/.test(portal)],
 ['creator portal shows published release history',/Published release history/.test(portal)&&/release\\.changelog/.test(portal)],
 ['admin portal exposes delisting and licence register',/rpc\('archive_marketplace_theme'/.test(portal)&&/Creator licence register/.test(portal)],
]) {assert.ok(ok,name);console.log('PASS',name);}
console.log('Theme release lifecycle audit passed.');
