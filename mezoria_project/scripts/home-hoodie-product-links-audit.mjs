import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const home = readFileSync(new URL('../src/pages/Home/HomePage.tsx', import.meta.url), 'utf8');
const product = readFileSync(new URL('../src/pages/Product/ProductDetails.tsx', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../../supabase/migrations/20261229110000_publish_existing_hoodie_catalogue.sql', import.meta.url), 'utf8');

assert.ok(home.includes('getPublishedProducts'), 'Homepage must load the published catalogue.');
assert.ok(home.includes("product.product_type === 'physical'"), 'Homepage hanger rail must include all published physical hoodies.');
assert.ok(home.includes('to={`/product/${encodeURIComponent(product.slug || product.id)}`}'), 'Each hanger item must open its matching product detail route.');
assert.ok(home.includes('product.image_url'), 'Hanger items must use the actual product image.');
assert.ok(home.includes('hanger-product-piece'), 'Hoodies must use the clean hanger cutout presentation.');
assert.ok(product.includes('getPublishedProductBySlug(slug)'), 'Product detail route must load the selected published hoodie.');
assert.ok(product.includes('product_variants'), 'Hoodie product details must load size and colour variants.');
assert.ok(product.includes('Pakistan'), 'Product details must communicate local physical delivery restrictions.');
assert.ok(/where product_type = 'physical'[\s\S]*?status in \('draft', 'pending'\)/i.test(migration), 'Forward migration must publish existing draft/pending first-party physical products.');
assert.ok(!migration.includes('seller_store_products'), 'Publishing migration must not modify independent seller catalogue records.');

console.log('Homepage hoodie product-link audit passed.');
