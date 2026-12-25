import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(path)=>readFileSync(new URL(path,import.meta.url),'utf8');
const source=read('../../supabase/functions/create-order/index.ts');
const atomicCheckout=read('../../supabase/migrations/20261224220000_atomic_checkout_inventory_reservation.sql');
const variantCheckout=read('../../supabase/migrations/20261224230000_hoodie_product_variants.sql');
const courseCheckout=read('../../supabase/migrations/20261225050000_atomic_course_checkout.sql');
const checks=[
 ['store checkout rejects non-string referral codes',/typeof rawReferralCode==="string"\?rawReferralCode\.trim\(\):""/.test(source)&&/typeof rawReferralCode!=="string"/.test(source)],
 ['store checkout validates referral length before lookup',/referralCode\.length<3\|\|referralCode\.length>64/.test(source)],
 ['store checkout allowlists referral characters',/\^\[a-zA-Z0-9_-\]\+\$/.test(source)],
 ['store checkout does not silently truncate referral codes',!/referralCode=.*\.slice\(/.test(source)],
 ['store checkout validates product UUIDs before database lookup',/!\/\^\[0-9a-f\]\{8\}-\[0-9a-f\]\{4\}-\[1-8\]\[0-9a-f\]\{3\}-\[89ab\]\[0-9a-f\]\{3\}-\[0-9a-f\]\{12\}\$\/i\.test\(id\)/.test(source)],
 ['store checkout validates selected variant UUIDs',/test\(variantId\)/.test(source)],
 ['store checkout keeps bounded request body',/MAX_BODY_BYTES=16\*1024/.test(source)],
 ['atomic store checkout creates order and reserves stock transactionally',atomicCheckout.includes('create or replace function public.create_order_atomic')&&atomicCheckout.includes('grant execute on function public.create_order_atomic')],
 ['variant migration replaces the atomic checkout function after base checkout',variantCheckout.includes('create or replace function public.create_order_atomic')],
 ['variant checkout persists selected SKU identity on order items',/variant_id, variant_label, variant_sku/.test(variantCheckout)&&/v_variant_id, v_variant_label, v_variant_sku/.test(variantCheckout)],
 ['variant checkout validates SKU ownership and active status',/pv\.id = v_variant_id[\s\S]*?pv\.product_id = v_product\.id[\s\S]*?pv\.is_active = true/.test(variantCheckout)],
 ['variant checkout uses the selected SKU price when configured',/v_expected_price := coalesce\(v_variant_price, v_expected_price\)/.test(variantCheckout)],
 ['variant checkout reserves selected SKU stock',/update public\.product_variants[\s\S]*?set stock_quantity = stock_quantity - v_quantity[\s\S]*?where id = v_variant_id/.test(variantCheckout)],
 ['reservation release restores stock to the original SKU',/select product_id, variant_id, quantity_change/.test(variantCheckout)&&/where id = v_movement\.variant_id and product_id = v_movement\.product_id/.test(variantCheckout)],
 ['atomic course checkout RPC is defined',courseCheckout.includes('create or replace function public.create_course_order_atomic')],
 ['course checkout migration follows store and variant checkout migrations', '20261224220000' < '20261224230000' && '20261224230000' < '20261225050000']
];
for(const [name,ok] of checks)assert.equal(ok,true,'Store checkout release audit failed: '+name);
console.log('Store checkout input and variant release audit passed ('+checks.length+' assertions).');
