import fs from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url);
const migration=fs.readFileSync(new URL('../../supabase/migrations/20261225190000_theme_marketplace_installation.sql',import.meta.url),'utf8');
const editor=fs.readFileSync(new URL('../src/pages/Studio/SellerStorefrontEditor.tsx',import.meta.url),'utf8');
const market=fs.readFileSync(new URL('../src/pages/Studio/StudioPreview.tsx',import.meta.url),'utf8');
for(const [name,ok] of [
 ['theme catalogue and version records',/create table if not exists public\.marketplace_themes/.test(migration)&&/create table if not exists public\.marketplace_theme_versions/.test(migration)],
 ['tenant-specific active installation',/create table if not exists public\.seller_store_theme_installs/.test(migration)&&/store_id uuid primary key/.test(migration)],
 ['published theme/version gate',/v_theme_status<>'published' or v_version_status<>'published'/.test(migration)],
 ['store role authorization',/m\.role in\('owner','manager','designer'\)/.test(migration)],
 ['compatibility range enforcement',/v_min>1 or v_max<1/.test(migration)],
 ['declarative safe section allowlist',/not in\('hero','text','products','banner'\)/.test(migration)],
 ['reject executable theme payloads',/value \? 'script' or value \? 'html' or value \? 'sql'/.test(migration)],
 ['install/remove RPC grants',/grant execute on function public\.install_seller_store_theme/.test(migration)&&/grant execute on function public\.remove_seller_store_theme/.test(migration)],
 ['seller editor loads published theme catalogue',/from\('marketplace_themes'\)/.test(editor)&&/from\('marketplace_theme_versions'\)/.test(editor)],
 ['seller editor reads store installation',/from\('seller_store_theme_installs'\)/.test(editor)],
 ['seller editor invokes install and remove RPCs',/rpc\('install_seller_store_theme'/.test(editor)&&/rpc\('remove_seller_store_theme'/.test(editor)],
 ['seller editor applies layouts only to local draft state',/applyInstalledThemeLayout/.test(editor)&&/setConfig\(current=>\(\(\.\.\.current,theme:nextTheme,sections:nextSections/.test(editor)],
 ['seller editor requires explicit theme layout application',/Apply theme layout to draft/.test(editor)],
 ['seller editor protects existing content',/Your existing page content is not deleted/.test(editor)],
 ['public theme market reads only published listings',/from\('marketplace_themes'\)[\s\S]*?eq\('status','published'\)/.test(market)&&/APPROVED THEME CATALOGUE/.test(market)],
 ['storefront remains an independent saved draft editor',/save_seller_storefront_draft/.test(editor)],
]) {assert.ok(ok,name);console.log('PASS',name);}

for(const [name,ok] of [
 ['seller can preview a published theme before installation',/previewThemeVersionId/.test(editor)&&editor.includes('STORE THEME PREVIEW')&&editor.includes('Preview')],
 ['theme preview is separate from applying, saving and publishing',editor.includes('Preview only. Installing will not publish')&&/applyInstalledThemeLayout/.test(editor)&&/save_seller_storefront_draft/.test(editor)&&/publish_seller_storefront/.test(editor)],
]) {assert.ok(ok,name);console.log('PASS',name);}

for(const [name,ok] of [
 ['seller editor detects newer compatible theme releases',/created_at,manifest/.test(editor)&&/Theme update available/.test(editor)],
 ['seller can install a compatible theme update',/Update theme/.test(editor)&&/installTheme\(theme,latest\)/.test(editor)],
]) {assert.ok(ok,name);console.log('PASS',name);}
console.log('Theme marketplace installation audit passed.');
