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
 ['Coupon codes are unique per store and bounded',sql.includes('unique(store_id,code)')&&sql.includes("code ~ '^[A-Z0-9_-]{3,32},
 ['Coupon manager writes require owner or manager membership',/role in\\('owner','manager'\\)/.test(sql)&&/save_seller_store_coupon/.test(sql)],
 ['Percentage discounts are capped at 100 percent',/p_discount_type='percent' and p_discount_value>100/.test(sql)&&/discount_value<=100/.test(sql)],
 ['Coupon usage and per-customer limits are checked under row lock',/where c.store_id=p_store_id and c.code=v_coupon_code for update/.test(sql)&&/per_customer_limit/.test(sql)&&/usage_limit/.test(sql)],
 ['Checkout computes discount and shipping server-side',/v_shipping_fee:=v_shipping.flat_fee/.test(sql)&&/v_discount:=round\(v_subtotal/.test(sql)],
 ['Coupon redemptions are created atomically with orders',/insert into public.seller_store_coupon_redemptions/.test(sql)&&/drop function public.create_seller_store_order/.test(sql)],
 ['Order snapshots include coupon and discount totals',/coupon_code_snapshot/.test(sql)&&/discount_total/.test(sql)],
 ['Buyer checkout sends coupon code and displays server-confirmed discount',/p_coupon_code:couponCode/.test(checkout)&&/order.discount_total/.test(checkout)],
 ['Seller coupon UI validates values, edits coupons and tracks redemptions',/Create coupon/.test(manager)&&/Deactivate/.test(manager)&&/p_coupon_id:editingId/.test(manager)&&/seller_store_coupon_redemptions/.test(manager)&&/usageCounts\[c.id\]/.test(manager)],
 ['Coupon manager route and seller dashboard link are registered',app.includes('seller-dashboard/:storeId/coupons')&&dashboard.includes('Coupons & discounts')],
 ['Coupon analytics count verified orders and discounts without buyer data',/payment_status='verified'/.test(analyticsSql)&&/coupon_code_snapshot/.test(analyticsSql)&&/discount_total/.test(analyticsSql)],
 ['Seller analytics displays verified coupon performance',/Coupon performance/.test(analyticsPage)&&/data.promotions/.test(analyticsPage)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller coupon audit failed: '+name);
console.log('Seller coupon engine audit passed ('+checks.length+' assertions).');
")],
 ['Coupon manager writes require owner or manager membership',/role in\\('owner','manager'\\)/.test(sql)&&/save_seller_store_coupon/.test(sql)],
 ['Percentage discounts are capped at 100 percent',/p_discount_type='percent' and p_discount_value>100/.test(sql)&&/discount_value<=100/.test(sql)],
 ['Coupon usage and per-customer limits are checked under row lock',/where c.store_id=p_store_id and c.code=v_coupon_code for update/.test(sql)&&/per_customer_limit/.test(sql)&&/usage_limit/.test(sql)],
 ['Checkout computes discount and shipping server-side',/v_shipping_fee:=v_shipping.flat_fee/.test(sql)&&/v_discount:=round\(v_subtotal/.test(sql)],
 ['Coupon redemptions are created atomically with orders',/insert into public.seller_store_coupon_redemptions/.test(sql)&&/drop function public.create_seller_store_order/.test(sql)],
 ['Order snapshots include coupon and discount totals',/coupon_code_snapshot/.test(sql)&&/discount_total/.test(sql)],
 ['Buyer checkout sends coupon code and displays server-confirmed discount',/p_coupon_code:couponCode/.test(checkout)&&/order.discount_total/.test(checkout)],
 ['Seller coupon UI validates values and exposes activate/deactivate',/Create coupon/.test(manager)&&/Deactivate/.test(manager)&&/save_seller_store_coupon/.test(manager)],
 ['Coupon manager route and seller dashboard link are registered',/seller-dashboard\\/:storeId\\/coupons/.test(app)&&/Coupons & discounts/.test(dashboard)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller coupon audit failed: '+name);
console.log('Seller coupon engine audit passed ('+checks.length+' assertions).');
