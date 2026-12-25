import fs from 'node:fs';
import assert from 'node:assert/strict';
const editor=fs.readFileSync(new URL('../src/pages/Studio/SellerStorefrontEditor.tsx',import.meta.url),'utf8');
const storefront=fs.readFileSync(new URL('../src/pages/Studio/SellerPublicStorefront.tsx',import.meta.url),'utf8');
const migration=fs.readFileSync(new URL('../../supabase/migrations/20261225571000_seller_storefront_navigation_validation.sql',import.meta.url),'utf8');
const checks=[
['navigation configuration is persisted with storefront drafts',editor.includes('navigation?: StoreNavItem[]')&&editor.includes('p_config:config')],
['default navigation has home and collection anchors',editor.includes("label: 'Home', target: 'hero-1'")&&editor.includes("label: 'Collection', target: 'collection-1'")],
['navigation editor caps menu at eight links',editor.includes('(config.navigation||[]).length>=8')],
['navigation labels are capped at 24 characters',editor.includes('item.label.length>24')],
['navigation targets must match existing sections',editor.includes('config.sections.some(section=>section.id===item.target)')],
['navigation links can be removed',editor.includes('filter(entry=>entry.id!==item.id)')],
['public navigation has an accessible label',storefront.includes('aria-label="Store navigation"')],
['public navigation only renders valid section targets',storefront.includes('config.sections.some(section=>section.id===item.target)')],
['public navigation is limited to eight links',storefront.includes('.slice(0,8).map(item=>')],
['section anchors use stable section IDs',storefront.includes("id={'id' in section&&section.id?section.id:'custom-page-section-'+index}")&&storefront.includes("key={'id' in section&&section.id?section.id:index}")],
['navigation uses encoded hash targets',storefront.includes("'#'+encodeURIComponent(item.target)")],
['SEO hook is before loading/error returns',storefront.indexOf('if(!store||!config)return;')<storefront.indexOf('if(loading)return')],
['database validates navigation link count',migration.includes('jsonb_array_length(v_navigation) > 8')],
['database validates navigation label length',migration.includes('not between 1 and 24')],
['database validates section targets',migration.includes('section_rows.value ->> \'id\' = v_item ->> \'target\'')],
['database trigger validates saved drafts',migration.includes('before insert or update of draft_config')]
];
checks.push(
 ['public storefront emits Product structured data',storefront.includes("'@type':'Product'")],
 ['structured data includes product price and currency',storefront.includes('price:product.published_data.price')&&storefront.includes('priceCurrency:product.published_data.currency')],
 ['structured data is serialized safely as JSON',storefront.includes('script.textContent=JSON.stringify(')],
 ['structured data is removed on storefront cleanup',storefront.includes('return ()=>script.remove()')]
);
checks.push(
 ['editor offers About, FAQ and Contact templates',editor.includes("(['about','faq','contact'] as const)")],
 ['FAQ editor explains question and answer format',editor.includes('Questions and answers (one per line, separate each with |)')],
 ['public storefront renders FAQ items accessibly',storefront.includes('<details key={index}')&&storefront.includes('<summary style={{cursor:\'pointer\'' )],
 ['public storefront labels reusable page layouts',storefront.includes("'layout' in section&&section.layout?section.layout:section.kind")]
);
for(const [name,ok] of checks){assert.ok(ok,name);console.log('PASS',name);}
console.log('Seller storefront navigation audit: '+checks.length+' checks passed.');

const seoMigration=fs.readFileSync(new URL('../../supabase/migrations/20261225572000_seller_storefront_seo_validation.sql',import.meta.url),'utf8');
const seoChecks=[
 ['editor exposes SEO title field',editor.includes('SEO title')],
 ['editor caps SEO title at 60 characters',editor.includes('maxLength={60}')&&editor.includes('>60')],
 ['editor exposes SEO description field',editor.includes('Meta description')],
 ['editor caps SEO description at 160 characters',editor.includes('maxLength={160}')&&editor.includes('>160')],
 ['public page uses configured SEO title',storefront.includes("config.seo?.title")],
 ['public page uses configured SEO description',storefront.includes("config.seo?.description")],
 ['database enforces SEO title and description limits',seoMigration.includes("char_length(coalesce(v_seo ->> 'title','')) > 60")&&seoMigration.includes("char_length(coalesce(v_seo ->> 'description','')) > 160")],
 ['database trigger validates storefront SEO drafts',seoMigration.includes('before insert or update of draft_config')]
];
for(const [name,ok] of seoChecks){assert.ok(ok,name);console.log('PASS',name);}
console.log('Seller storefront SEO audit: '+seoChecks.length+' checks passed.');

const layoutMigration=fs.readFileSync(new URL('../../supabase/migrations/20261225573000_seller_storefront_section_layouts.sql',import.meta.url),'utf8');
const layoutChecks=[
 ['database allowlists standard, About, FAQ and Contact layouts',layoutMigration.includes("('standard','about','faq','contact')")],
 ['database rejects unsupported section layouts',layoutMigration.includes('Unsupported storefront section layout')],
 ['database validates section layout on draft writes',layoutMigration.includes('before insert or update of draft_config')]
];
for(const [name,ok] of layoutChecks){assert.ok(ok,name);console.log('PASS',name);}
console.log('Seller storefront layout audit: '+layoutChecks.length+' checks passed.');


const routeChecks=[
 ['public storefront is registered on a dedicated /s/:slug route',fs.readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8').includes('<Route path="/s/:slug" element={<SellerPublicStorefront/>}/>')],
 ['public storefront has dedicated nested page route',fs.readFileSync(new URL('../src/App.tsx',import.meta.url),'utf8').includes('<Route path="/s/:slug/:page" element={<SellerPublicStorefront/>}/>')],
 ['seller editor links to the public storefront route',editor.includes("to={'/s/'+store.slug}>View public storefront")],
 ['public storefront resolves About, FAQ and Contact page layouts',storefront.includes("about:'about',faq:'faq',contact:'contact'")],
 ['public storefront filters content for selected page route',storefront.includes('(customPage?customPage.content.sections:pageSections).map((section,index)=>')],
 ['public storefront navigation opens dedicated page routes on platform and custom domains',storefront.includes("route?storeBasePath+'/'+route:storeBasePath+'#'")],
];
for(const [name,ok] of routeChecks){assert.ok(ok,name);console.log('PASS',name);}
console.log('Seller storefront route audit: '+routeChecks.length+' checks passed.');
