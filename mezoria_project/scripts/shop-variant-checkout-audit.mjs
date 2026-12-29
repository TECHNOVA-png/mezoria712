import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const migration = read('../supabase/migrations/20261227100000_variant_aware_shop_checkout.sql');
const deliveryMigration = read('../supabase/migrations/20261227110000_hoodie_delivery_promotion.sql');
const variantInventoryMigration = read('../supabase/migrations/20261227140000_admin_variant_inventory_adjustment.sql');
const checkout = read('../supabase/functions/create-order/index.ts');
const detail = read('src/pages/Product/ProductDetails.tsx');
const customerOrders = read('src/pages/Dashboard/CustomerOrders.tsx');
const inventory = read('src/pages/Admin/InventoryManager.tsx');
const adminSettings = read('src/pages/Admin/AdminContentSettings.tsx');
const app = read('src/App.tsx');
const shop = read('src/pages/Shop/Shop.tsx');

const createStart = migration.indexOf('create or replace function public.create_order_atomic');
const createEnd = migration.indexOf('revoke all on function public.create_order_atomic', createStart);
const create = migration.slice(createStart, createEnd);
const createDeclarations = create.slice(create.indexOf('declare'), create.indexOf('begin'));
const releaseStart = migration.indexOf('create or replace function public.release_order_inventory_reservation');
const releaseEnd = migration.indexOf('revoke all on function public.release_order_inventory_reservation', releaseStart);
const release = migration.slice(releaseStart, releaseEnd);

const checks = [
  ['order items retain selected variant ID, size, colour, SKU and display label',
    ['variant_id uuid references', 'variant_size text', 'variant_color text', 'variant_sku text', 'variant_label text'].every((value) => migration.includes(value)) && create.includes('variant_size, variant_color, variant_sku, variant_label')],
  ['inventory movement ledger records the selected variant',
    migration.includes('alter table public.inventory_movements') && migration.includes('add column if not exists variant_id') && create.includes('product_id, variant_id, quantity_change')],
  ['same product can appear in separate order lines when variants differ',
    create.includes("count(distinct ((value->>'product_id') || ':' || coalesce(value->>'variant_id', 'base')))")],
  ['selected variant is locked and validated against its parent physical product',
    create.includes('for update of pv') && create.includes('v_variant_id and product_id = v_product.id') && create.includes("v_product.product_type <> 'physical'")],
  ['server validates variant-specific price rather than trusting browser price',
    create.includes('coalesce(v_variant.price, v_product.sale_price, v_product.price, 0)') && create.includes('round(v_expected_price, 2) <> round(v_unit_price, 2)')],
  ['checkout deducts variant stock atomically and writes movement history',
    create.includes('update public.product_variants') && create.includes('stock_quantity = stock_quantity - v_quantity') && create.includes("'order_deduction', 'Hoodie variant stock reserved by checkout'")],
  ['unpaid rejection, cancellation and expiry restore the correct variant stock',
    release.includes('update public.product_variants') && release.includes('stock_quantity = stock_quantity + v_added')],
  ['checkout API normalizes each product plus variant as a separate cart line',
    checkout.includes('product_id:id,variant_id:variantId') && checkout.includes('id+"::"+(variantId||"base")')],
  ['checkout API accepts only bounded JSON request bodies', checkout.includes('MAX_BODY_BYTES=16*1024') && checkout.includes('readBoundedJson(req)') && checkout.includes('req.body.getReader()') && checkout.includes('total>MAX_BODY_BYTES')],
  ['checkout API rejects non-JSON and oversized requests with explicit status codes', checkout.includes('UnsupportedMediaType') && checkout.includes('PayloadTooLarge') && checkout.includes('},413)') && checkout.includes('},415)')],
  ['checkout API requires a verified authenticated user before processing order details', checkout.indexOf('auth.getUser(token)') < checkout.indexOf('readBoundedJson(req)')],
  ['checkout API requires a valid idempotency key for every checkout attempt', checkout.includes('checkout_request_id') && checkout.includes('A valid checkout request key is required.')],
  ['checkout API aggregates duplicate product-variant lines and caps quantity at 20', checkout.includes('normalized.get(key)') && checkout.includes('quantity:(existing?.quantity||0)+raw') && checkout.includes('item.quantity>20')],
  ['checkout API rejects a variant that does not belong to the selected product or is inactive', checkout.includes('variant.product_id!==p.id') && checkout.includes('variant.is_active!==true')],
  ['checkout API restricts physical products and COD to Pakistan', checkout.includes('Hoodies and physical products are currently available in Pakistan only.') && checkout.includes('Cash on delivery is only available for physical-product-only orders delivered in Pakistan.')],
  ['checkout API verifies private digital download files before accepting an order', checkout.includes('download_object_path') && checkout.includes('storage.from("product-files").list') && checkout.includes('private download file is missing')],
  ['admin hoodie editor provides structured size, colour, SKU, stock and availability controls', app.includes('Size & colour options') && app.includes('Add size / colour') && app.includes('Stock quantity') && app.includes('Low-stock alert') && app.includes('Available to customers') && !app.includes('Hoodie variants (JSON)')],
  ['hoodie UI hides the colour picker when only one colour exists',
    detail.includes('availableColors.length > 1') && detail.includes('product-variant-single-colour')],
  ['variant inventory remains authoritative even if base product tracking is disabled',
    detail.includes('hasVariants ? !selectedVariant || !selectedVariant.is_active || selectedStock < 1') && detail.includes('(hasVariants || product?.track_inventory === true)') && shop.includes('product.has_variant_definitions ? availableStock > 0')],
  ['hoodie size options show and disable sold-out sizes',
    detail.includes('sizeRows.some((variant) => variant.is_active && variant.stock_quantity > 0)') && detail.includes('disabled={soldOut}')],
  ['product detail quantity is stock-aware and adds each requested unit to the matching variant',
    detail.includes('maxQuantity = isPhysical') && detail.includes('quantity > maxQuantity') && detail.includes('add(cartProduct, quantity)') && detail.includes('addedCount > 0')],
  ['customer order history displays the selected option and SKU',
    customerOrders.includes('variant_label,variant_sku') && customerOrders.includes('variant_label?:string')],
  ['admin inventory supports separate variant-level stock adjustments',
    inventory.includes('admin_adjust_product_variant_stock') && inventory.includes('product_variants')],
  ['variant stock adjustment RPC is atomically locked, admin-only and validates signed quantities', variantInventoryMigration.includes('create or replace function public.admin_adjust_product_variant_stock') && variantInventoryMigration.includes('not coalesce(private.is_admin(), false)') && variantInventoryMigration.includes('for update of pv') && variantInventoryMigration.includes('p_quantity_change not between -1000000 and 1000000') && variantInventoryMigration.includes('v_next < 0')],
  ['hoodie inventory ledger preserves damage as a distinct negative movement reason', variantInventoryMigration.includes("'restock','damage','correction'") && variantInventoryMigration.includes("p_reason = 'damage' and p_quantity_change > -1") && inventory.includes("p_reason: variantKind")],
  ['variant stock adjustment writes before/after movement history and restricts execution to authenticated admins', variantInventoryMigration.includes('insert into public.inventory_movements') && variantInventoryMigration.includes('previous_quantity, new_quantity') && variantInventoryMigration.includes('revoke all on function public.admin_adjust_product_variant_stock') && variantInventoryMigration.includes('to authenticated')],
  ['first 500 hoodie deliveries are free and later orders use admin-configured PKR fee',
    migration.includes('free_delivery_order_limit') && migration.includes('delivery_fee_pkr') && migration.includes('mezoria:hoodie-delivery-promotion') && migration.includes('v_qualifying_orders >= v_free_delivery_limit') && migration.includes("jsonb_typeof(o.metadata->'customer_details') = 'object'") && deliveryMigration.includes("and o.metadata ? 'shipping_promotion_order_limit'") && createDeclarations.includes('v_order_total numeric') && createDeclarations.includes('v_shipping_amount numeric')],
  ['delivery fee is added to order total and payment amount atomically',
    migration.includes('v_order_total := round(p_total + v_shipping_amount, 2)') && migration.includes("'pending', v_order_total, p_currency") && migration.includes('p_currency, p_total, 0, v_order_total')],
  ['delivery policy is configurable in admin settings without a hardcoded courier price',
    adminSettings.includes('Hoodie delivery policy') && adminSettings.includes('delivery_fee_pkr') && adminSettings.includes('setDeliveryFee')],
  ['checkout shows estimated delivery before order and server-confirmed total afterwards',
    app.includes('Delivery fees are calculated at checkout; eligible early hoodie orders may qualify for the launch delivery offer.') && app.includes('setConfirmedTotal(serverTotal)') && app.includes('setShippingAmount(serverShipping)')],
  ['customer order details show the saved delivery amount',
    customerOrders.includes('metadata,created_at') && customerOrders.includes('Standard delivery') && customerOrders.includes('active.metadata.shipping_amount')],
  ['checkout fails closed when currency or payment settings cannot be verified',
    checkout.includes('currencySettingsResult.error||paymentSettingsResult.error') && checkout.includes('Number(currencySettingsResult.data?.value?.usd_to_pkr_rate)') && !checkout.includes('usd_to_pkr_rate||276.8')],
  ['create-order returns shipping amount on new orders and checkout retries',
    checkout.includes('let confirmedShippingAmount=Number(createdOrder.shipping_amount||0)') && checkout.includes('shipping_amount:Number(existingOrder.metadata?.shipping_amount||0)') && checkout.includes('confirmedShippingAmount=Number(replayedOrder.metadata?.shipping_amount||0)') && checkout.includes('shippingConfiguration?503:500') && deliveryMigration.includes('v_order_total := round(p_total + v_shipping_amount, 2)')],
];

for (const [name, condition] of checks) {
  assert.ok(condition, 'Shop variant checkout audit failed: ' + name);
  console.log('PASS ' + name);
}
console.log('Shop variant checkout audit passed (' + checks.length + ' assertions).');
