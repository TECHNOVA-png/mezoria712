import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const sql=readFileSync(new URL('../../supabase/migrations/20261225150000_seller_checkout_workflows.sql',import.meta.url),'utf8');
const checks=[
['checkout requires an authenticated buyer',sql.includes('create_seller_store_order')&&sql.includes('Sign in is required to place a seller-store order')],
['checkout is limited to one published store',sql.includes('Choose between 1 and 30 products from one store')&&sql.includes("s.status='published'")],
['prices are read from published server snapshots',sql.includes("v_product.published_data->>'price'")],
['platform fee must be explicitly configured',sql.includes('Seller checkout is not enabled until the platform fee is configured')],
['order item snapshots are inserted server-side',sql.includes('insert into public.seller_store_order_items')],
['stock holds are time limited',sql.includes("interval '20 minutes'")&&sql.includes('seller_store_inventory_reservations')],
['payment proof submission never verifies payment',sql.includes("payment_status='proof_submitted'")&&sql.includes("'status','submitted'")],
['payment proof is restricted to buyer order owner',sql.includes('o.id=p_order_id and o.buyer_user_id=v_actor')],
['buyers can read only their own orders',sql.includes('Buyers read their own seller orders')&&sql.includes('buyer_user_id = (select auth.uid())')],
['buyers can read only their own order items',sql.includes('Buyers read their own seller order items')&&sql.includes('o.buyer_user_id = (select auth.uid())')],
['payment proof path is bound to the target order',sql.includes("split_part(p_object_path,'/',1) <> p_order_id::text")],
['checkout requires confirmed account email',sql.includes('email_confirmed_at')],
['duplicate cart lines are rejected',sql.includes('Add each product once and adjust its quantity')],
['payment proof amount and currency must match order',sql.includes('p_amount <> v_order.total')&&sql.includes('p_currency <> v_order.currency')],
['authenticated proof reads exclude private storage object paths',sql.includes('grant select (id,store_id,order_id,submitted_by,transaction_reference,sender_name,amount,currency,status,review_note,reviewed_by,reviewed_at,created_at)')],
['payment proof bucket is private and size-limited',sql.includes("'seller-payment-proofs','seller-payment-proofs',false,10485760")],
['payment proof upload is limited to the buyer order and active reservation',sql.includes('Buyers upload seller payment proofs')&&sql.includes('o.buyer_user_id=(select auth.uid())')&&sql.includes('o.reservation_expires_at>pg_catalog.now()')],
['cash-on-delivery cannot upload advance proof',sql.includes("o.payment_method<>'cash_on_delivery'")],
['payment proof file reads require a matching submitted proof or authorized store role',sql.includes('Buyers and authorized seller staff read seller payment proofs')&&sql.includes('private.can_read_seller_payment_proof(name)')&&sql.includes('create or replace function private.can_read_seller_payment_proof')],
['only admin may verify or reject payment',sql.includes('private.is_admin()')&&sql.includes('review_seller_store_payment_proof')],
['verified payment commits inventory reservations',sql.includes("status='committed',resolved_at=pg_catalog.now()")],
['admin fee configuration is role-checked and audited',sql.includes('admin_set_seller_store_commerce_settings')&&sql.includes('commerce_settings_changed')],
['expired stock holds can only be released by the trusted service role',sql.includes('expire_seller_store_inventory_reservations')&&sql.includes('to service_role')],
['browser cannot directly execute privileged order workflows',sql.includes('revoke all on function public.create_seller_store_order')&&sql.includes('revoke all on function public.review_seller_store_payment_proof')],
['first-party order and payment tables remain untouched',!['alter table public.orders','alter table public.order_items','alter table public.payments'].some(statement=>sql.includes(statement))]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Seller checkout audit failed: '+name);
console.log('Seller checkout workflow audit passed ('+checks.length+' assertions).');
