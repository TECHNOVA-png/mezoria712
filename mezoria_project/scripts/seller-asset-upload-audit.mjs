import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const edgePath = path.join(root, '..', 'supabase', 'functions', 'seller-upload-store-asset', 'index.ts');
const uiPath = path.join(root, 'src', 'pages', 'Studio', 'SellerCatalogueManager.tsx');
const edge = fs.readFileSync(edgePath, 'utf8');
const ui = fs.readFileSync(uiPath, 'utf8');

for (const [label, pattern] of [
  ['JWT user verification', /auth\.getUser\(token\)/],
  ['bounded request body', /MAX_REQUEST_BYTES[\s\S]*readBoundedBody/],
  ['JPG/PNG/WebP allowlist', /image\/jpeg[\s\S]*image\/png[\s\S]*image\/webp/],
  ['server-side signature validation', /matchesImageSignature\(bytes, file\.type\.toLowerCase\(\)\)/],
  ['store-scoped membership lookup', /seller_store_memberships[\s\S]*eq\("store_id", storeId\)[\s\S]*eq\("user_id", user\.id\)/],
  ['catalogue role authorization', /\["owner", "manager", "catalog_editor"\]/],
  ['product belongs to requested store', /seller_store_products[\s\S]*eq\("id", productId\)[\s\S]*eq\("store_id", storeId\)/],
  ['server-generated tenant path', /\$\{storeId\}\/products\/\$\{productId\}\/\$\{crypto\.randomUUID\(\)\}/],
  ['private server-side upload client', /admin\.storage[\s\S]*\.from\("seller-store-assets"\)[\s\S]*\.upload\(/],
  ['strict CORS wrapper', /withCors\(/],
]) {
  assert.match(edge, pattern, `Missing ${label} in seller upload Edge Function`);
}

assert.match(ui, /functions\.invoke\('seller-upload-store-asset'/, 'Seller catalogue must use the secure upload Edge Function');
assert.doesNotMatch(ui, /storage\.from\('seller-store-assets'\)\.upload\(/, 'Browser must not upload seller assets directly');
assert.match(ui, /Client-side checks provide quick feedback only/, 'Client-side signature checks must be documented as UX-only');
console.log('Seller asset upload security contract passed.');
