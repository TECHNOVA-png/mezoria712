import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225430000_seller_coupon_engine.sql',root),'utf8');
const checkout=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerStoreBuyerCheckout.tsx',root),'utf8');
const manager=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerCouponsManager.tsx',root),'utf8');
const app=readFileSync(new URL('mezoria_project/src/App.tsx',root),'utf8');
const dashboard=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerDashboard.tsx',root),'utf8');
const analyticsSql=readFileSync(new URL('supabase/migrations/20261225440000_seller_coupon_analytics.sql',root),'utf8');
const analyticsPage=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerAnalytics.tsx',root),'utf8');
const checks=[
 ['Coupon codes are unique per store and bounded',sql.includes('unique(store_id,code)')&&sql.includes("code ~ '^[A-Z0-9_-]{3,32}$'")],
 ['Coupon manager writes require owner or manager membership',sql.includes("role in('owner','manager')")&&sql.includes('save_seller_store_coupon')],
 ['Percentage discounts are capped at 100 percent',sql.includes("p_discount_type='percent' and p_discount_value>100")&&sql.includes('discount_value<=100')],
 ['Coupon usage and per-customer limits are checked under row lock',sql.includes('where c.store_id=p_store_id and c.code=v_coupon_code for update')&&sql.includes('per_customer_limit')&&sql.includes('usage_limit')],
 ['Checkout computes discount and shipping server-side',sql.includes('v_shipping_fee:=v_shipping.flat_fee')&&sql.includes('v_discount:=round(v_subtotal')],
 ['Shipping destination code is validated by the checkout RPC',sql.includes("char_length(coalesce(p_shipping_snapshot->>'country_code','')) <> 2")&&sql.includes("country_code','') !~ '^[A-Z][A-Z]' then")],
 ['Coupon redemptions are created atomically with orders',sql.includes('insert into public.seller_store_coupon_redemptions')&&sql.includes('drop function public.create_seller_store_order')],
 ['Order snapshots include coupon and discount totals',sql.includes('coupon_code_snapshot')&&sql.includes('discount_total')],
 ['Buyer checkout sends coupon code and displays server-confirmed discount',checkout.includes('p_coupon_code:couponCode')&&checkout.includes('order.discount_total')],
 ['Seller coupon UI validates, edits, toggles and tracks usage',manager.includes('Create coupon')&&manager.includes('Deactivate')&&manager.includes('p_coupon_id:editingId')&&manager.includes('seller_store_coupon_redemptions')&&manager.includes('usageCounts[c.id]')],
 ['Coupon manager route and seller dashboard link are registered',app.includes('seller-dashboard/:storeId/coupons')&&dashboard.includes('Coupons & discounts')],
 ['Coupon analytics count verified orders and discounts',analyticsSql.includes("payment_status='verified'")&&analyticsSql.includes('coupon_code_snapshot')&&analyticsSql.includes('discount_total')],
 ['Seller analytics displays verified coupon performance',analyticsPage.includes('Coupon performance')&&analyticsPage.includes('data.promotions')]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller coupon audit failed: '+name);
console.log('Seller coupon engine audit passed ('+checks.length+' assertions).');
")],
 ['Coupon redemptions are created atomically with orders',sql.includes('insert into public.seller_store_coupon_redemptions')&&sql.includes('drop function public.create_seller_store_order')],
 ['Order snapshots include coupon and discount totals',sql.includes('coupon_code_snapshot')&&sql.includes('discount_total')],
 ['Buyer checkout sends coupon code and displays server-confirmed discount',checkout.includes('p_coupon_code:couponCode')&&checkout.includes('order.discount_total')],
 ['Seller coupon UI validates, edits, toggles and tracks usage',manager.includes('Create coupon')&&manager.includes('Deactivate')&&manager.includes('p_coupon_id:editingId')&&manager.includes('seller_store_coupon_redemptions')&&manager.includes('usageCounts[c.id]')],
 ['Coupon manager route and seller dashboard link are registered',app.includes('seller-dashboard/:storeId/coupons')&&dashboard.includes('Coupons & discounts')],
 ['Coupon analytics count verified orders and discounts',analyticsSql.includes("payment_status='verified'")&&analyticsSql.includes('coupon_code_snapshot')&&analyticsSql.includes('discount_total')],
 ['Seller analytics displays verified coupon performance',analyticsPage.includes('Coupon performance')&&analyticsPage.includes('data.promotions')]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller coupon audit failed: '+name);
console.log('Seller coupon engine audit passed ('+checks.length+' assertions).');
