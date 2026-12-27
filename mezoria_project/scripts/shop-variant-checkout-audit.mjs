import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const migration = read('../supabase/migrations/20261227100000_variant_aware_shop_checkout.sql');
const checkout = read('../supabase/functions/create-order/index.ts');
const detail = read('src/pages/Product/ProductDetails.tsx');
const customerOrders = read('src/pages/Dashboard/CustomerOrders.tsx');
const inventory = read('src/pages/Admin/InventoryManager.tsx');

const createStart = migration.indexOf('create or replace function public.create_order_atomic');
const createEnd = migration.indexOf('revoke all on function public.create_order_atomic', createStart);
const create = migration.slice(createStart, createEnd);
const releaseStart = migration.indexOf('create or replace function public.release_order_inventory_reservation');
const releaseEnd = migration.indexOf('revoke all on function public.release_order_inventory_reservation', releaseStart);
const release = migration.slice(releaseStart, releaseEnd);

const checks = [
  ['order items retain selected variant ID, size, colour, SKU and display label', /variant_id uuid references/.test(migration) && /variant_size text/.test(migration) && /variant_color text/.test(migration) && /variant_sku text/.test(migration) && /variant_label text/.test(migration) && /variant_size, variant_color, variant_sku, variant_label/.test(create)],
  ['inventory movement ledger records the selected variant', /inventory_movements[\\s\\S]*?add column if not exists variant_id/.test(migration) && /product_id, variant_id, quantity_change/.test(create)],
  ['same product can appear in separate order lines when variants differ', /count\\(distinct \\(\\(value->>'product_id'\\) \\|\\| ':' \\|\\| coalesce\\(value->>'variant_id', 'base'\\)\\)\\)/.test(create)],
  ['selected variant is locked and validated against its parent physical product', /for update of pv/.test(create) && /v_variant_id and product_id = v_product.id/.test(create) && /v_product.product_type <> 'physical'/.test(create)],
  ['server validates variant-specific price rather than trusting browser price', /coalesce\\(v_variant.price, v_product.sale_price, v_product.price, 0\\)/.test(create) && /round\\(v_expected_price, 2\\) <> round\\(v_unit_price, 2\\)/.test(create)],
  ['checkout deducts variant stock atomically and writes movement history', /update public.product_variants[\\s\\S]*?stock_quantity = stock_quantity - v_quantity/.test(create) && /'order_deduction', 'Hoodie variant stock reserved by checkout'/.test(create)],
  ['unpaid rejection, cancellation and expiry restore the correct variant stock', /update public.product_variants[\\s\\S]*?stock_quantity = stock_quantity \\+ v_added/.test(release) && /release_order_inventory_reservation/.test(migration)],
  ['checkout API normalizes each product plus variant as a separate cart line', /product_id:\\s*id,variant_id:\\s*variantId/.test(checkout) && /id\+"::"\+\(variantId\|\|"base"\)/.test(checkout)],
  ['hoodie UI hides the colour picker when only one colour exists', /availableColors.length > 1/.test(detail) && /product-variant-single-colour/.test(detail)],
  ['hoodie size options show and disable sold-out sizes', /sizeRows.some\\(\\(variant\\) => variant.is_active && variant.stock_quantity > 0\\)/.test(detail) && /disabled=\\{soldOut\\}/.test(detail)],
  ['customer order history displays the selected option and SKU', /variant_label,variant_sku/.test(customerOrders) && /variant_label\\?:string/.test(customerOrders)],
  ['admin inventory supports separate variant-level stock adjustments', /admin_adjust_product_variant_stock/.test(inventory) && /product_variants/.test(inventory)],
];

for (const [name, condition] of checks) {
  assert.ok(condition, 'Shop variant checkout audit failed: ' + name);
  console.log('PASS ' + name);
}
console.log('Shop variant checkout audit passed (' + checks.length + ' assertions).');
