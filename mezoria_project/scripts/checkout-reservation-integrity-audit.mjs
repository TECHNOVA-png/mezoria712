import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const root=new URL('../../',import.meta.url);
const checkout=readFileSync(new URL('supabase/migrations/20261225150000_seller_checkout_workflows.sql',root),'utf8');
const variants=readFileSync(new URL('supabase/migrations/20261225450000_seller_store_variant_checkout.sql',root),'utf8');
const cancellation=readFileSync(new URL('supabase/migrations/20261225460000_seller_return_requests.sql',root),'utf8');
const atomic=readFileSync(new URL('supabase/migrations/20261224220000_atomic_checkout_inventory_reservation.sql',root),'utf8');

const createStart=variants.indexOf('create or replace function public.create_seller_store_order');
const createEnd=variants.indexOf('$$;',createStart);
const create=variants.slice(createStart,createEnd);
const reviewStart=checkout.indexOf('create or replace function public.review_seller_store_payment_proof');
const reviewEnd=checkout.indexOf('$$;',reviewStart);
const review=checkout.slice(reviewStart,reviewEnd);

const checks=[
 ['seller checkout serializes reservations on the published store row',/from public\\.seller_stores s where s\\.id=p_store_id and s\\.status='published' for update/.test(create)],
 ['seller checkout locks each published product before reading inventory',/from public\\.seller_store_products p[\\s\\S]*?for update/.test(create)],
 ['variant checkout locks the selected SKU before calculating availability',/from public\\.seller_store_product_variants v[\\s\\S]*?for update/.test(create)],
 ['available stock subtracts both committed and unexpired reservations',/r\\.status='committed'[\\s\\S]*?r\\.status='reserved' and r\\.expires_at>pg_catalog\\.now\\(\\)/.test(create)],
 ['reservation rows are created in the same transaction as the order',/insert into public\\.seller_store_inventory_reservations/.test(create)],
 ['reservation expiry is bounded and persisted on the order',/v_expires timestamptz := pg_catalog\\.now\\(\\) \\+ interval '20 minutes'/.test(create)&&/reservation_expires_at/.test(create)],
 ['payment verification rejects expired reservations',/v_order\\.reservation_expires_at<=pg_catalog\\.now\\(\\)/.test(review)],
 ['only verified payment commits reserved stock',/payment_status='verified',status='paid'/.test(review)&&/set status='committed',resolved_at=pg_catalog\\.now\\(\\)[\\s\\S]*?status='reserved'/.test(review)],
 ['proof rejection releases only still-reserved stock',/set status='released',resolved_at=pg_catalog\\.now\\(\\)[\\s\\S]*?status='reserved'/.test(review)],
 ['buyer cancellation locks the order and releases only active reservations',/where o\\.id=p_order_id and o\\.buyer_user_id=v_actor for update/.test(cancellation)&&/where order_id=v_order\\.id and status='reserved'/.test(cancellation)],
 ['legacy checkout retry is idempotent and serializes request keys',/pg_advisory_xact_lock\\(hashtextextended\\(p_checkout_request_id::text, 0\\)\\)/.test(atomic)&&/checkout_request_id = p_checkout_request_id/.test(atomic)],
 ['legacy stock release is guarded against duplicate execution',/inventory_reservation_released_at is not null then return false/.test(atomic)]
];
for(const [name,ok] of checks)assert.equal(ok,true,'Checkout reservation integrity audit failed: '+name);
console.log('Checkout reservation integrity audit passed ('+checks.length+' assertions).');
