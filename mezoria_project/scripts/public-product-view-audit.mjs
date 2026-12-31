import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root = process.cwd();
const migration = fs.readFileSync(path.join(root, '..', 'supabase', 'migrations', '20261231101633_add_safe_public_product_views.sql'), 'utf8');
const securityMigration = fs.readFileSync(path.join(root, '..', 'supabase', 'migrations', '20261231102542_make_public_views_security_invoker.sql'), 'utf8');
const stockLookupMigration = fs.readFileSync(path.join(root, '..', 'supabase', 'migrations', '20261231103210_bound_public_variant_stock_lookup.sql'), 'utf8');
const service = fs.readFileSync(path.join(root, 'src', 'services', 'productService.ts'), 'utf8');
const shop = fs.readFileSync(path.join(root, 'src', 'pages', 'Shop', 'Shop.tsx'), 'utf8');
const details = fs.readFileSync(path.join(root, 'src', 'pages', 'Product', 'ProductDetails.tsx'), 'utf8');

assert.match(migration, /create or replace view public\.public_products[\s\S]*security_barrier = true/i);
assert.match(migration, /where p\.status = 'published'/i);
assert.match(migration, /null::text as download_object_path/i);
assert.doesNotMatch(migration, /p\.(notion_template_url|checkout_url|fulfillment_provider)\b/i);
assert.match(migration, /create or replace view public\.public_product_variants[\s\S]*where v\.is_active = true[\s\S]*p\.status = 'published'/i);
assert.match(securityMigration, /alter view public\.public_products set \(security_invoker = true\)/i);
assert.match(securityMigration, /alter view public\.public_product_variants set \(security_invoker = true\)/i);
assert.match(stockLookupMigration, /cardinality\(p_product_ids\) between 1 and 100/i);
assert.match(stockLookupMigration, /p_product_ids is not null/i);
assert.match(service, /from\('public_products'\)/);
assert.doesNotMatch(service, /from\('products'\)/);
assert.match(shop, /from\('public_product_variants'\)/);
assert.doesNotMatch(shop, /from\('product_variants'\)/);
assert.match(details, /from\('public_product_variants'\)/);
assert.doesNotMatch(details, /from\('product_variants'\)/);
console.log('Public product projection security contract passed.');
