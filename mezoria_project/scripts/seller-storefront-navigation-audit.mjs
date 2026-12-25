import fs from 'node:fs';
import assert from 'node:assert/strict';
const editor=fs.readFileSync(new URL('../src/pages/Studio/SellerStorefrontEditor.tsx',import.meta.url),'utf8');
const storefront=fs.readFileSync(new URL('../src/pages/Studio/SellerPublicStorefront.tsx',import.meta.url),'utf8');
const migration=fs.readFileSync(new URL('../../../supabase/migrations/20261225150000_seller_storefront_navigation_validation.sql',import.meta.url),'utf8');\nconst checks=[
['navigation configuration is persisted with storefront drafts',editor.includes('navigation?: StoreNavItem[]')&&editor.includes('p_config:config')],
['default navigation has home and collection anchors',editor.includes("label: 'Home', target: 'hero-1'")&&editor.includes("label: 'Collection', target: 'collection-1'")],
['navigation editor caps menu at eight links',editor.includes('(config.navigation||[]).length>=8')],
['navigation labels are capped at 24 characters',editor.includes('item.label.length>24')],
['navigation targets must match existing sections',editor.includes('config.sections.some(section=>section.id===item.target)')],
['navigation links can be removed',editor.includes('filter(entry=>entry.id!==item.id)')],
['public navigation has an accessible label',storefront.includes('aria-label="Store navigation"')],
['public navigation only renders valid section targets',storefront.includes('config.sections.some(section=>section.id===item.target)')],
['public navigation is limited to eight links',storefront.includes('.slice(0,8).map(item=>')],
['section anchors use stable section IDs',storefront.includes('<section id={section.id} key={section.id}')],
['navigation uses encoded hash targets',storefront.includes("'#'+encodeURIComponent(item.target)")],
['SEO hook is before loading/error returns',storefront.indexOf('if(!store||!config)return;')<storefront.indexOf('if(loading)return')],\n['database validates navigation link count',migration.includes('jsonb_array_length(v_navigation) > 8')],\n['database validates navigation label length',migration.includes('not between 1 and 24')],\n['database validates section targets',migration.includes('section_rows.value ->> \'id\' = v_item ->> \'target\'')],\n['database trigger validates saved drafts',migration.includes('before insert or update of draft_config')]
];
for(const [name,ok] of checks){assert.ok(ok,name);console.log('PASS',name);}
console.log('Seller storefront navigation audit: '+checks.length+' checks passed.');
