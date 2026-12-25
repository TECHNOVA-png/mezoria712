import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const editor = readFileSync(new URL('../src/pages/Studio/SellerStorefrontEditor.tsx', import.meta.url), 'utf8');
const catalogue = readFileSync(new URL('../src/pages/Studio/SellerCatalogueManager.tsx', import.meta.url), 'utf8');
const responsiveGrid = /gridTemplateColumns:\s*'repeat\(auto-fit,minmax\(min\(100%,320px\),1fr\)\)'/;\nconst shell = readFileSync(new URL('../src/components/layout/SiteShell.tsx', import.meta.url), 'utf8');\nconst shop = readFileSync(new URL('../src/pages/Shop/Shop.tsx', import.meta.url), 'utf8');\nconst css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

assert.match(editor, responsiveGrid, 'Storefront editor must collapse into a single column on narrow screens.');
assert.match(catalogue, responsiveGrid, 'Catalogue manager must collapse into a single column on narrow screens.');
assert.match(editor, /aria-label=\{'Move section '\+\(index\+1\)\+' up'\}/, 'Section reorder controls must retain accessible labels.');
assert.match(catalogue, /aria-pressed=\{selected===product\.id\}/, 'Selected product state must remain exposed to assistive technology.');

console.log('Seller mobile layout audit passed (4 assertions).');

const editorSource = editor;
assert.match(editorSource, /Image URL \(optional, HTTPS only\)/, 'Storefront editor must expose an optional image URL field.');
assert.match(editorSource, /section\.imageUrl&&\/\^https:/, 'Storefront preview must render only HTTPS section images.');
assert.match(editorSource, /imageUrl===undefined \|\| \(typeof section\.imageUrl==='string'/, 'Saved image URLs must be validated when loading drafts.');\n\nassert.match(shell, /aria-label=\"Shopping cart\"/, 'Mobile header must retain an accessible cart link.');\nassert.match(shell, /aria-label=\{open \? 'Close menu' : 'Open menu'\}/, 'Mobile menu control must expose its open and closed state.');\nassert.match(shell, /aria-expanded=\{open\}/, 'Mobile menu control must expose expanded state.');\nassert.match(shell, /aria-hidden=\{!open\} inert=\{!open\}/, 'Closed mobile drawer must not expose hidden links to keyboard navigation.');\nassert.match(shell, /event\.key === 'Escape'/, 'Mobile drawer must close with Escape.');\nassert.match(css, /@media\(max-width:900px\)\{[^}]*\.desktop-nav\{display:none\}[^}]*\.mobile-menu-toggle\{display:flex/, 'Tablet and mobile widths must replace desktop navigation with the menu toggle.');\nassert.match(css, /@media\(max-width:620px\)\{[^}]*\.header-cart span\{display:none\}/, 'Small-screen header must retain a compact cart icon.');\nassert.match(css, /@media\(max-width:900px\)\{\.shop-hero\{[^}]*\.shop-product-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/, 'Shop grid must reduce to two columns at tablet widths.');\nassert.match(css, /@media\(max-width:620px\)\{\.shop-hero\{[^}]*\.shop-product-grid\{column-gap:12px/, 'Shop grid must use compact spacing on narrow screens.');\nassert.match(shop, /aria-label=\"Search products\"/, 'Shop search must have an accessible label.');\nassert.match(shop, /aria-label=\"Sort products\"/, 'Shop sort control must have an accessible label.');\nassert.match(shop, /aria-label=\"Filter by category\"/, 'Shop category filter must have an accessible label.');\nconsole.log('Seller and storefront mobile layout audit passed (19 assertions).');
