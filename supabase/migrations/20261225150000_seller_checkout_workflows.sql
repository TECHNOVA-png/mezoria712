-- Authenticated, single-store seller checkout and manual payment proof review.
-- STAGED ONLY. This does not activate production checkout or upload storage.
alter table public.seller_store_orders
  add column if not exists platform_fee_bps_snapshot integer
    check (platform_fee_bps_snapshot between 0 and 3000),
  add column if not exists platform_fee_amount numeric(12,2)
    check (platform_fee_amount is null or platform_fee_amount >= 0),
  add column if not exists reservation_expires_at timestamptz;

create table if not exists public.seller_store_payment_proofs (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete restrict,
  order_id uuid not null references public.seller_store_orders(id) on delete restrict,
  submitted_by uuid not null references auth.users(id) on delete restrict,
  object_path text not null check (
    char_length(object_path) between 40 and 240
    and object_path ~ '^[0-9a-fA-F-]{36}/[A-Za-z0-9._-]{1,180}
  ),
  transaction_reference text not null check (char_length(btrim(transaction_reference)) between 4 and 120),
  sender_name text check (sender_name is null or char_length(sender_name) <= 120),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null check (currency in ('PKR','USD')),
  status text not null default 'submitted'
    check (status in ('submitted','under_review','verified','rejected')),
  review_note text check (review_note is null or char_length(review_note) <= 500),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists seller_store_payment_proofs_order_idx
  on public.seller_store_payment_proofs(order_id,created_at desc);
create unique index if not exists seller_store_payment_proofs_one_active_idx
  on public.seller_store_payment_proofs(order_id)
  where status in ('submitted','under_review','verified');

alter table public.seller_store_payment_proofs enable row level security;
revoke all on public.seller_store_payment_proofs from public,anon,authenticated;
grant select (id,store_id,order_id,submitted_by,transaction_reference,sender_name,amount,currency,status,review_note,reviewed_by,reviewed_at,created_at) on public.seller_store_payment_proofs to authenticated;
grant all on public.seller_store_payment_proofs to service_role;
drop policy if exists "Buyers and seller managers read payment proofs" on public.seller_store_payment_proofs;
create policy "Buyers and seller managers read payment proofs"
on public.seller_store_payment_proofs for select to authenticated
using (
  submitted_by = (select auth.uid())
  or (select private.is_admin())
  or exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = seller_store_payment_proofs.store_id
      and m.user_id = (select auth.uid()) and m.is_active = true
      and m.role in ('owner','manager','support_readonly','analyst')
  )
);

drop policy if exists "Buyers read their own seller orders" on public.seller_store_orders;
create policy "Buyers read their own seller orders" on public.seller_store_orders
for select to authenticated using (buyer_user_id = (select auth.uid()));

drop policy if exists "Buyers read their own seller order items" on public.seller_store_order_items;
create policy "Buyers read their own seller order items" on public.seller_store_order_items
for select to authenticated using (
  exists (
    select 1 from public.seller_store_orders o
    where o.id = seller_store_order_items.order_id
      and o.buyer_user_id = (select auth.uid())
  )
);

-- Private upload bucket. Object name is {order_uuid}/{random_filename}; bucket name is not part of the object path.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('seller-payment-proofs','seller-payment-proofs',false,10485760,array['image/png','image/jpeg','image/webp','application/pdf']::text[])
on conflict(id) do update set name=excluded.name,public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Buyers upload seller payment proofs" on storage.objects;
create policy "Buyers upload seller payment proofs" on storage.objects for insert to authenticated
with check (
  bucket_id='seller-payment-proofs'
  and name ~ '^[0-9a-fA-F-]{36}/[A-Za-z0-9._-]{1,180}$'
  and exists (select 1 from public.seller_store_orders o
    where o.id=pg_catalog.split_part(name,'/',1)::uuid and o.buyer_user_id=(select auth.uid())
      and o.status='awaiting_payment' and o.payment_status in ('unpaid','rejected')
      and o.reservation_expires_at>pg_catalog.now())
);

drop policy if exists "Buyers and authorized seller staff read seller payment proofs" on storage.objects;
create policy "Buyers and authorized seller staff read seller payment proofs" on storage.objects for select to authenticated
using (bucket_id='seller-payment-proofs' and exists (
  select 1 from public.seller_store_payment_proofs proof where proof.object_path=name and (
    proof.submitted_by=(select auth.uid()) or (select private.is_admin()) or exists (
      select 1 from public.seller_store_memberships m where m.store_id=proof.store_id
        and m.user_id=(select auth.uid()) and m.is_active=true
        and m.role in ('owner','manager','support_readonly','analyst')
    )
  )
));
create or replace function public.create_seller_store_order(
  p_store_id uuid,
  p_items jsonb,
  p_shipping_snapshot jsonb default '{}'::jsonb,
  p_payment_method text default 'manual_wallet',
  p_buyer_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_email text;
  v_email_confirmed_at timestamptz;
  v_currency text;
  v_fee_bps integer;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(12,2) := 0;
  v_total numeric(12,2);
  v_fee numeric(12,2);
  v_item jsonb;
  v_product public.seller_store_products%rowtype;
  v_qty integer;
  v_price numeric(12,2);
  v_available integer;
  v_reserved integer;
  v_inventory integer;
  v_expires timestamptz := pg_catalog.now() + interval '20 minutes';
  v_count integer := 0;
begin
  if v_actor is null then raise exception 'Sign in is required to place a seller-store order' using errcode = '28000'; end if;
  if p_store_id is null or p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array'
     or pg_catalog.jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Choose between 1 and 30 products from one store' using errcode = '22023';
  end if;
  if pg_catalog.octet_length(coalesce(p_shipping_snapshot,'{}'::jsonb)::text) > 8192
     or pg_catalog.jsonb_typeof(coalesce(p_shipping_snapshot,'{}'::jsonb)) <> 'object' then
    raise exception 'Shipping details are invalid' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('manual_bank','manual_wallet','cash_on_delivery','other_manual') then
    raise exception 'Unsupported payment method' using errcode = '22023';
  end if;
  if p_buyer_note is not null and pg_catalog.char_length(p_buyer_note) > 1000 then
    raise exception 'Order note is too long' using errcode = '22023';
  end if;
  select u.email,u.email_confirmed_at into v_email,v_email_confirmed_at from auth.users u where u.id = v_actor;
  if v_email is null or v_email_confirmed_at is null then raise exception 'A verified account email is required' using errcode = '22023'; end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_items) x(value) group by x.value->>'product_id' having count(*) > 1) then
    raise exception 'Add each product once and adjust its quantity' using errcode = '22023';
  end if;
  perform 1 from public.seller_stores s where s.id=p_store_id and s.status='published' for update;
  if not found then raise exception 'Store is not published' using errcode = 'P0002'; end if;
  select c.platform_fee_bps into v_fee_bps
    from public.seller_store_commerce_settings c where c.store_id=p_store_id;
  if v_fee_bps is null then raise exception 'Seller checkout is not enabled until the platform fee is configured' using errcode = '55000'; end if;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item->>'product_id','') !~ '^[0-9a-fA-F-]{36}$'
       or coalesce(v_item->>'quantity','') !~ '^[1-9][0-9]{0,2}$' then
      raise exception 'Each item needs a valid product ID and quantity' using errcode = '22023';
    end if;
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    if not found then raise exception 'A selected product is unavailable' using errcode = 'P0002'; end if;
    if v_count > 0 and v_currency is distinct from (v_product.published_data->>'currency') then
      raise exception 'All products in one order must use the same currency' using errcode = '22023';
    end if;
    v_currency := v_product.published_data->>'currency';
    if v_currency not in ('PKR','USD') then raise exception 'Product currency is invalid' using errcode = '22023'; end if;
    if coalesce(v_product.published_data->>'price','') !~ '^[0-9]+([.][0-9]{1,2})?$' then
      raise exception 'Product price is invalid' using errcode = '22023';
    end if;
    v_price := (v_product.published_data->>'price')::numeric;
    if v_price <= 0 then raise exception 'Product price must be positive' using errcode = '22023'; end if;
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      if coalesce(v_product.published_data->>'inventory','') !~ '^(0|[1-9][0-9]{0,8})$' then
        raise exception 'Product inventory is invalid' using errcode = '22023';
      end if;
      v_inventory := (v_product.published_data->>'inventory')::integer;
      select coalesce(sum(r.quantity),0)::integer into v_reserved
      from public.seller_store_inventory_reservations r
      where r.product_id=v_product.id
        and (r.status='committed' or (r.status='reserved' and r.expires_at > pg_catalog.now()));
      v_available := v_inventory-v_reserved;
      if v_qty > v_available then raise exception 'Not enough inventory for %',v_product.published_data->>'title' using errcode = '23514'; end if;
    else
      v_inventory := null;
    end if;
    v_subtotal := v_subtotal + (v_price*v_qty);
    v_count := v_count+1;
  end loop;
  if v_count <> pg_catalog.jsonb_array_length(p_items) then raise exception 'Order items are invalid' using errcode = '22023'; end if;
  v_total := v_subtotal;
  v_fee := round(v_total*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_total,
    'awaiting_payment','unpaid',p_payment_method,coalesce(p_shipping_snapshot,'{}'::jsonb),p_buyer_note,
    v_fee_bps,v_fee,v_expires
  ) returning id into v_order_id;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    v_price := (v_product.published_data->>'price')::numeric;
    insert into public.seller_store_order_items(
      order_id,store_id,product_id,product_snapshot,quantity,unit_price,line_total
    ) values (
      v_order_id,p_store_id,v_product.id,v_product.published_data,v_qty,v_price,v_price*v_qty
    );
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      insert into public.seller_store_inventory_reservations(
        store_id,product_id,order_id,quantity,expires_at
      ) values(p_store_id,v_product.id,v_order_id,v_qty,v_expires);
    end if;
  end loop;
  return pg_catalog.jsonb_build_object(
    'success',true,'order_id',v_order_id,'order_number',v_order_number,
    'currency',v_currency,'subtotal',v_subtotal,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$$;

create or replace function public.submit_seller_store_payment_proof(
  p_order_id uuid,p_object_path text,p_transaction_reference text,
  p_amount numeric,p_currency text,p_sender_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_order public.seller_store_orders%rowtype;
  v_proof_id uuid;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_object_path is null
     or p_object_path !~ '^[0-9a-fA-F-]{36}/[A-Za-z0-9._-]{1,180}
     or p_transaction_reference is null or pg_catalog.char_length(btrim(p_transaction_reference)) not between 4 and 120
     or p_amount is null or p_amount <= 0 or p_currency is null or p_currency not in ('PKR','USD') then
    raise exception 'Payment proof details are invalid' using errcode = '22023';
  end if;
  select * into v_order from public.seller_store_orders o
    where o.id=p_order_id and o.buyer_user_id=v_actor for update;
  if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
  if v_order.status <> 'awaiting_payment' or v_order.payment_status not in ('unpaid','rejected') then
    raise exception 'This order cannot accept another payment proof' using errcode = '55000';
  end if;
  if v_order.reservation_expires_at is null or v_order.reservation_expires_at <= pg_catalog.now() then
    raise exception 'The stock reservation expired; create a new order' using errcode = '55000';
  end if;
  if v_order.payment_method = 'cash_on_delivery' then raise exception 'Cash-on-delivery orders do not accept payment proofs' using errcode = '55000'; end if;
  if p_amount <> v_order.total or p_currency <> v_order.currency then
    raise exception 'Payment amount and currency must match the order total' using errcode = '22023';
  end if;
  insert into public.seller_store_payment_proofs(
    store_id,order_id,submitted_by,object_path,transaction_reference,sender_name,amount,currency
  ) values (
    v_order.store_id,v_order.id,v_actor,p_object_path,btrim(p_transaction_reference),
    nullif(btrim(coalesce(p_sender_name,'')),''),p_amount,p_currency
  ) returning id into v_proof_id;
  update public.seller_store_orders set payment_status='proof_submitted',status='payment_review',updated_at=pg_catalog.now()
    where id=v_order.id;
  return pg_catalog.jsonb_build_object('success',true,'proof_id',v_proof_id,'status','submitted');
end;
$$;

create or replace function public.review_seller_store_payment_proof(
  p_proof_id uuid,p_decision text,p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_proof public.seller_store_payment_proofs%rowtype;
  v_order public.seller_store_orders%rowtype;
  v_new_status text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_decision is null or p_decision not in ('verify','reject') then raise exception 'Decision must be verify or reject' using errcode = '22023'; end if;
  if p_note is not null and pg_catalog.char_length(p_note)>500 then raise exception 'Review note is too long' using errcode = '22023'; end if;
  select * into v_proof from public.seller_store_payment_proofs where id=p_proof_id for update;
  if not found or v_proof.status not in ('submitted','under_review') then raise exception 'Payment proof is unavailable for review' using errcode = '55000'; end if;
  select * into v_order from public.seller_store_orders where id=v_proof.order_id for update;
  if not found or v_order.status not in ('payment_review','awaiting_payment') then raise exception 'Order is not awaiting payment review' using errcode = '55000'; end if;
  if p_decision='verify' then
    if v_order.reservation_expires_at is null or v_order.reservation_expires_at<=pg_catalog.now() then
      raise exception 'Inventory reservation expired; payment cannot be verified' using errcode = '55000';
    end if;
    v_new_status := 'verified';
    update public.seller_store_orders set payment_status='verified',status='paid',updated_at=pg_catalog.now() where id=v_order.id;
    update public.seller_store_inventory_reservations set status='committed',resolved_at=pg_catalog.now()
      where order_id=v_order.id and status='reserved';
  else
    v_new_status := 'rejected';
    update public.seller_store_orders set payment_status='rejected',status='awaiting_payment',updated_at=pg_catalog.now() where id=v_order.id;
  end if;
  update public.seller_store_payment_proofs set status=v_new_status,
    review_note=nullif(btrim(coalesce(p_note,'')),''),reviewed_by=v_actor,reviewed_at=pg_catalog.now()
    where id=v_proof.id;
  return pg_catalog.jsonb_build_object('success',true,'order_id',v_order.id,'payment_status',v_new_status);
end;
$$;

revoke all on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) from public,anon;
revoke all on function public.submit_seller_store_payment_proof(uuid,text,text,numeric,text,text) from public,anon;
revoke all on function public.review_seller_store_payment_proof(uuid,text,text) from public,anon;
grant execute on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) to authenticated;
grant execute on function public.submit_seller_store_payment_proof(uuid,text,text,numeric,text,text) to authenticated;
grant execute on function public.review_seller_store_payment_proof(uuid,text,text) to authenticated;


create or replace function public.admin_set_seller_store_commerce_settings(
  p_store_id uuid,p_platform_fee_bps integer,p_payout_minimum numeric default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_store_id is null or p_platform_fee_bps is null or p_platform_fee_bps not between 0 and 3000
     or p_payout_minimum is null or p_payout_minimum < 0 then
    raise exception 'A valid store, fee from 0 to 30 percent and non-negative payout minimum are required' using errcode = '22023';
  end if;
  perform 1 from public.seller_stores where id=p_store_id for update;
  if not found then raise exception 'Store not found' using errcode = 'P0002'; end if;
  insert into public.seller_store_commerce_settings(store_id,platform_fee_bps,payout_minimum,updated_by,updated_at)
  values(p_store_id,p_platform_fee_bps,p_payout_minimum,v_actor,pg_catalog.now())
  on conflict(store_id) do update set
    platform_fee_bps=excluded.platform_fee_bps,
    payout_minimum=excluded.payout_minimum,
    updated_by=excluded.updated_by,
    updated_at=excluded.updated_at;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'store_status_changed',
    pg_catalog.jsonb_build_object('action','commerce_settings_changed','platform_fee_bps',p_platform_fee_bps,'payout_minimum',p_payout_minimum));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'platform_fee_bps',p_platform_fee_bps);
end;
$$;

-- A trusted scheduler may call this function to release expired stock holds.
create or replace function public.expire_seller_store_inventory_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.seller_store_inventory_reservations
  set status='expired',resolved_at=pg_catalog.now()
  where status='reserved' and expires_at<=pg_catalog.now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.admin_set_seller_store_commerce_settings(uuid,integer,numeric) from public,anon;
grant execute on function public.admin_set_seller_store_commerce_settings(uuid,integer,numeric) to authenticated;
revoke all on function public.expire_seller_store_inventory_reservations() from public,anon,authenticated;
grant execute on function public.expire_seller_store_inventory_reservations() to service_role;

comment on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) is
  'Authenticated single-store seller checkout; server-priced items and time-limited stock holds. Shipping/tax are zero until separately configured.';
comment on function public.submit_seller_store_payment_proof(uuid,text,text,numeric,text,text) is
  'Buyer submits a private storage object path and transaction reference; never marks payment as verified.';
comment on function public.review_seller_store_payment_proof(uuid,text,text) is
  'Admin-only manual payment review; verification commits reserved inventory.';

  ),
  transaction_reference text not null check (char_length(btrim(transaction_reference)) between 4 and 120),
  sender_name text check (sender_name is null or char_length(sender_name) <= 120),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null check (currency in ('PKR','USD')),
  status text not null default 'submitted'
    check (status in ('submitted','under_review','verified','rejected')),
  review_note text check (review_note is null or char_length(review_note) <= 500),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists seller_store_payment_proofs_order_idx
  on public.seller_store_payment_proofs(order_id,created_at desc);
create unique index if not exists seller_store_payment_proofs_one_active_idx
  on public.seller_store_payment_proofs(order_id)
  where status in ('submitted','under_review','verified');

alter table public.seller_store_payment_proofs enable row level security;
revoke all on public.seller_store_payment_proofs from public,anon,authenticated;
grant select on public.seller_store_payment_proofs to authenticated;
grant all on public.seller_store_payment_proofs to service_role;
drop policy if exists "Buyers and seller managers read payment proofs" on public.seller_store_payment_proofs;
create policy "Buyers and seller managers read payment proofs"
on public.seller_store_payment_proofs for select to authenticated
using (
  submitted_by = (select auth.uid())
  or (select private.is_admin())
  or exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = seller_store_payment_proofs.store_id
      and m.user_id = (select auth.uid()) and m.is_active = true
      and m.role in ('owner','manager','support_readonly','analyst')
  )
);

drop policy if exists "Buyers read their own seller orders" on public.seller_store_orders;
create policy "Buyers read their own seller orders" on public.seller_store_orders
for select to authenticated using (buyer_user_id = (select auth.uid()));

drop policy if exists "Buyers read their own seller order items" on public.seller_store_order_items;
create policy "Buyers read their own seller order items" on public.seller_store_order_items
for select to authenticated using (
  exists (
    select 1 from public.seller_store_orders o
    where o.id = seller_store_order_items.order_id
      and o.buyer_user_id = (select auth.uid())
  )
);

create or replace function public.create_seller_store_order(
  p_store_id uuid,
  p_items jsonb,
  p_shipping_snapshot jsonb default '{}'::jsonb,
  p_payment_method text default 'manual_wallet',
  p_buyer_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_email text;
  v_email_confirmed_at timestamptz;
  v_currency text;
  v_fee_bps integer;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(12,2) := 0;
  v_total numeric(12,2);
  v_fee numeric(12,2);
  v_item jsonb;
  v_product public.seller_store_products%rowtype;
  v_qty integer;
  v_price numeric(12,2);
  v_available integer;
  v_reserved integer;
  v_inventory integer;
  v_expires timestamptz := pg_catalog.now() + interval '20 minutes';
  v_count integer := 0;
begin
  if v_actor is null then raise exception 'Sign in is required to place a seller-store order' using errcode = '28000'; end if;
  if p_store_id is null or p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array'
     or pg_catalog.jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Choose between 1 and 30 products from one store' using errcode = '22023';
  end if;
  if pg_catalog.octet_length(coalesce(p_shipping_snapshot,'{}'::jsonb)::text) > 8192
     or pg_catalog.jsonb_typeof(coalesce(p_shipping_snapshot,'{}'::jsonb)) <> 'object' then
    raise exception 'Shipping details are invalid' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('manual_bank','manual_wallet','cash_on_delivery','other_manual') then
    raise exception 'Unsupported payment method' using errcode = '22023';
  end if;
  if p_buyer_note is not null and pg_catalog.char_length(p_buyer_note) > 1000 then
    raise exception 'Order note is too long' using errcode = '22023';
  end if;
  select u.email,u.email_confirmed_at into v_email,v_email_confirmed_at from auth.users u where u.id = v_actor;
  if v_email is null or v_email_confirmed_at is null then raise exception 'A verified account email is required' using errcode = '22023'; end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_items) x(value) group by x.value->>'product_id' having count(*) > 1) then
    raise exception 'Add each product once and adjust its quantity' using errcode = '22023';
  end if;
  perform 1 from public.seller_stores s where s.id=p_store_id and s.status='published' for update;
  if not found then raise exception 'Store is not published' using errcode = 'P0002'; end if;
  select c.platform_fee_bps into v_fee_bps
    from public.seller_store_commerce_settings c where c.store_id=p_store_id;
  if v_fee_bps is null then raise exception 'Seller checkout is not enabled until the platform fee is configured' using errcode = '55000'; end if;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item->>'product_id','') !~ '^[0-9a-fA-F-]{36}$'
       or coalesce(v_item->>'quantity','') !~ '^[1-9][0-9]{0,2}$' then
      raise exception 'Each item needs a valid product ID and quantity' using errcode = '22023';
    end if;
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    if not found then raise exception 'A selected product is unavailable' using errcode = 'P0002'; end if;
    if v_count > 0 and v_currency is distinct from (v_product.published_data->>'currency') then
      raise exception 'All products in one order must use the same currency' using errcode = '22023';
    end if;
    v_currency := v_product.published_data->>'currency';
    if v_currency not in ('PKR','USD') then raise exception 'Product currency is invalid' using errcode = '22023'; end if;
    if coalesce(v_product.published_data->>'price','') !~ '^[0-9]+([.][0-9]{1,2})?$' then
      raise exception 'Product price is invalid' using errcode = '22023';
    end if;
    v_price := (v_product.published_data->>'price')::numeric;
    if v_price <= 0 then raise exception 'Product price must be positive' using errcode = '22023'; end if;
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      if coalesce(v_product.published_data->>'inventory','') !~ '^(0|[1-9][0-9]{0,8})$' then
        raise exception 'Product inventory is invalid' using errcode = '22023';
      end if;
      v_inventory := (v_product.published_data->>'inventory')::integer;
      select coalesce(sum(r.quantity),0)::integer into v_reserved
      from public.seller_store_inventory_reservations r
      where r.product_id=v_product.id
        and (r.status='committed' or (r.status='reserved' and r.expires_at > pg_catalog.now()));
      v_available := v_inventory-v_reserved;
      if v_qty > v_available then raise exception 'Not enough inventory for %',v_product.published_data->>'title' using errcode = '23514'; end if;
    else
      v_inventory := null;
    end if;
    v_subtotal := v_subtotal + (v_price*v_qty);
    v_count := v_count+1;
  end loop;
  if v_count <> pg_catalog.jsonb_array_length(p_items) then raise exception 'Order items are invalid' using errcode = '22023'; end if;
  v_total := v_subtotal;
  v_fee := round(v_total*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_total,
    'awaiting_payment','unpaid',p_payment_method,coalesce(p_shipping_snapshot,'{}'::jsonb),p_buyer_note,
    v_fee_bps,v_fee,v_expires
  ) returning id into v_order_id;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    v_price := (v_product.published_data->>'price')::numeric;
    insert into public.seller_store_order_items(
      order_id,store_id,product_id,product_snapshot,quantity,unit_price,line_total
    ) values (
      v_order_id,p_store_id,v_product.id,v_product.published_data,v_qty,v_price,v_price*v_qty
    );
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      insert into public.seller_store_inventory_reservations(
        store_id,product_id,order_id,quantity,expires_at
      ) values(p_store_id,v_product.id,v_order_id,v_qty,v_expires);
    end if;
  end loop;
  return pg_catalog.jsonb_build_object(
    'success',true,'order_id',v_order_id,'order_number',v_order_number,
    'currency',v_currency,'subtotal',v_subtotal,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$$;

create or replace function public.submit_seller_store_payment_proof(
  p_order_id uuid,p_object_path text,p_transaction_reference text,
  p_amount numeric,p_currency text,p_sender_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_order public.seller_store_orders%rowtype;
  v_proof_id uuid;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_object_path is null
     or p_object_path !~ '^seller-payment-proofs/[0-9a-fA-F-]{36}/[A-Za-z0-9._-]{1,180}$'
     or pg_catalog.split_part(p_object_path,'/',2) <> p_order_id::text
     or p_transaction_reference is null or pg_catalog.char_length(btrim(p_transaction_reference)) not between 4 and 120
     or p_amount is null or p_amount <= 0 or p_currency is null or p_currency not in ('PKR','USD') then
    raise exception 'Payment proof details are invalid' using errcode = '22023';
  end if;
  select * into v_order from public.seller_store_orders o
    where o.id=p_order_id and o.buyer_user_id=v_actor for update;
  if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
  if v_order.status <> 'awaiting_payment' or v_order.payment_status not in ('unpaid','rejected') then
    raise exception 'This order cannot accept another payment proof' using errcode = '55000';
  end if;
  if v_order.reservation_expires_at is null or v_order.reservation_expires_at <= pg_catalog.now() then
    raise exception 'The stock reservation expired; create a new order' using errcode = '55000';
  end if;
  if v_order.payment_method = 'cash_on_delivery' then raise exception 'Cash-on-delivery orders do not accept payment proofs' using errcode = '55000'; end if;
  if p_amount <> v_order.total or p_currency <> v_order.currency then
    raise exception 'Payment amount and currency must match the order total' using errcode = '22023';
  end if;
  insert into public.seller_store_payment_proofs(
    store_id,order_id,submitted_by,object_path,transaction_reference,sender_name,amount,currency
  ) values (
    v_order.store_id,v_order.id,v_actor,p_object_path,btrim(p_transaction_reference),
    nullif(btrim(coalesce(p_sender_name,'')),''),p_amount,p_currency
  ) returning id into v_proof_id;
  update public.seller_store_orders set payment_status='proof_submitted',status='payment_review',updated_at=pg_catalog.now()
    where id=v_order.id;
  return pg_catalog.jsonb_build_object('success',true,'proof_id',v_proof_id,'status','submitted');
end;
$$;

create or replace function public.review_seller_store_payment_proof(
  p_proof_id uuid,p_decision text,p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_proof public.seller_store_payment_proofs%rowtype;
  v_order public.seller_store_orders%rowtype;
  v_new_status text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_decision is null or p_decision not in ('verify','reject') then raise exception 'Decision must be verify or reject' using errcode = '22023'; end if;
  if p_note is not null and pg_catalog.char_length(p_note)>500 then raise exception 'Review note is too long' using errcode = '22023'; end if;
  select * into v_proof from public.seller_store_payment_proofs where id=p_proof_id for update;
  if not found or v_proof.status not in ('submitted','under_review') then raise exception 'Payment proof is unavailable for review' using errcode = '55000'; end if;
  select * into v_order from public.seller_store_orders where id=v_proof.order_id for update;
  if not found or v_order.status not in ('payment_review','awaiting_payment') then raise exception 'Order is not awaiting payment review' using errcode = '55000'; end if;
  if p_decision='verify' then
    if v_order.reservation_expires_at is null or v_order.reservation_expires_at<=pg_catalog.now() then
      raise exception 'Inventory reservation expired; payment cannot be verified' using errcode = '55000';
    end if;
    v_new_status := 'verified';
    update public.seller_store_orders set payment_status='verified',status='paid',updated_at=pg_catalog.now() where id=v_order.id;
    update public.seller_store_inventory_reservations set status='committed',resolved_at=pg_catalog.now()
      where order_id=v_order.id and status='reserved';
  else
    v_new_status := 'rejected';
    update public.seller_store_orders set payment_status='rejected',status='awaiting_payment',updated_at=pg_catalog.now() where id=v_order.id;
  end if;
  update public.seller_store_payment_proofs set status=v_new_status,
    review_note=nullif(btrim(coalesce(p_note,'')),''),reviewed_by=v_actor,reviewed_at=pg_catalog.now()
    where id=v_proof.id;
  return pg_catalog.jsonb_build_object('success',true,'order_id',v_order.id,'payment_status',v_new_status);
end;
$$;

revoke all on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) from public,anon;
revoke all on function public.submit_seller_store_payment_proof(uuid,text,text,numeric,text,text) from public,anon;
revoke all on function public.review_seller_store_payment_proof(uuid,text,text) from public,anon;
grant execute on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) to authenticated;
grant execute on function public.submit_seller_store_payment_proof(uuid,text,text,numeric,text,text) to authenticated;
grant execute on function public.review_seller_store_payment_proof(uuid,text,text) to authenticated;


create or replace function public.admin_set_seller_store_commerce_settings(
  p_store_id uuid,p_platform_fee_bps integer,p_payout_minimum numeric default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_store_id is null or p_platform_fee_bps is null or p_platform_fee_bps not between 0 and 3000
     or p_payout_minimum is null or p_payout_minimum < 0 then
    raise exception 'A valid store, fee from 0 to 30 percent and non-negative payout minimum are required' using errcode = '22023';
  end if;
  perform 1 from public.seller_stores where id=p_store_id for update;
  if not found then raise exception 'Store not found' using errcode = 'P0002'; end if;
  insert into public.seller_store_commerce_settings(store_id,platform_fee_bps,payout_minimum,updated_by,updated_at)
  values(p_store_id,p_platform_fee_bps,p_payout_minimum,v_actor,pg_catalog.now())
  on conflict(store_id) do update set
    platform_fee_bps=excluded.platform_fee_bps,
    payout_minimum=excluded.payout_minimum,
    updated_by=excluded.updated_by,
    updated_at=excluded.updated_at;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'store_status_changed',
    pg_catalog.jsonb_build_object('action','commerce_settings_changed','platform_fee_bps',p_platform_fee_bps,'payout_minimum',p_payout_minimum));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'platform_fee_bps',p_platform_fee_bps);
end;
$$;

-- A trusted scheduler may call this function to release expired stock holds.
create or replace function public.expire_seller_store_inventory_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.seller_store_inventory_reservations
  set status='expired',resolved_at=pg_catalog.now()
  where status='reserved' and expires_at<=pg_catalog.now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.admin_set_seller_store_commerce_settings(uuid,integer,numeric) from public,anon;
grant execute on function public.admin_set_seller_store_commerce_settings(uuid,integer,numeric) to authenticated;
revoke all on function public.expire_seller_store_inventory_reservations() from public,anon,authenticated;
grant execute on function public.expire_seller_store_inventory_reservations() to service_role;

comment on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) is
  'Authenticated single-store seller checkout; server-priced items and time-limited stock holds. Shipping/tax are zero until separately configured.';
comment on function public.submit_seller_store_payment_proof(uuid,text,text,numeric,text,text) is
  'Buyer submits a private storage object path and transaction reference; never marks payment as verified.';
comment on function public.review_seller_store_payment_proof(uuid,text,text) is
  'Admin-only manual payment review; verification commits reserved inventory.';

     or pg_catalog.split_part(p_object_path,'/',1) <> p_order_id::text
     or p_transaction_reference is null or pg_catalog.char_length(btrim(p_transaction_reference)) not between 4 and 120
     or p_amount is null or p_amount <= 0 or p_currency is null or p_currency not in ('PKR','USD') then
    raise exception 'Payment proof details are invalid' using errcode = '22023';
  end if;
  select * into v_order from public.seller_store_orders o
    where o.id=p_order_id and o.buyer_user_id=v_actor for update;
  if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
  if v_order.status <> 'awaiting_payment' or v_order.payment_status not in ('unpaid','rejected') then
    raise exception 'This order cannot accept another payment proof' using errcode = '55000';
  end if;
  if v_order.reservation_expires_at is null or v_order.reservation_expires_at <= pg_catalog.now() then
    raise exception 'The stock reservation expired; create a new order' using errcode = '55000';
  end if;
  if v_order.payment_method = 'cash_on_delivery' then raise exception 'Cash-on-delivery orders do not accept payment proofs' using errcode = '55000'; end if;
  if p_amount <> v_order.total or p_currency <> v_order.currency then
    raise exception 'Payment amount and currency must match the order total' using errcode = '22023';
  end if;
  insert into public.seller_store_payment_proofs(
    store_id,order_id,submitted_by,object_path,transaction_reference,sender_name,amount,currency
  ) values (
    v_order.store_id,v_order.id,v_actor,p_object_path,btrim(p_transaction_reference),
    nullif(btrim(coalesce(p_sender_name,'')),''),p_amount,p_currency
  ) returning id into v_proof_id;
  update public.seller_store_orders set payment_status='proof_submitted',status='payment_review',updated_at=pg_catalog.now()
    where id=v_order.id;
  return pg_catalog.jsonb_build_object('success',true,'proof_id',v_proof_id,'status','submitted');
end;
$$;

create or replace function public.review_seller_store_payment_proof(
  p_proof_id uuid,p_decision text,p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_proof public.seller_store_payment_proofs%rowtype;
  v_order public.seller_store_orders%rowtype;
  v_new_status text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_decision is null or p_decision not in ('verify','reject') then raise exception 'Decision must be verify or reject' using errcode = '22023'; end if;
  if p_note is not null and pg_catalog.char_length(p_note)>500 then raise exception 'Review note is too long' using errcode = '22023'; end if;
  select * into v_proof from public.seller_store_payment_proofs where id=p_proof_id for update;
  if not found or v_proof.status not in ('submitted','under_review') then raise exception 'Payment proof is unavailable for review' using errcode = '55000'; end if;
  select * into v_order from public.seller_store_orders where id=v_proof.order_id for update;
  if not found or v_order.status not in ('payment_review','awaiting_payment') then raise exception 'Order is not awaiting payment review' using errcode = '55000'; end if;
  if p_decision='verify' then
    if v_order.reservation_expires_at is null or v_order.reservation_expires_at<=pg_catalog.now() then
      raise exception 'Inventory reservation expired; payment cannot be verified' using errcode = '55000';
    end if;
    v_new_status := 'verified';
    update public.seller_store_orders set payment_status='verified',status='paid',updated_at=pg_catalog.now() where id=v_order.id;
    update public.seller_store_inventory_reservations set status='committed',resolved_at=pg_catalog.now()
      where order_id=v_order.id and status='reserved';
  else
    v_new_status := 'rejected';
    update public.seller_store_orders set payment_status='rejected',status='awaiting_payment',updated_at=pg_catalog.now() where id=v_order.id;
  end if;
  update public.seller_store_payment_proofs set status=v_new_status,
    review_note=nullif(btrim(coalesce(p_note,'')),''),reviewed_by=v_actor,reviewed_at=pg_catalog.now()
    where id=v_proof.id;
  return pg_catalog.jsonb_build_object('success',true,'order_id',v_order.id,'payment_status',v_new_status);
end;
$$;

revoke all on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) from public,anon;
revoke all on function public.submit_seller_store_payment_proof(uuid,text,text,numeric,text,text) from public,anon;
revoke all on function public.review_seller_store_payment_proof(uuid,text,text) from public,anon;
grant execute on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) to authenticated;
grant execute on function public.submit_seller_store_payment_proof(uuid,text,text,numeric,text,text) to authenticated;
grant execute on function public.review_seller_store_payment_proof(uuid,text,text) to authenticated;


create or replace function public.admin_set_seller_store_commerce_settings(
  p_store_id uuid,p_platform_fee_bps integer,p_payout_minimum numeric default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_store_id is null or p_platform_fee_bps is null or p_platform_fee_bps not between 0 and 3000
     or p_payout_minimum is null or p_payout_minimum < 0 then
    raise exception 'A valid store, fee from 0 to 30 percent and non-negative payout minimum are required' using errcode = '22023';
  end if;
  perform 1 from public.seller_stores where id=p_store_id for update;
  if not found then raise exception 'Store not found' using errcode = 'P0002'; end if;
  insert into public.seller_store_commerce_settings(store_id,platform_fee_bps,payout_minimum,updated_by,updated_at)
  values(p_store_id,p_platform_fee_bps,p_payout_minimum,v_actor,pg_catalog.now())
  on conflict(store_id) do update set
    platform_fee_bps=excluded.platform_fee_bps,
    payout_minimum=excluded.payout_minimum,
    updated_by=excluded.updated_by,
    updated_at=excluded.updated_at;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'store_status_changed',
    pg_catalog.jsonb_build_object('action','commerce_settings_changed','platform_fee_bps',p_platform_fee_bps,'payout_minimum',p_payout_minimum));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'platform_fee_bps',p_platform_fee_bps);
end;
$$;

-- A trusted scheduler may call this function to release expired stock holds.
create or replace function public.expire_seller_store_inventory_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.seller_store_inventory_reservations
  set status='expired',resolved_at=pg_catalog.now()
  where status='reserved' and expires_at<=pg_catalog.now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.admin_set_seller_store_commerce_settings(uuid,integer,numeric) from public,anon;
grant execute on function public.admin_set_seller_store_commerce_settings(uuid,integer,numeric) to authenticated;
revoke all on function public.expire_seller_store_inventory_reservations() from public,anon,authenticated;
grant execute on function public.expire_seller_store_inventory_reservations() to service_role;

comment on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) is
  'Authenticated single-store seller checkout; server-priced items and time-limited stock holds. Shipping/tax are zero until separately configured.';
comment on function public.submit_seller_store_payment_proof(uuid,text,text,numeric,text,text) is
  'Buyer submits a private storage object path and transaction reference; never marks payment as verified.';
comment on function public.review_seller_store_payment_proof(uuid,text,text) is
  'Admin-only manual payment review; verification commits reserved inventory.';

  ),
  transaction_reference text not null check (char_length(btrim(transaction_reference)) between 4 and 120),
  sender_name text check (sender_name is null or char_length(sender_name) <= 120),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null check (currency in ('PKR','USD')),
  status text not null default 'submitted'
    check (status in ('submitted','under_review','verified','rejected')),
  review_note text check (review_note is null or char_length(review_note) <= 500),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists seller_store_payment_proofs_order_idx
  on public.seller_store_payment_proofs(order_id,created_at desc);
create unique index if not exists seller_store_payment_proofs_one_active_idx
  on public.seller_store_payment_proofs(order_id)
  where status in ('submitted','under_review','verified');

alter table public.seller_store_payment_proofs enable row level security;
revoke all on public.seller_store_payment_proofs from public,anon,authenticated;
grant select on public.seller_store_payment_proofs to authenticated;
grant all on public.seller_store_payment_proofs to service_role;
drop policy if exists "Buyers and seller managers read payment proofs" on public.seller_store_payment_proofs;
create policy "Buyers and seller managers read payment proofs"
on public.seller_store_payment_proofs for select to authenticated
using (
  submitted_by = (select auth.uid())
  or (select private.is_admin())
  or exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = seller_store_payment_proofs.store_id
      and m.user_id = (select auth.uid()) and m.is_active = true
      and m.role in ('owner','manager','support_readonly','analyst')
  )
);

drop policy if exists "Buyers read their own seller orders" on public.seller_store_orders;
create policy "Buyers read their own seller orders" on public.seller_store_orders
for select to authenticated using (buyer_user_id = (select auth.uid()));

drop policy if exists "Buyers read their own seller order items" on public.seller_store_order_items;
create policy "Buyers read their own seller order items" on public.seller_store_order_items
for select to authenticated using (
  exists (
    select 1 from public.seller_store_orders o
    where o.id = seller_store_order_items.order_id
      and o.buyer_user_id = (select auth.uid())
  )
);

create or replace function public.create_seller_store_order(
  p_store_id uuid,
  p_items jsonb,
  p_shipping_snapshot jsonb default '{}'::jsonb,
  p_payment_method text default 'manual_wallet',
  p_buyer_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_email text;
  v_email_confirmed_at timestamptz;
  v_currency text;
  v_fee_bps integer;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(12,2) := 0;
  v_total numeric(12,2);
  v_fee numeric(12,2);
  v_item jsonb;
  v_product public.seller_store_products%rowtype;
  v_qty integer;
  v_price numeric(12,2);
  v_available integer;
  v_reserved integer;
  v_inventory integer;
  v_expires timestamptz := pg_catalog.now() + interval '20 minutes';
  v_count integer := 0;
begin
  if v_actor is null then raise exception 'Sign in is required to place a seller-store order' using errcode = '28000'; end if;
  if p_store_id is null or p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array'
     or pg_catalog.jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Choose between 1 and 30 products from one store' using errcode = '22023';
  end if;
  if pg_catalog.octet_length(coalesce(p_shipping_snapshot,'{}'::jsonb)::text) > 8192
     or pg_catalog.jsonb_typeof(coalesce(p_shipping_snapshot,'{}'::jsonb)) <> 'object' then
    raise exception 'Shipping details are invalid' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('manual_bank','manual_wallet','cash_on_delivery','other_manual') then
    raise exception 'Unsupported payment method' using errcode = '22023';
  end if;
  if p_buyer_note is not null and pg_catalog.char_length(p_buyer_note) > 1000 then
    raise exception 'Order note is too long' using errcode = '22023';
  end if;
  select u.email,u.email_confirmed_at into v_email,v_email_confirmed_at from auth.users u where u.id = v_actor;
  if v_email is null or v_email_confirmed_at is null then raise exception 'A verified account email is required' using errcode = '22023'; end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_items) x(value) group by x.value->>'product_id' having count(*) > 1) then
    raise exception 'Add each product once and adjust its quantity' using errcode = '22023';
  end if;
  perform 1 from public.seller_stores s where s.id=p_store_id and s.status='published' for update;
  if not found then raise exception 'Store is not published' using errcode = 'P0002'; end if;
  select c.platform_fee_bps into v_fee_bps
    from public.seller_store_commerce_settings c where c.store_id=p_store_id;
  if v_fee_bps is null then raise exception 'Seller checkout is not enabled until the platform fee is configured' using errcode = '55000'; end if;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item->>'product_id','') !~ '^[0-9a-fA-F-]{36}$'
       or coalesce(v_item->>'quantity','') !~ '^[1-9][0-9]{0,2}$' then
      raise exception 'Each item needs a valid product ID and quantity' using errcode = '22023';
    end if;
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    if not found then raise exception 'A selected product is unavailable' using errcode = 'P0002'; end if;
    if v_count > 0 and v_currency is distinct from (v_product.published_data->>'currency') then
      raise exception 'All products in one order must use the same currency' using errcode = '22023';
    end if;
    v_currency := v_product.published_data->>'currency';
    if v_currency not in ('PKR','USD') then raise exception 'Product currency is invalid' using errcode = '22023'; end if;
    if coalesce(v_product.published_data->>'price','') !~ '^[0-9]+([.][0-9]{1,2})?$' then
      raise exception 'Product price is invalid' using errcode = '22023';
    end if;
    v_price := (v_product.published_data->>'price')::numeric;
    if v_price <= 0 then raise exception 'Product price must be positive' using errcode = '22023'; end if;
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      if coalesce(v_product.published_data->>'inventory','') !~ '^(0|[1-9][0-9]{0,8})$' then
        raise exception 'Product inventory is invalid' using errcode = '22023';
      end if;
      v_inventory := (v_product.published_data->>'inventory')::integer;
      select coalesce(sum(r.quantity),0)::integer into v_reserved
      from public.seller_store_inventory_reservations r
      where r.product_id=v_product.id
        and (r.status='committed' or (r.status='reserved' and r.expires_at > pg_catalog.now()));
      v_available := v_inventory-v_reserved;
      if v_qty > v_available then raise exception 'Not enough inventory for %',v_product.published_data->>'title' using errcode = '23514'; end if;
    else
      v_inventory := null;
    end if;
    v_subtotal := v_subtotal + (v_price*v_qty);
    v_count := v_count+1;
  end loop;
  if v_count <> pg_catalog.jsonb_array_length(p_items) then raise exception 'Order items are invalid' using errcode = '22023'; end if;
  v_total := v_subtotal;
  v_fee := round(v_total*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_total,
    'awaiting_payment','unpaid',p_payment_method,coalesce(p_shipping_snapshot,'{}'::jsonb),p_buyer_note,
    v_fee_bps,v_fee,v_expires
  ) returning id into v_order_id;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    v_price := (v_product.published_data->>'price')::numeric;
    insert into public.seller_store_order_items(
      order_id,store_id,product_id,product_snapshot,quantity,unit_price,line_total
    ) values (
      v_order_id,p_store_id,v_product.id,v_product.published_data,v_qty,v_price,v_price*v_qty
    );
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      insert into public.seller_store_inventory_reservations(
        store_id,product_id,order_id,quantity,expires_at
      ) values(p_store_id,v_product.id,v_order_id,v_qty,v_expires);
    end if;
  end loop;
  return pg_catalog.jsonb_build_object(
    'success',true,'order_id',v_order_id,'order_number',v_order_number,
    'currency',v_currency,'subtotal',v_subtotal,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$$;

create or replace function public.submit_seller_store_payment_proof(
  p_order_id uuid,p_object_path text,p_transaction_reference text,
  p_amount numeric,p_currency text,p_sender_name text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_order public.seller_store_orders%rowtype;
  v_proof_id uuid;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_object_path is null
     or p_object_path !~ '^seller-payment-proofs/[0-9a-fA-F-]{36}/[A-Za-z0-9._-]{1,180}$'
     or pg_catalog.split_part(p_object_path,'/',2) <> p_order_id::text
     or p_transaction_reference is null or pg_catalog.char_length(btrim(p_transaction_reference)) not between 4 and 120
     or p_amount is null or p_amount <= 0 or p_currency is null or p_currency not in ('PKR','USD') then
    raise exception 'Payment proof details are invalid' using errcode = '22023';
  end if;
  select * into v_order from public.seller_store_orders o
    where o.id=p_order_id and o.buyer_user_id=v_actor for update;
  if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
  if v_order.status <> 'awaiting_payment' or v_order.payment_status not in ('unpaid','rejected') then
    raise exception 'This order cannot accept another payment proof' using errcode = '55000';
  end if;
  if v_order.reservation_expires_at is null or v_order.reservation_expires_at <= pg_catalog.now() then
    raise exception 'The stock reservation expired; create a new order' using errcode = '55000';
  end if;
  if v_order.payment_method = 'cash_on_delivery' then raise exception 'Cash-on-delivery orders do not accept payment proofs' using errcode = '55000'; end if;
  if p_amount <> v_order.total or p_currency <> v_order.currency then
    raise exception 'Payment amount and currency must match the order total' using errcode = '22023';
  end if;
  insert into public.seller_store_payment_proofs(
    store_id,order_id,submitted_by,object_path,transaction_reference,sender_name,amount,currency
  ) values (
    v_order.store_id,v_order.id,v_actor,p_object_path,btrim(p_transaction_reference),
    nullif(btrim(coalesce(p_sender_name,'')),''),p_amount,p_currency
  ) returning id into v_proof_id;
  update public.seller_store_orders set payment_status='proof_submitted',status='payment_review',updated_at=pg_catalog.now()
    where id=v_order.id;
  return pg_catalog.jsonb_build_object('success',true,'proof_id',v_proof_id,'status','submitted');
end;
$$;

create or replace function public.review_seller_store_payment_proof(
  p_proof_id uuid,p_decision text,p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_proof public.seller_store_payment_proofs%rowtype;
  v_order public.seller_store_orders%rowtype;
  v_new_status text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_decision is null or p_decision not in ('verify','reject') then raise exception 'Decision must be verify or reject' using errcode = '22023'; end if;
  if p_note is not null and pg_catalog.char_length(p_note)>500 then raise exception 'Review note is too long' using errcode = '22023'; end if;
  select * into v_proof from public.seller_store_payment_proofs where id=p_proof_id for update;
  if not found or v_proof.status not in ('submitted','under_review') then raise exception 'Payment proof is unavailable for review' using errcode = '55000'; end if;
  select * into v_order from public.seller_store_orders where id=v_proof.order_id for update;
  if not found or v_order.status not in ('payment_review','awaiting_payment') then raise exception 'Order is not awaiting payment review' using errcode = '55000'; end if;
  if p_decision='verify' then
    if v_order.reservation_expires_at is null or v_order.reservation_expires_at<=pg_catalog.now() then
      raise exception 'Inventory reservation expired; payment cannot be verified' using errcode = '55000';
    end if;
    v_new_status := 'verified';
    update public.seller_store_orders set payment_status='verified',status='paid',updated_at=pg_catalog.now() where id=v_order.id;
    update public.seller_store_inventory_reservations set status='committed',resolved_at=pg_catalog.now()
      where order_id=v_order.id and status='reserved';
  else
    v_new_status := 'rejected';
    update public.seller_store_orders set payment_status='rejected',status='awaiting_payment',updated_at=pg_catalog.now() where id=v_order.id;
  end if;
  update public.seller_store_payment_proofs set status=v_new_status,
    review_note=nullif(btrim(coalesce(p_note,'')),''),reviewed_by=v_actor,reviewed_at=pg_catalog.now()
    where id=v_proof.id;
  return pg_catalog.jsonb_build_object('success',true,'order_id',v_order.id,'payment_status',v_new_status);
end;
$$;

revoke all on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) from public,anon;
revoke all on function public.submit_seller_store_payment_proof(uuid,text,text,numeric,text,text) from public,anon;
revoke all on function public.review_seller_store_payment_proof(uuid,text,text) from public,anon;
grant execute on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) to authenticated;
grant execute on function public.submit_seller_store_payment_proof(uuid,text,text,numeric,text,text) to authenticated;
grant execute on function public.review_seller_store_payment_proof(uuid,text,text) to authenticated;


create or replace function public.admin_set_seller_store_commerce_settings(
  p_store_id uuid,p_platform_fee_bps integer,p_payout_minimum numeric default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode = '42501'; end if;
  if p_store_id is null or p_platform_fee_bps is null or p_platform_fee_bps not between 0 and 3000
     or p_payout_minimum is null or p_payout_minimum < 0 then
    raise exception 'A valid store, fee from 0 to 30 percent and non-negative payout minimum are required' using errcode = '22023';
  end if;
  perform 1 from public.seller_stores where id=p_store_id for update;
  if not found then raise exception 'Store not found' using errcode = 'P0002'; end if;
  insert into public.seller_store_commerce_settings(store_id,platform_fee_bps,payout_minimum,updated_by,updated_at)
  values(p_store_id,p_platform_fee_bps,p_payout_minimum,v_actor,pg_catalog.now())
  on conflict(store_id) do update set
    platform_fee_bps=excluded.platform_fee_bps,
    payout_minimum=excluded.payout_minimum,
    updated_by=excluded.updated_by,
    updated_at=excluded.updated_at;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'store_status_changed',
    pg_catalog.jsonb_build_object('action','commerce_settings_changed','platform_fee_bps',p_platform_fee_bps,'payout_minimum',p_payout_minimum));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'platform_fee_bps',p_platform_fee_bps);
end;
$$;

-- A trusted scheduler may call this function to release expired stock holds.
create or replace function public.expire_seller_store_inventory_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.seller_store_inventory_reservations
  set status='expired',resolved_at=pg_catalog.now()
  where status='reserved' and expires_at<=pg_catalog.now();
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.admin_set_seller_store_commerce_settings(uuid,integer,numeric) from public,anon;
grant execute on function public.admin_set_seller_store_commerce_settings(uuid,integer,numeric) to authenticated;
revoke all on function public.expire_seller_store_inventory_reservations() from public,anon,authenticated;
grant execute on function public.expire_seller_store_inventory_reservations() to service_role;

comment on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) is
  'Authenticated single-store seller checkout; server-priced items and time-limited stock holds. Shipping/tax are zero until separately configured.';
comment on function public.submit_seller_store_payment_proof(uuid,text,text,numeric,text,text) is
  'Buyer submits a private storage object path and transaction reference; never marks payment as verified.';
comment on function public.review_seller_store_payment_proof(uuid,text,text) is
  'Admin-only manual payment review; verification commits reserved inventory.';
