import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225350000_seller_store_analytics.sql',root),'utf8');
const ui=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerAnalytics.tsx',root),'utf8');
const app=readFileSync(new URL('mezoria_project/src/App.tsx',root),'utf8');
const dashboard=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerDashboard.tsx',root),'utf8');
const checks=[
 ['analytics RPC is tenant scoped and requires active authorized membership',/m\.store_id=p_store_id/.test(sql)&&/m\.is_active=true/.test(sql)&&/m\.role in\('owner','manager','analyst'\)/.test(sql)],
 ['analytics period is validated and capped at 93 days',/p_to-p_from>interval '93 days'/.test(sql)&&/p_to<=p_from/.test(sql)],
 ['sales count only verified payments',/o\.payment_status='verified'/.test(sql)],
 ['refund totals are separated from verified sales',/refunded_orders/.test(sql)&&/refunded_total/.test(sql)&&/payment_status='refunded'/.test(sql)],
 ['daily sales are grouped by day and currency',/created_at::date day/.test(sql)&&/group by o\.created_at::date,o\.currency/.test(sql)],
 ['top products use immutable order item snapshots',/seller_store_order_items/.test(sql)&&/product_snapshot->>'title'/.test(sql)],
 ['analytics response does not expose buyer PII or payment references',!/buyer_email|buyer_user_id|transaction_reference|object_path/.test(sql)],
 ['analytics RPC is not available to anonymous callers',/from public,anon/.test(sql)&&/to authenticated/.test(sql)],
 ['seller analytics UI calls the secured analytics RPC',/get_seller_store_analytics/.test(ui)],
 ['seller analytics UI keeps currency totals separate',/item\.currency/.test(ui)&&/row\.currency/.test(ui)],
 ['seller analytics UI limits date range to 93 days',/93\*86400000/.test(ui)],
 ['date inputs use local calendar dates rather than UTC date slicing',/date.getFullYear\\(\\)/.test(ui)&&!/date\\.toISOString\\(\\)\\.slice\\(0,10\\)/.test(ui)],\n ['analytics route is registered',/seller-dashboard\/:storeId\/analytics/.test(app)],
 ['published seller dashboard links analytics for finance roles',/Store analytics/.test(dashboard)&&/owner','manager','analyst/.test(dashboard)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller analytics audit failed: '+name);
console.log('Seller analytics audit passed ('+checks.length+' assertions).');
