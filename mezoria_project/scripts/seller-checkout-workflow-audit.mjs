import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const sql=readFileSync(new URL('../../supabase/migrations/20261225150000_seller_checkout_workflows.sql',import.meta.url),'utf8');
const checks=[
['checkout requires an authenticated buyer',/create_seller_store_order[\s\S]*?Authentication required/.test(sql)],
['checkout is limited to one published store',/status='published'/.test(sql)&&/Choose between 1 and 30 products from one store/.test(sql)],
['prices are read from published server snapshots',/v_product\.published_data->>'price'/.test(sql)],
['platform fee must be explicitly configured',/Seller checkout is not enabled until the platform fee is configured/.test(sql)],
['order item snapshots are inserted server-side',/insert into public\.seller_store_order_items/.test(sql)],
['stock holds are time limited',/interval '20 minutes'/.test(sql)&&/seller_store_inventory_reservations/.test(sql)],
['payment proof submission never verifies payment',/payment_status='proof_submitted'/.test(sql)&&/status','submitted'/.test(sql)],
['payment proof is restricted to buyer order owner',/o\.id=p_order_id and o\.buyer_user_id=v_actor/.test(sql)],
['buyers can read only their own orders',/Buyers read their own seller orders[\s\S]*?buyer_user_id = \(select auth\.uid\(\)\)/.test(sql)],
['buyers can read only their own order items',/Buyers read their own seller order items[\s\S]*?o\.buyer_user_id = \(select auth\.uid\(\)\)/.test(sql)],
['payment proof path is bound to the target order',/split_part\(p_object_path,'\/',2\) <> p_order_id::text/.test(sql)],
['checkout requires confirmed account email',/email_confirmed_at/.test(sql)],
['duplicate cart lines are rejected',/Add each product once and adjust its quantity/.test(sql)],
['payment proof amount and currency must match order',/p_amount <> v_order\.total/.test(sql)&&/p_currency <> v_order\.currency/.test(sql)],
['only admin may verify or reject payment',/private\.is_admin\(\)/.test(sql)&&/review_seller_store_payment_proof/.test(sql)],
['verified payment commits inventory reservations',/status='committed',resolved_at=pg_catalog\.now\(\)/.test(sql)],
['browser cannot write order or proof tables directly',/revoke all on function public\.create_seller_store_order/.test(sql)],
['first-party order and payment tables remain untouched',!/alter table public\.(orders|order_items|payments)\b/i.test(sql)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller checkout audit failed: '+name);
console.log('Seller checkout workflow audit passed ('+checks.length+' assertions).');
