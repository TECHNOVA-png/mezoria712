import fs from 'node:fs';import assert from 'node:assert/strict';
const root=new URL('../../',import.meta.url);
const sql=fs.readFileSync(new URL('supabase/migrations/20261225250000_seller_custom_storefront_pages.sql',root),'utf8');
const archiveSql=fs.readFileSync(new URL('supabase/migrations/20261225260000_seller_storefront_page_archive.sql',root),'utf8');
const publicPage=fs.readFileSync(new URL('mezoria_project/src/pages/Studio/SellerPublicStorefront.tsx',root),'utf8');
const app=fs.readFileSync(new URL('mezoria_project/src/App.tsx',root),'utf8');
const editor=fs.readFileSync(new URL('mezoria_project/src/pages/Studio/SellerStorefrontEditor.tsx',root),'utf8');
const checks=[
['custom pages are store scoped and slug unique',/unique\(store_id,slug\)/.test(sql)&&/store_id uuid not null/.test(sql)],
['public reads require published store and page',/status='published' and exists\(select 1 from public\.seller_stores/.test(sql)],
['draft writes require active seller editor role',/m\.is_active=true and m\.role in\('owner','manager','designer'\)/.test(sql)],
['page content schema and text limits are enforced',/jsonb_array_length\(p_content->'sections'\),0\) not between 1 and 20/.test(sql)&&/char_length\(coalesce\(v_section->>'body',''\)\)>3000/.test(sql)],
['unsafe executable content keys are rejected',/v_section\?'html' or v_section\?'script' or v_section\?'sql'/.test(sql)],
['only owner or manager can publish pages',/m\.role in\('owner','manager'\)/.test(sql)&&/publish_seller_storefront_page/.test(sql)],
['custom page publication is explicit and reversible',/case when p_publish then 'published' else 'draft' end/.test(sql)],
['editing a live page returns it to draft until republished',/status='draft',published_at=null/.test(sql)],
['seller editor creates, edits and publishes custom pages',/save_seller_storefront_page/.test(editor)&&/publish_seller_storefront_page/.test(editor)&&/editCustomPage/.test(editor)],
['public storefront loads published custom pages',/seller_storefront_pages/.test(publicPage)&&/loadedCustomPage/.test(publicPage)],
['custom pages have their own SEO metadata',/customPage\.meta_description/.test(publicPage)&&/customPage\.title/.test(publicPage)],
['custom pages appear in storefront navigation',/customPages\.map/.test(publicPage)],
['store routes accept custom page slugs',/path="\\/s\\/:slug\\/:page"/.test(app)],
['archive and restore require active owner or manager access',/m\\.role in\\('owner','manager'\\)/.test(archiveSql)&&/m\\.is_active=true/.test(archiveSql)],
['archiving removes page from published state and clears publish timestamp',/case when p_archive then 'archived' else 'draft' end/.test(archiveSql)&&/published_at=null/.test(archiveSql)],
['seller editor exposes archive and restore actions',/archive_seller_storefront_page/.test(editor)&&/archiveCustomPage/.test(editor)&&/Restore draft/.test(editor)],
['public storefront only loads published custom pages',/eq\\('status','published'\\)/.test(publicPage)]
];
for(const [name,ok] of checks){assert.ok(ok,name);console.log('PASS',name);}
console.log('Seller custom storefront page audit passed.');
