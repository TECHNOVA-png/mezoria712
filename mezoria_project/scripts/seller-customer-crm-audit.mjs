import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
const sql=readFileSync(new URL('supabase/migrations/20261225410000_seller_customer_crm.sql',root),'utf8');
const page=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerCustomerCRM.tsx',root),'utf8');
const app=readFileSync(new URL('mezoria_project/src/App.tsx',root),'utf8');
const dashboard=readFileSync(new URL('mezoria_project/src/pages/Studio/SellerDashboard.tsx',root),'utf8');
const profiles=readFileSync(new URL('supabase/migrations/20261225420000_seller_customer_profiles.sql',root),'utf8');
const checks=[
 ['CRM RPC requires authenticated store membership',sql.includes('auth.uid() is null')&&sql.includes('m.store_id=p_store_id')&&sql.includes('m.is_active=true')],
 ['CRM roles are limited to authorized store staff',sql.includes("role in('owner','manager','support_readonly','analyst')")],
 ['CRM scopes all customer records to the requested store',sql.includes('o.store_id=p_store_id')],
 ['CRM groups customer orders by email and currency',sql.includes('group by email_key,currency')],
 ['CRM separates verified spend from refunds',sql.includes("payment_status='verified'")&&sql.includes('refunded_total')],
 ['CRM repeat and VIP segments use verified purchases',sql.includes('paid_orders>=5')&&sql.includes('paid_orders>=2')],
 ['Completed and cancelled orders are not counted as open',sql.includes("status not in('completed','cancelled','refunded')")],
 ['CRM does not return full street addresses',sql.includes("shipping_snapshot->>'city'")&&!sql.includes("shipping_snapshot->>'address' as")],
 ['CRM supports bounded search and customer segments',sql.includes("p_segment not in('all','new','repeat','vip')")&&sql.includes('p_limit not between 1 and 250')],
 ['CRM UI includes search, segments and CSV export',page.includes('Search customers')&&page.includes('Customer segment')&&page.includes('Export CSV')],
 ['CRM page is routed and linked from seller dashboard',app.includes('seller-dashboard/:storeId/customers')&&dashboard.includes('Customer CRM')],
 ['Customer profiles are store-scoped and RLS protected',profiles.includes('unique(store_id,customer_email_key,currency)')&&profiles.includes('enable row level security')],
 ['Only owners and managers can save customer notes and tags',profiles.includes("role in('owner','manager')")&&profiles.includes('save_seller_store_customer_profile')],
 ['Customer notes and tags have server-side length and count limits',profiles.includes('char_length(p_notes)>2000')&&profiles.includes('coalesce(cardinality(p_tags),0)>10')&&profiles.includes('cardinality(v_tags)>10')],
 ['CRM UI provides private notes and tags with read-only staff controls',page.includes('Private customer notes')&&page.includes('disabled={!canManage}')&&page.includes('Save customer profile')]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller customer CRM audit failed: '+name);
console.log('Seller customer CRM audit passed ('+checks.length+' assertions).');
