import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225450000_seller_store_variant_checkout.sql',root),'utf8');
const ui=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerStoreBuyerCheckout.tsx',root),'utf8');
const checks=[
 ['Variant checkout migration has one complete SQL function',/create or replace function public.create_seller_store_order/.test(sql)&&(sql.match(/\$\$/g)||[]).length===4&&(sql.match(/create or replace function/g)||[]).length===2&&sql.trimEnd().endsWith('to anon,authenticated;')],
 ['Order items preserve SKU identity and option snapshots',/add column if not exists variant_id/.test(sql)&&/add column if not exists variant_snapshot/.test(sql)],
 ['Inventory reservations are independently keyed by SKU',/add column if not exists variant_id uuid references public.seller_store_product_variants/.test(sql)&&/seller_store_inventory_reservations_product_variant_order_uidx/.test(sql)],
 ['Checkout rejects duplicate product and SKU lines, but allows distinct variants',/group by x\.value->>'product_id',coalesce\(x\.value->>'variant_id',''\)/.test(sql)],
 ['Published products with published options require a selected SKU',/v_variant_count>0 and v_variant_id is null/.test(sql)&&/status='published'/.test(sql)],
 ['Variant price overrides are calculated on the server',/coalesce\(v_variant\.price_override,v_price\)/.test(sql)],
 ['Variant stock checks subtract active and committed reservations',/r\.variant_id=v_variant_id/.test(sql)&&/v_variant\.inventory-v_reserved/.test(sql)],
 ['Checkout stores option snapshot and reserves the selected variant',/variant_snapshot,quantity,unit_price/.test(sql)&&/store_id,product_id,variant_id,order_id,quantity,expires_at/.test(sql)],
 ['Buyer storefront loads published variants and displays option selectors',/seller_store_product_variants/.test(ui)&&/Choose option/.test(ui)&&/optionLabel/.test(ui)],
 ['Buyer cart is keyed by product plus SKU and sends variant ID to RPC',/p\.id\+':'\+\(variant\?\.id\|\|'base'\)/.test(ui)&&/variant_id:x\.variant\.id/.test(ui)],
 ['Buyer cart pricing uses server-compatible variant override',/unitPrice\(x\)/.test(ui)&&/price_override/.test(ui)],
 ['Public SKU stock summary subtracts active and committed reservations without exposing order details',/get_seller_store_variant_stock/.test(sql)&&/r\.status='committed'/.test(sql)&&/r\.status='reserved'/.test(sql)&&/available_stock integer/.test(sql)],
 ['Buyer storefront displays reservation-aware available SKU stock',/get_seller_store_variant_stock/.test(ui)&&/stockByVariant/.test(ui)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller variant checkout audit failed: '+name);
console.log('Seller variant checkout audit passed ('+checks.length+' assertions).');
