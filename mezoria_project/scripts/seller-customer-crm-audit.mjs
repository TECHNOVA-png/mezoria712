import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225410000_seller_customer_crm.sql',root),'utf8');
const page=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerCustomerCRM.tsx',root),'utf8');
const app=readFileSync(new URL('mezoria_project/src/App.tsx',root),'utf8');
const dashboard=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerDashboard.tsx',root),'utf8');
const profiles=readFileSync(new URL('supabase/migrations/20261225420000_seller_customer_profiles.sql',root),'utf8');
const checks=[
 ['CRM RPC requires authenticated store membership',/auth\.uid\(\) is null/.test(sql)&&/m\.store_id=p_store_id/.test(sql)&&/m\.is_active=true/.test(sql)],
 ['CRM roles are limited to authorized store staff',/role in\('owner','manager','support_readonly','analyst'\)/.test(sql)],
 ['CRM scopes all customer records to the requested store',/o\.store_id=p_store_id/.test(sql)],
 ['CRM groups customer orders by email and currency',/group by email_key,currency/.test(sql)],
 ['CRM separates verified spend from refunds',/payment_status='verified'/.test(sql)&&/refunded_total/.test(sql)],
 ['CRM repeat and VIP segments use verified purchases',/paid_orders>=5/.test(sql)&&/paid_orders>=2/.test(sql)],
 ['Completed and cancelled orders are not counted as open',/status not in\('completed','cancelled','refunded'\)/.test(sql)],
 ['CRM does not return full street addresses',/shipping_snapshot->>'city'/.test(sql)&&!/shipping_snapshot->>'address' as/.test(sql)],
 ['CRM supports bounded search and customer segments',/p_segment not in\('all','new','repeat','vip'\)/.test(sql)&&/p_limit not between 1 and 250/.test(sql)],
 ['CRM UI includes search, segments and CSV export',/Search customers/.test(page)&&/Customer segment/.test(page)&&/Export CSV/.test(page)],
 ['CRM page is routed and linked from seller dashboard',/seller-dashboard\/:storeId\/customers/.test(app)&&/Customer CRM/.test(dashboard)]
 ['Customer profiles are store-scoped and RLS protected',/unique\(store_id,customer_email_key,currency\)/.test(profiles)&&/enable row level security/.test(profiles)],
 ['Only owners and managers can save customer notes and tags',/role in\('owner','manager'\)/.test(profiles)&&/save_seller_store_customer_profile/.test(profiles)],
 ['Customer notes and tags have server-side length and count limits',/char_length\(p_notes\)>2000/.test(profiles)&&/cardinality\(p_tags\)>10/.test(profiles)],
 ['CRM UI provides private notes and tags with read-only staff controls',/Private customer notes/.test(page)&&/disabled={!canManage}/.test(page)&&/Save customer profile/.test(page)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller customer CRM audit failed: '+name);
console.log('Seller customer CRM audit passed ('+checks.length+' assertions).');
