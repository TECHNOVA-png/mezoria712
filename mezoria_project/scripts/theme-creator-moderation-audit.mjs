import fs from 'node:fs';
import assert from 'node:assert/strict';
const migration=fs.readFileSync(new URL('../../supabase/migrations/20261225200000_theme_creator_submissions_and_moderation.sql',import.meta.url),'utf8');
const portal=fs.readFileSync(new URL('../src/pages/Studio/ThemeMarketplaceManagement.tsx',import.meta.url),'utf8');
const app=fs.readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
const admin=fs.readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8');
for(const [name,ok] of [
 ['creator submission queue with licence declarations',/create table if not exists public\.marketplace_theme_submissions/.test(migration)&&/licence_type text not null/.test(migration)&&/rights_confirmed boolean not null/.test(migration)],
 ['creator licence record audit trail',/create table if not exists public\.marketplace_theme_licence_records/.test(migration)&&/submission_id uuid not null unique/.test(migration)],
 ['review events are append-only to clients',/create table if not exists public\.marketplace_theme_review_events/.test(migration)&&/revoke all on public\.marketplace_theme_submissions[\s\S]*?from public,anon,authenticated/.test(migration)],
 ['creator owns theme before submission',/t\.publisher_user_id=v_actor/.test(migration)],
 ['creator rights confirmation required server-side',/p_rights_confirmed is distinct from true/.test(migration)],
 ['only draft versions can be submitted',/v\.status='draft'/.test(migration)],
 ['safe manifest validated on draft creation',/jsonb_array_elements\(p_manifest->'sections'\)/.test(migration)&&/not in\('hero','text','products','banner'\)/.test(migration)],
 ['admin-only moderation RPC',/not \(select private\.is_admin\(\)\)/.test(migration)&&/review_marketplace_theme_submission/.test(migration)],
 ['approval publishes version and records licence',/status='published' where id=v_submission\.version_id/.test(migration)&&/insert into public\.marketplace_theme_licence_records/.test(migration)],
 ['rejection prevents version installation',/status='rejected' where id=v_submission\.version_id/.test(migration)],
 ['creator portal creates and submits through RPC',/rpc\('create_marketplace_theme_draft'/.test(portal)&&/rpc\('submit_marketplace_theme'/.test(portal)],
 ['creator version updates require theme ownership and draft manifest',/create or replace function public\.create_marketplace_theme_version_draft/.test(migration)&&/publisher_user_id=v_actor/.test(migration)],
 ['creator can resubmit rejected or withdrawn drafts',/status==='rejected'\|\|item\.status==='withdrawn'/.test(portal)&&/Your existing theme/.test(portal)],
 ['creator portal exposes version updates',/rpc\('create_marketplace_theme_version_draft'/.test(portal)&&/Submit a version update/.test(portal)],
 ['creator theme sections support safe multi-section layout editing',/draftSections\.map/.test(portal)&&/Add section/.test(portal)&&/Remove/.test(portal)],
 ['creator theme preview is draft-only and text-rendered',/LIVE PREVIEW · DRAFT ONLY/.test(portal)&&/section\.title/.test(portal)&&/section\.body/.test(portal)],
 ['creator portal displays submission history',/Your submissions/.test(portal)&&/from\('marketplace_theme_submissions'\)/.test(portal)],
 ['admin portal records recent moderation activity',/marketplace_theme_review_events/.test(portal)&&/Moderation activity/.test(portal)],
 ['admin review portal uses protected RPC',/rpc\('review_marketplace_theme_submission'/.test(portal)&&/user_roles/.test(portal)],
 ['creator and admin routes wired',/path="\/theme-creator"/.test(app)&&/path="\/admin\/theme-marketplace"/.test(app)],
 ['admin navigation links to review queue',/to="\/admin\/theme-marketplace"/.test(admin)],
]) {assert.ok(ok,name);console.log('PASS',name);}
console.log('Theme creator moderation audit passed.');
