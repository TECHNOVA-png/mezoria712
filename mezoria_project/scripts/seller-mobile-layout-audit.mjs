import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const editor = readFileSync(new URL('../src/pages/Studio/SellerStorefrontEditor.tsx', import.meta.url), 'utf8');
const catalogue = readFileSync(new URL('../src/pages/Studio/SellerCatalogueManager.tsx', import.meta.url), 'utf8');
const responsiveGrid = /gridTemplateColumns:\s*'repeat\(auto-fit,minmax\(min\(100%,320px\),1fr\)\)'/;

assert.match(editor, responsiveGrid, 'Storefront editor must collapse into a single column on narrow screens.');
assert.match(catalogue, responsiveGrid, 'Catalogue manager must collapse into a single column on narrow screens.');
assert.match(editor, /aria-label=\{'Move section '\+\(index\+1\)\+' up'\}/, 'Section reorder controls must retain accessible labels.');
assert.match(catalogue, /aria-pressed=\{selected===product\.id\}/, 'Selected product state must remain exposed to assistive technology.');

console.log('Seller mobile layout audit passed (4 assertions).');

const editorSource = editor;
assert.match(editorSource, /Image URL \(optional, HTTPS only\)/, 'Storefront editor must expose an optional image URL field.');
assert.match(editorSource, /section\.imageUrl&&\/\^https:/, 'Storefront preview must render only HTTPS section images.');
assert.match(editorSource, /imageUrl===undefined \|\| \(typeof section\.imageUrl==='string'/, 'Saved image URLs must be validated when loading drafts.');
