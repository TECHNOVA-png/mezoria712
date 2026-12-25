-- Seller shipping fee, free-shipping threshold and supported destinations.
-- STAGED ONLY; not applied to production.
alter table public.seller_store_orders add column if not exists shipping_fee numeric(12,2) not null default 0 check (shipping_fee >= 0);
create table if not exists public.seller_store_shipping_settings (
 store_id uuid primary key references public.seller_stores(id) on delete cascade,
 enabled boolean not null default false,
 fee_currency text not null default 'PKR' check(fee_currency in ('PKR','USD')),
 flat_fee numeric(12,2) not null default 0 check(flat_fee>=0),
 free_shipping_threshold numeric(12,2) check(free_shipping_threshold is null or free_shipping_threshold>0),
 allowed_countries text[] not null default '{}',
 updated_at timestamptz not null default now(),
 check(cardinality(allowed_countries)<=100)
);
alter table public.seller_store_shipping_settings enable row level security;
revoke all on public.seller_store_shipping_settings from public,anon,authenticated;
grant select(store_id,enabled,fee_currency,flat_fee,free_shipping_threshold,allowed_countries,updated_at) on public.seller_store_shipping_settings to anon,authenticated;
grant all on public.seller_store_shipping_settings to service_role;
drop policy if exists "Published store shipping settings are public" on public.seller_store_shipping_settings;
create policy "Published store shipping settings are public" on public.seller_store_shipping_settings for select to anon,authenticated using(exists(select 1 from public.seller_stores s where s.id=store_id and s.status='published'));
drop policy if exists "Store owners read shipping settings" on public.seller_store_shipping_settings;
create policy "Store owners read shipping settings" on public.seller_store_shipping_settings for select to authenticated using(exists(select 1 from public.seller_store_memberships m where m.store_id=store_id and m.user_id=(select auth.uid()) and m.is_active=true and m.role='owner'));
create or replace function public.save_seller_store_shipping_settings(p_store_id uuid,p_enabled boolean,p_fee_currency text,p_flat_fee numeric,p_free_shipping_threshold numeric,p_allowed_countries text[] default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_status text; v_currency text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_store_id is null or p_fee_currency not in ('PKR','USD') or p_flat_fee is null or p_flat_fee<0 or p_flat_fee>10000000 or (p_free_shipping_threshold is not null and (p_free_shipping_threshold<=0 or p_free_shipping_threshold>100000000)) then raise exception 'Shipping values are invalid' using errcode='22023'; end if;
 if coalesce(cardinality(p_allowed_countries),0)>100 or exists(select 1 from unnest(coalesce(p_allowed_countries,'{}')) as country(code) where code !~ '^[A-Z]{2}$') then raise exception 'Use ISO 2-letter country codes' using errcode='22023'; end if;
 select status into v_status from public.seller_stores where id=p_store_id for update;
 if not found or v_status in ('suspended','archived') then raise exception 'Store unavailable' using errcode='P0002'; end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role='owner') then raise exception 'Only the active store owner can change shipping settings' using errcode='42501'; end if;
 insert into public.seller_store_shipping_settings(store_id,enabled,fee_currency,flat_fee,free_shipping_threshold,allowed_countries,updated_at) values(p_store_id,coalesce(p_enabled,false),p_fee_currency,p_flat_fee,p_free_shipping_threshold,coalesce(p_allowed_countries,'{}'),now()) on conflict(store_id) do update set enabled=excluded.enabled,fee_currency=excluded.fee_currency,flat_fee=excluded.flat_fee,free_shipping_threshold=excluded.free_shipping_threshold,allowed_countries=excluded.allowed_countries,updated_at=excluded.updated_at;
 return jsonb_build_object('success',true,'store_id',p_store_id);
end; $$;
revoke all on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) from public,anon;
grant execute on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) to authenticated;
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
  v_shipping_fee numeric(12,2) := 0;
  v_free_shipping_threshold numeric(12,2);
  v_shipping_country text;
  v_allowed_countries text[] := '{}';
  v_shipping_currency text;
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
  if pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'full_name',''))) not between 2 and 120
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'phone',''))) not between 6 and 40
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'address',''))) not between 5 and 1000
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'city',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'region',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'country',''))) not between 2 and 80
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'postal_code',''))) > 30 then
    raise exception 'Complete valid delivery details are required' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('manual_bank','manual_wallet') then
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
    if coalesce(v_product.published_data->>'product_type','') <> 'physical' then
      raise exception 'Digital product checkout is not enabled yet' using errcode = '55000';
    end if;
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
  select coalesce(p.flat_fee,0),p.free_shipping_threshold,p.allowed_countries,p.fee_currency
    into v_shipping_fee,v_free_shipping_threshold,v_allowed_countries,v_shipping_currency
    from public.seller_store_shipping_settings p where p.store_id=p_store_id and p.enabled=true;
  v_shipping_country := upper(btrim(coalesce(p_shipping_snapshot->>'country_code',p_shipping_snapshot->>'country')));
  if not found then v_shipping_fee:=0; v_free_shipping_threshold:=null; v_allowed_countries:='{}'; v_shipping_currency:=v_currency; end if;
  if v_shipping_currency is distinct from v_currency then raise exception 'Seller shipping fee currency does not match this product currency' using errcode='22023'; end if;
  if cardinality(v_allowed_countries)>0 and (v_shipping_country is null or not (v_shipping_country=any(v_allowed_countries))) then raise exception 'Seller does not ship to this country' using errcode='22023'; end if;
  if v_free_shipping_threshold is not null and v_subtotal >= v_free_shipping_threshold then v_shipping_fee:=0; end if;
  v_total := v_subtotal + v_shipping_fee;
  v_fee := round(v_subtotal*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,shipping_total,shipping_fee,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_shipping_fee,v_shipping_fee,v_total,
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
    'currency',v_currency,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$;
) then raise exception 'Use ISO 2-letter country codes' using errcode='22023'; end if;
 select status into v_status from public.seller_stores where id=p_store_id for update;
 if not found or v_status in ('suspended','archived') then raise exception 'Store unavailable' using errcode='P0002'; end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role='owner') then raise exception 'Only the active store owner can change shipping settings' using errcode='42501'; end if;
 insert into public.seller_store_shipping_settings(store_id,enabled,fee_currency,flat_fee,free_shipping_threshold,allowed_countries,updated_at) values(p_store_id,coalesce(p_enabled,false),p_fee_currency,p_flat_fee,p_free_shipping_threshold,coalesce(p_allowed_countries,'{}'),now()) on conflict(store_id) do update set enabled=excluded.enabled,fee_currency=excluded.fee_currency,flat_fee=excluded.flat_fee,free_shipping_threshold=excluded.free_shipping_threshold,allowed_countries=excluded.allowed_countries,updated_at=excluded.updated_at;
 return jsonb_build_object('success',true,'store_id',p_store_id);
end; $$;
revoke all on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) from public,anon;
grant execute on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) to authenticated;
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
  v_shipping_fee numeric(12,2) := 0;
  v_free_shipping_threshold numeric(12,2);
  v_shipping_country text;
  v_allowed_countries text[] := '{}';
  v_shipping_currency text;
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
  if pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'full_name',''))) not between 2 and 120
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'phone',''))) not between 6 and 40
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'address',''))) not between 5 and 1000
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'city',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'region',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'country',''))) not between 2 and 80
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'postal_code',''))) > 30 then
    raise exception 'Complete valid delivery details are required' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('manual_bank','manual_wallet') then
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
    if coalesce(v_product.published_data->>'product_type','') <> 'physical' then
      raise exception 'Digital product checkout is not enabled yet' using errcode = '55000';
    end if;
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
  select coalesce(p.flat_fee,0),p.free_shipping_threshold,p.allowed_countries,p.fee_currency
    into v_shipping_fee,v_free_shipping_threshold,v_allowed_countries,v_shipping_currency
    from public.seller_store_shipping_settings p where p.store_id=p_store_id and p.enabled=true;
  v_shipping_country := upper(btrim(coalesce(p_shipping_snapshot->>'country_code',p_shipping_snapshot->>'country')));
  if not found then v_shipping_fee:=0; v_free_shipping_threshold:=null; v_allowed_countries:='{}'; v_shipping_currency:=v_currency; end if;
  if v_shipping_currency is distinct from v_currency then raise exception 'Seller shipping fee currency does not match this product currency' using errcode='22023'; end if;
  if cardinality(v_allowed_countries)>0 and not (v_shipping_country=any(v_allowed_countries)) then raise exception 'Seller does not ship to this country' using errcode='22023'; end if;
  if v_free_shipping_threshold is not null and v_subtotal >= v_free_shipping_threshold then v_shipping_fee:=0; end if;
  v_total := v_subtotal + v_shipping_fee;
  v_fee := round(v_subtotal*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,shipping_fee,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_shipping_fee,v_total,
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
    'currency',v_currency,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$$;


) then raise exception 'Use ISO 2-letter country codes' using errcode='22023'; end if;
 select status into v_status from public.seller_stores where id=p_store_id for update;
 if not found or v_status in ('suspended','archived') then raise exception 'Store unavailable' using errcode='P0002'; end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role='owner') then raise exception 'Only the active store owner can change shipping settings' using errcode='42501'; end if;
 insert into public.seller_store_shipping_settings(store_id,enabled,fee_currency,flat_fee,free_shipping_threshold,allowed_countries,updated_at) values(p_store_id,coalesce(p_enabled,false),p_fee_currency,p_flat_fee,p_free_shipping_threshold,coalesce(p_allowed_countries,'{}'),now()) on conflict(store_id) do update set enabled=excluded.enabled,fee_currency=excluded.fee_currency,flat_fee=excluded.flat_fee,free_shipping_threshold=excluded.free_shipping_threshold,allowed_countries=excluded.allowed_countries,updated_at=excluded.updated_at;
 return jsonb_build_object('success',true,'store_id',p_store_id);
end; $$;
revoke all on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) from public,anon;
grant execute on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) to authenticated;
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
  v_shipping_fee numeric(12,2) := 0;
  v_free_shipping_threshold numeric(12,2);
  v_shipping_country text;
  v_allowed_countries text[] := '{}';
  v_shipping_currency text;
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
  if pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'full_name',''))) not between 2 and 120
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'phone',''))) not between 6 and 40
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'address',''))) not between 5 and 1000
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'city',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'region',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'country',''))) not between 2 and 80
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'postal_code',''))) > 30 then
    raise exception 'Complete valid delivery details are required' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('manual_bank','manual_wallet') then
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
    if coalesce(v_product.published_data->>'product_type','') <> 'physical' then
      raise exception 'Digital product checkout is not enabled yet' using errcode = '55000';
    end if;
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
  select coalesce(p.flat_fee,0),p.free_shipping_threshold,p.allowed_countries,p.fee_currency
    into v_shipping_fee,v_free_shipping_threshold,v_allowed_countries,v_shipping_currency
    from public.seller_store_shipping_settings p where p.store_id=p_store_id and p.enabled=true;
  v_shipping_country := upper(btrim(coalesce(p_shipping_snapshot->>'country_code',p_shipping_snapshot->>'country')));
  if not found then v_shipping_fee:=0; v_free_shipping_threshold:=null; v_allowed_countries:='{}'; v_shipping_currency:=v_currency; end if;
  if v_shipping_currency is distinct from v_currency then raise exception 'Seller shipping fee currency does not match this product currency' using errcode='22023'; end if;
  if cardinality(v_allowed_countries)>0 and (v_shipping_country is null or not (v_shipping_country=any(v_allowed_countries))) then raise exception 'Seller does not ship to this country' using errcode='22023'; end if;
  if v_free_shipping_threshold is not null and v_subtotal >= v_free_shipping_threshold then v_shipping_fee:=0; end if;
  v_total := v_subtotal + v_shipping_fee;
  v_fee := round(v_subtotal*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,shipping_fee,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_shipping_fee,v_total,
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
    'currency',v_currency,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$;
revoke all on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) from public,anon;
grant execute on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) to authenticated;

) then raise exception 'Use ISO 2-letter country codes' using errcode='22023'; end if;
 select status into v_status from public.seller_stores where id=p_store_id for update;
 if not found or v_status in ('suspended','archived') then raise exception 'Store unavailable' using errcode='P0002'; end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role='owner') then raise exception 'Only the active store owner can change shipping settings' using errcode='42501'; end if;
 insert into public.seller_store_shipping_settings(store_id,enabled,fee_currency,flat_fee,free_shipping_threshold,allowed_countries,updated_at) values(p_store_id,coalesce(p_enabled,false),p_fee_currency,p_flat_fee,p_free_shipping_threshold,coalesce(p_allowed_countries,'{}'),now()) on conflict(store_id) do update set enabled=excluded.enabled,fee_currency=excluded.fee_currency,flat_fee=excluded.flat_fee,free_shipping_threshold=excluded.free_shipping_threshold,allowed_countries=excluded.allowed_countries,updated_at=excluded.updated_at;
 return jsonb_build_object('success',true,'store_id',p_store_id);
end; $$;
revoke all on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) from public,anon;
grant execute on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) to authenticated;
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
  v_shipping_fee numeric(12,2) := 0;
  v_free_shipping_threshold numeric(12,2);
  v_shipping_country text;
  v_allowed_countries text[] := '{}';
  v_shipping_currency text;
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
  if pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'full_name',''))) not between 2 and 120
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'phone',''))) not between 6 and 40
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'address',''))) not between 5 and 1000
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'city',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'region',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'country',''))) not between 2 and 80
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'postal_code',''))) > 30 then
    raise exception 'Complete valid delivery details are required' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('manual_bank','manual_wallet') then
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
    if coalesce(v_product.published_data->>'product_type','') <> 'physical' then
      raise exception 'Digital product checkout is not enabled yet' using errcode = '55000';
    end if;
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
  select coalesce(p.flat_fee,0),p.free_shipping_threshold,p.allowed_countries,p.fee_currency
    into v_shipping_fee,v_free_shipping_threshold,v_allowed_countries,v_shipping_currency
    from public.seller_store_shipping_settings p where p.store_id=p_store_id and p.enabled=true;
  v_shipping_country := upper(btrim(coalesce(p_shipping_snapshot->>'country_code',p_shipping_snapshot->>'country')));
  if not found then v_shipping_fee:=0; v_free_shipping_threshold:=null; v_allowed_countries:='{}'; v_shipping_currency:=v_currency; end if;
  if v_shipping_currency is distinct from v_currency then raise exception 'Seller shipping fee currency does not match this product currency' using errcode='22023'; end if;
  if cardinality(v_allowed_countries)>0 and not (v_shipping_country=any(v_allowed_countries)) then raise exception 'Seller does not ship to this country' using errcode='22023'; end if;
  if v_free_shipping_threshold is not null and v_subtotal >= v_free_shipping_threshold then v_shipping_fee:=0; end if;
  v_total := v_subtotal + v_shipping_fee;
  v_fee := round(v_subtotal*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,shipping_fee,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_shipping_fee,v_total,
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
    'currency',v_currency,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$$;
revoke all on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) from public,anon;
grant execute on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text) to authenticated;
