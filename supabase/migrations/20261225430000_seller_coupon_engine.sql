-- Seller coupon engine with server-side validation and atomic checkout redemption.
-- Staged only; does not enable payment receiving or apply migrations to production.
alter table public.seller_store_orders
 add column if not exists coupon_code_snapshot text
  check(coupon_code_snapshot is null or coupon_code_snapshot ~ '^[A-Z0-9_-]{3,32}$');

create table if not exists public.seller_store_coupons(
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 code text not null check(code ~ '^[A-Z0-9_-]{3,32}$'),
 discount_type text not null check(discount_type in('percent','fixed')),
 discount_value numeric(12,2) not null check(discount_value>0),
 currency text not null check(currency in('PKR','USD')),
 minimum_subtotal numeric(12,2) not null default 0 check(minimum_subtotal>=0),
 maximum_discount numeric(12,2) check(maximum_discount is null or maximum_discount>0),
 usage_limit integer check(usage_limit is null or usage_limit between 1 and 1000000),
 per_customer_limit integer check(per_customer_limit is null or per_customer_limit between 1 and 1000),
 starts_at timestamptz not null default now(),
 ends_at timestamptz,
 is_active boolean not null default true,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(store_id,code),
 check(ends_at is null or ends_at>starts_at),
 check((discount_type='percent' and discount_value<=100) or discount_type='fixed'),
 check(discount_type='percent' or maximum_discount is null)
);
create index if not exists seller_store_coupons_active_idx on public.seller_store_coupons(store_id,is_active,ends_at);
alter table public.seller_store_coupons enable row level security;
revoke all on public.seller_store_coupons from public,anon,authenticated;
grant select(id,store_id,code,discount_type,discount_value,currency,minimum_subtotal,maximum_discount,usage_limit,per_customer_limit,starts_at,ends_at,is_active,created_at,updated_at)
 on public.seller_store_coupons to authenticated;
grant all on public.seller_store_coupons to service_role;
create policy "Store owners and managers read coupons" on public.seller_store_coupons for select to authenticated using(
 exists(select 1 from public.seller_store_memberships m where m.store_id=seller_store_coupons.store_id
 and m.user_id=(select auth.uid()) and m.is_active=true and m.role in('owner','manager','analyst'))
);
create table if not exists public.seller_store_coupon_redemptions(
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 coupon_id uuid not null references public.seller_store_coupons(id) on delete restrict,
 order_id uuid not null unique references public.seller_store_orders(id) on delete restrict,
 buyer_user_id uuid not null references auth.users(id) on delete restrict,
 currency text not null check(currency in('PKR','USD')),
 discount_amount numeric(12,2) not null check(discount_amount>0),
 created_at timestamptz not null default now()
);
create index if not exists seller_store_coupon_redemptions_coupon_idx on public.seller_store_coupon_redemptions(coupon_id,buyer_user_id);
alter table public.seller_store_coupon_redemptions enable row level security;
revoke all on public.seller_store_coupon_redemptions from public,anon,authenticated;
grant select on public.seller_store_coupon_redemptions to authenticated;
grant all on public.seller_store_coupon_redemptions to service_role;
create policy "Store owners managers and analysts read coupon redemptions" on public.seller_store_coupon_redemptions for select to authenticated using(
 exists(select 1 from public.seller_store_memberships m where m.store_id=seller_store_coupon_redemptions.store_id
 and m.user_id=(select auth.uid()) and m.is_active=true and m.role in('owner','manager','analyst'))
);

create or replace function public.save_seller_store_coupon(
 p_store_id uuid,p_coupon_id uuid,p_code text,p_discount_type text,p_discount_value numeric,
 p_currency text,p_minimum_subtotal numeric,p_maximum_discount numeric,
 p_usage_limit integer,p_per_customer_limit integer,p_starts_at timestamptz,p_ends_at timestamptz,p_is_active boolean
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_id uuid;v_code text:=upper(btrim(coalesce(p_code,'')));
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or v_code!~'^[A-Z0-9_-]{3,32}$' or p_discount_type not in('percent','fixed')
  or p_discount_value is null or p_discount_value<=0 or (p_discount_type='percent' and p_discount_value>100)
  or p_currency not in('PKR','USD') or p_minimum_subtotal is null or p_minimum_subtotal<0
  or (p_maximum_discount is not null and p_maximum_discount<=0)
  or (p_discount_type='fixed' and p_maximum_discount is not null)
  or (p_usage_limit is not null and p_usage_limit not between 1 and 1000000)
  or (p_per_customer_limit is not null and p_per_customer_limit not between 1 and 1000)
  or p_starts_at is null or (p_ends_at is not null and p_ends_at<=p_starts_at) then
  raise exception 'Coupon settings are invalid' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor
  and m.is_active=true and m.role in('owner','manager')) then
  raise exception 'Owner or manager access is required to manage coupons' using errcode='42501';end if;
 if p_coupon_id is null then
  insert into public.seller_store_coupons(store_id,code,discount_type,discount_value,currency,minimum_subtotal,maximum_discount,
   usage_limit,per_customer_limit,starts_at,ends_at,is_active,created_by)
  values(p_store_id,v_code,p_discount_type,p_discount_value,p_currency,p_minimum_subtotal,p_maximum_discount,
   p_usage_limit,p_per_customer_limit,p_starts_at,p_ends_at,coalesce(p_is_active,true),v_actor) returning id into v_id;
 else
  update public.seller_store_coupons set code=v_code,discount_type=p_discount_type,discount_value=p_discount_value,
   currency=p_currency,minimum_subtotal=p_minimum_subtotal,maximum_discount=p_maximum_discount,usage_limit=p_usage_limit,
   per_customer_limit=p_per_customer_limit,starts_at=p_starts_at,ends_at=p_ends_at,is_active=coalesce(p_is_active,false),updated_at=now()
   where id=p_coupon_id and store_id=p_store_id returning id into v_id;
  if v_id is null then raise exception 'Coupon not found in this store' using errcode='P0002';end if;
 end if;
 return jsonb_build_object('success',true,'coupon_id',v_id);
end;$$;

-- Replace the original overload so callers cannot bypass coupon validation.
drop function public.create_seller_store_order(uuid,jsonb,jsonb,text,text);
create or replace function public.create_seller_store_order(
  p_store_id uuid,
  p_items jsonb,
  p_shipping_snapshot jsonb default '{}'::jsonb,
  p_payment_method text default 'manual_wallet',
  p_buyer_note text default null,
  p_coupon_code text default null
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
  v_shipping_fee numeric(12,2) := 0;
  v_discount numeric(12,2) := 0;
  v_coupon_code text;
  v_coupon public.seller_store_coupons%rowtype;
  v_shipping public.seller_store_shipping_settings%rowtype;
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
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'postal_code',''))) > 30
     or pg_catalog.char_length(coalesce(p_shipping_snapshot->>'country_code','')) <> 2
     or coalesce(p_shipping_snapshot->>'country_code','') !~ '^[A-Z][A-Z]' then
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
  select * into v_shipping from public.seller_store_shipping_settings where store_id=p_store_id;
  if found and v_shipping.enabled then
    if v_shipping.fee_currency<>v_currency then raise exception 'Shipping fee currency does not match the product currency' using errcode='22023';end if;
    if cardinality(v_shipping.allowed_countries)>0 and not (coalesce(p_shipping_snapshot->>'country_code','')=any(v_shipping.allowed_countries)) then
      raise exception 'This store does not ship to the selected country' using errcode='22023';end if;
    if v_shipping.free_shipping_threshold is null or v_subtotal<v_shipping.free_shipping_threshold then
      v_shipping_fee:=v_shipping.flat_fee;
    end if;
  end if;
  v_coupon_code:=nullif(upper(btrim(coalesce(p_coupon_code,''))),'');
  if v_coupon_code is not null then
    select * into v_coupon from public.seller_store_coupons c
      where c.store_id=p_store_id and c.code=v_coupon_code for update;
    if not found or not v_coupon.is_active then raise exception 'Coupon is invalid or inactive' using errcode='22023';end if;
    if v_coupon.currency<>v_currency then raise exception 'Coupon currency does not match this order' using errcode='22023';end if;
    if v_coupon.starts_at>pg_catalog.now() or (v_coupon.ends_at is not null and v_coupon.ends_at<=pg_catalog.now()) then
      raise exception 'Coupon is not currently valid' using errcode='22023';end if;
    if v_subtotal<v_coupon.minimum_subtotal then raise exception 'Order does not meet the coupon minimum' using errcode='22023';end if;
    if v_coupon.usage_limit is not null and
      (select count(*) from public.seller_store_coupon_redemptions r
       join public.seller_store_orders o on o.id=r.order_id
       where r.coupon_id=v_coupon.id and (o.status in('paid','processing','shipped','completed')
        or (o.status in('awaiting_payment','payment_review') and o.reservation_expires_at>pg_catalog.now())))>=v_coupon.usage_limit then
      raise exception 'Coupon usage limit has been reached' using errcode='22023';end if;
    if v_coupon.per_customer_limit is not null and
      (select count(*) from public.seller_store_coupon_redemptions r
       join public.seller_store_orders o on o.id=r.order_id
       where r.coupon_id=v_coupon.id and r.buyer_user_id=v_actor and
        (o.status in('paid','processing','shipped','completed')
         or (o.status in('awaiting_payment','payment_review') and o.reservation_expires_at>pg_catalog.now())))>=v_coupon.per_customer_limit then
      raise exception 'You have already used this coupon the maximum number of times' using errcode='22023';end if;
    if v_coupon.discount_type='percent' then
      v_discount:=round(v_subtotal*v_coupon.discount_value/100.0,2);
      if v_coupon.maximum_discount is not null then v_discount:=least(v_discount,v_coupon.maximum_discount);end if;
    else
      v_discount:=least(v_subtotal,v_coupon.discount_value);
    end if;
    v_discount:=least(v_subtotal, greatest(0,v_discount));
  end if;
  v_total:=v_subtotal+v_shipping_fee-v_discount;
  if v_total<=0 then raise exception 'Discounted order total must be greater than zero' using errcode='22023';end if;
  v_fee := round(v_total*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,shipping_total,shipping_fee,discount_total,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,coupon_code_snapshot,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_shipping_fee,v_shipping_fee,v_discount,v_total,
    'awaiting_payment','unpaid',p_payment_method,coalesce(p_shipping_snapshot,'{}'::jsonb),p_buyer_note,v_coupon_code,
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
  if v_coupon_code is not null then
    insert into public.seller_store_coupon_redemptions(store_id,coupon_id,order_id,buyer_user_id,currency,discount_amount)
    values(p_store_id,v_coupon.id,v_order_id,v_actor,v_currency,v_discount);
  end if;
  return pg_catalog.jsonb_build_object(
    'success',true,'order_id',v_order_id,'order_number',v_order_number,
    'currency',v_currency,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,
    'discount_total',v_discount,'coupon_code',v_coupon_code,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$$;


revoke all on function public.save_seller_store_coupon(uuid,uuid,text,text,numeric,text,numeric,numeric,integer,integer,timestamptz,timestamptz,boolean) from public,anon;
grant execute on function public.save_seller_store_coupon(uuid,uuid,text,text,numeric,text,numeric,numeric,integer,integer,timestamptz,timestamptz,boolean) to authenticated;
revoke all on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text,text) from public,anon;
grant execute on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text,text) to authenticated;
 then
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
  select * into v_shipping from public.seller_store_shipping_settings where store_id=p_store_id;
  if found and v_shipping.enabled then
    if v_shipping.fee_currency<>v_currency then raise exception 'Shipping fee currency does not match the product currency' using errcode='22023';end if;
    if cardinality(v_shipping.allowed_countries)>0 and not (coalesce(p_shipping_snapshot->>'country_code','')=any(v_shipping.allowed_countries)) then
      raise exception 'This store does not ship to the selected country' using errcode='22023';end if;
    if v_shipping.free_shipping_threshold is null or v_subtotal<v_shipping.free_shipping_threshold then
      v_shipping_fee:=v_shipping.flat_fee;
    end if;
  end if;
  v_coupon_code:=nullif(upper(btrim(coalesce(p_coupon_code,''))),'');
  if v_coupon_code is not null then
    select * into v_coupon from public.seller_store_coupons c
      where c.store_id=p_store_id and c.code=v_coupon_code for update;
    if not found or not v_coupon.is_active then raise exception 'Coupon is invalid or inactive' using errcode='22023';end if;
    if v_coupon.currency<>v_currency then raise exception 'Coupon currency does not match this order' using errcode='22023';end if;
    if v_coupon.starts_at>pg_catalog.now() or (v_coupon.ends_at is not null and v_coupon.ends_at<=pg_catalog.now()) then
      raise exception 'Coupon is not currently valid' using errcode='22023';end if;
    if v_subtotal<v_coupon.minimum_subtotal then raise exception 'Order does not meet the coupon minimum' using errcode='22023';end if;
    if v_coupon.usage_limit is not null and
      (select count(*) from public.seller_store_coupon_redemptions r
       join public.seller_store_orders o on o.id=r.order_id
       where r.coupon_id=v_coupon.id and (o.status in('paid','processing','shipped','completed')
        or (o.status in('awaiting_payment','payment_review') and o.reservation_expires_at>pg_catalog.now())))>=v_coupon.usage_limit then
      raise exception 'Coupon usage limit has been reached' using errcode='22023';end if;
    if v_coupon.per_customer_limit is not null and
      (select count(*) from public.seller_store_coupon_redemptions r
       join public.seller_store_orders o on o.id=r.order_id
       where r.coupon_id=v_coupon.id and r.buyer_user_id=v_actor and
        (o.status in('paid','processing','shipped','completed')
         or (o.status in('awaiting_payment','payment_review') and o.reservation_expires_at>pg_catalog.now())))>=v_coupon.per_customer_limit then
      raise exception 'You have already used this coupon the maximum number of times' using errcode='22023';end if;
    if v_coupon.discount_type='percent' then
      v_discount:=round(v_subtotal*v_coupon.discount_value/100.0,2);
      if v_coupon.maximum_discount is not null then v_discount:=least(v_discount,v_coupon.maximum_discount);end if;
    else
      v_discount:=least(v_subtotal,v_coupon.discount_value);
    end if;
    v_discount:=least(v_subtotal, greatest(0,v_discount));
  end if;
  v_total:=v_subtotal+v_shipping_fee-v_discount;
  if v_total<=0 then raise exception 'Discounted order total must be greater than zero' using errcode='22023';end if;
  v_fee := round(v_total*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,shipping_total,shipping_fee,discount_total,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,coupon_code_snapshot,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_shipping_fee,v_shipping_fee,v_discount,v_total,
    'awaiting_payment','unpaid',p_payment_method,coalesce(p_shipping_snapshot,'{}'::jsonb),p_buyer_note,v_coupon_code,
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
  if v_coupon_code is not null then
    insert into public.seller_store_coupon_redemptions(store_id,coupon_id,order_id,buyer_user_id,currency,discount_amount)
    values(p_store_id,v_coupon.id,v_order_id,v_actor,v_currency,v_discount);
  end if;
  return pg_catalog.jsonb_build_object(
    'success',true,'order_id',v_order_id,'order_number',v_order_number,
    'currency',v_currency,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,
    'discount_total',v_discount,'coupon_code',v_coupon_code,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$$;


revoke all on function public.save_seller_store_coupon(uuid,uuid,text,text,numeric,text,numeric,numeric,integer,integer,timestamptz,timestamptz,boolean) from public,anon;
grant execute on function public.save_seller_store_coupon(uuid,uuid,text,text,numeric,text,numeric,numeric,integer,integer,timestamptz,timestamptz,boolean) to authenticated;
revoke all on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text,text) from public,anon;
grant execute on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text,text) to authenticated;
 then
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
  select * into v_shipping from public.seller_store_shipping_settings where store_id=p_store_id;
  if found and v_shipping.enabled then
    if v_shipping.fee_currency<>v_currency then raise exception 'Shipping fee currency does not match the product currency' using errcode='22023';end if;
    if cardinality(v_shipping.allowed_countries)>0 and not (coalesce(p_shipping_snapshot->>'country_code','')=any(v_shipping.allowed_countries)) then
      raise exception 'This store does not ship to the selected country' using errcode='22023';end if;
    if v_shipping.free_shipping_threshold is null or v_subtotal<v_shipping.free_shipping_threshold then
      v_shipping_fee:=v_shipping.flat_fee;
    end if;
  end if;
  v_coupon_code:=nullif(upper(btrim(coalesce(p_coupon_code,''))),'');
  if v_coupon_code is not null then
    select * into v_coupon from public.seller_store_coupons c
      where c.store_id=p_store_id and c.code=v_coupon_code for update;
    if not found or not v_coupon.is_active then raise exception 'Coupon is invalid or inactive' using errcode='22023';end if;
    if v_coupon.currency<>v_currency then raise exception 'Coupon currency does not match this order' using errcode='22023';end if;
    if v_coupon.starts_at>pg_catalog.now() or (v_coupon.ends_at is not null and v_coupon.ends_at<=pg_catalog.now()) then
      raise exception 'Coupon is not currently valid' using errcode='22023';end if;
    if v_subtotal<v_coupon.minimum_subtotal then raise exception 'Order does not meet the coupon minimum' using errcode='22023';end if;
    if v_coupon.usage_limit is not null and
      (select count(*) from public.seller_store_coupon_redemptions r
       join public.seller_store_orders o on o.id=r.order_id
       where r.coupon_id=v_coupon.id and (o.status in('paid','processing','shipped','completed')
        or (o.status in('awaiting_payment','payment_review') and o.reservation_expires_at>pg_catalog.now())))>=v_coupon.usage_limit then
      raise exception 'Coupon usage limit has been reached' using errcode='22023';end if;
    if v_coupon.per_customer_limit is not null and
      (select count(*) from public.seller_store_coupon_redemptions r
       join public.seller_store_orders o on o.id=r.order_id
       where r.coupon_id=v_coupon.id and r.buyer_user_id=v_actor and
        (o.status in('paid','processing','shipped','completed')
         or (o.status in('awaiting_payment','payment_review') and o.reservation_expires_at>pg_catalog.now())))>=v_coupon.per_customer_limit then
      raise exception 'You have already used this coupon the maximum number of times' using errcode='22023';end if;
    if v_coupon.discount_type='percent' then
      v_discount:=round(v_subtotal*v_coupon.discount_value/100.0,2);
      if v_coupon.maximum_discount is not null then v_discount:=least(v_discount,v_coupon.maximum_discount);end if;
    else
      v_discount:=least(v_subtotal,v_coupon.discount_value);
    end if;
    v_discount:=least(v_subtotal, greatest(0,v_discount));
  end if;
  v_total:=v_subtotal+v_shipping_fee-v_discount;
  if v_total<=0 then raise exception 'Discounted order total must be greater than zero' using errcode='22023';end if;
  v_fee := round(v_total*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,shipping_total,shipping_fee,discount_total,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,coupon_code_snapshot,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_shipping_fee,v_shipping_fee,v_discount,v_total,
    'awaiting_payment','unpaid',p_payment_method,coalesce(p_shipping_snapshot,'{}'::jsonb),p_buyer_note,v_coupon_code,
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
  if v_coupon_code is not null then
    insert into public.seller_store_coupon_redemptions(store_id,coupon_id,order_id,buyer_user_id,currency,discount_amount)
    values(p_store_id,v_coupon.id,v_order_id,v_actor,v_currency,v_discount);
  end if;
  return pg_catalog.jsonb_build_object(
    'success',true,'order_id',v_order_id,'order_number',v_order_number,
    'currency',v_currency,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,
    'discount_total',v_discount,'coupon_code',v_coupon_code,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$$;


revoke all on function public.save_seller_store_coupon(uuid,uuid,text,text,numeric,text,numeric,numeric,integer,integer,timestamptz,timestamptz,boolean) from public,anon;
grant execute on function public.save_seller_store_coupon(uuid,uuid,text,text,numeric,text,numeric,numeric,integer,integer,timestamptz,timestamptz,boolean) to authenticated;
revoke all on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text,text) from public,anon;
grant execute on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text,text) to authenticated;
 then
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
  select * into v_shipping from public.seller_store_shipping_settings where store_id=p_store_id;
  if found and v_shipping.enabled then
    if v_shipping.fee_currency<>v_currency then raise exception 'Shipping fee currency does not match the product currency' using errcode='22023';end if;
    if cardinality(v_shipping.allowed_countries)>0 and not (coalesce(p_shipping_snapshot->>'country_code','')=any(v_shipping.allowed_countries)) then
      raise exception 'This store does not ship to the selected country' using errcode='22023';end if;
    if v_shipping.free_shipping_threshold is null or v_subtotal<v_shipping.free_shipping_threshold then
      v_shipping_fee:=v_shipping.flat_fee;
    end if;
  end if;
  v_coupon_code:=nullif(upper(btrim(coalesce(p_coupon_code,''))),'');
  if v_coupon_code is not null then
    select * into v_coupon from public.seller_store_coupons c
      where c.store_id=p_store_id and c.code=v_coupon_code for update;
    if not found or not v_coupon.is_active then raise exception 'Coupon is invalid or inactive' using errcode='22023';end if;
    if v_coupon.currency<>v_currency then raise exception 'Coupon currency does not match this order' using errcode='22023';end if;
    if v_coupon.starts_at>pg_catalog.now() or (v_coupon.ends_at is not null and v_coupon.ends_at<=pg_catalog.now()) then
      raise exception 'Coupon is not currently valid' using errcode='22023';end if;
    if v_subtotal<v_coupon.minimum_subtotal then raise exception 'Order does not meet the coupon minimum' using errcode='22023';end if;
    if v_coupon.usage_limit is not null and
      (select count(*) from public.seller_store_coupon_redemptions r
       join public.seller_store_orders o on o.id=r.order_id
       where r.coupon_id=v_coupon.id and (o.status in('paid','processing','shipped','completed')
        or (o.status in('awaiting_payment','payment_review') and o.reservation_expires_at>pg_catalog.now())))>=v_coupon.usage_limit then
      raise exception 'Coupon usage limit has been reached' using errcode='22023';end if;
    if v_coupon.per_customer_limit is not null and
      (select count(*) from public.seller_store_coupon_redemptions r
       join public.seller_store_orders o on o.id=r.order_id
       where r.coupon_id=v_coupon.id and r.buyer_user_id=v_actor and
        (o.status in('paid','processing','shipped','completed')
         or (o.status in('awaiting_payment','payment_review') and o.reservation_expires_at>pg_catalog.now())))>=v_coupon.per_customer_limit then
      raise exception 'You have already used this coupon the maximum number of times' using errcode='22023';end if;
    if v_coupon.discount_type='percent' then
      v_discount:=round(v_subtotal*v_coupon.discount_value/100.0,2);
      if v_coupon.maximum_discount is not null then v_discount:=least(v_discount,v_coupon.maximum_discount);end if;
    else
      v_discount:=least(v_subtotal,v_coupon.discount_value);
    end if;
    v_discount:=least(v_subtotal, greatest(0,v_discount));
  end if;
  v_total:=v_subtotal+v_shipping_fee-v_discount;
  if v_total<=0 then raise exception 'Discounted order total must be greater than zero' using errcode='22023';end if;
  v_fee := round(v_total*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,shipping_total,shipping_fee,discount_total,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,coupon_code_snapshot,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_shipping_fee,v_shipping_fee,v_discount,v_total,
    'awaiting_payment','unpaid',p_payment_method,coalesce(p_shipping_snapshot,'{}'::jsonb),p_buyer_note,v_coupon_code,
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
  if v_coupon_code is not null then
    insert into public.seller_store_coupon_redemptions(store_id,coupon_id,order_id,buyer_user_id,currency,discount_amount)
    values(p_store_id,v_coupon.id,v_order_id,v_actor,v_currency,v_discount);
  end if;
  return pg_catalog.jsonb_build_object(
    'success',true,'order_id',v_order_id,'order_number',v_order_number,
    'currency',v_currency,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,
    'discount_total',v_discount,'coupon_code',v_coupon_code,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$$;


revoke all on function public.save_seller_store_coupon(uuid,uuid,text,text,numeric,text,numeric,numeric,integer,integer,timestamptz,timestamptz,boolean) from public,anon;
grant execute on function public.save_seller_store_coupon(uuid,uuid,text,text,numeric,text,numeric,numeric,integer,integer,timestamptz,timestamptz,boolean) to authenticated;
revoke all on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text,text) from public,anon;
grant execute on function public.create_seller_store_order(uuid,jsonb,jsonb,text,text,text) to authenticated;
