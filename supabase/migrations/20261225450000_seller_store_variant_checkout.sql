-- Seller marketplace SKU selection and independent stock reservation at checkout.
alter table public.seller_store_order_items
 add column if not exists variant_id uuid references public.seller_store_product_variants(id) on delete set null,
 add column if not exists variant_snapshot jsonb
  check(variant_snapshot is null or pg_catalog.octet_length(variant_snapshot::text)<=4096);
alter table public.seller_store_inventory_reservations
 add column if not exists variant_id uuid references public.seller_store_product_variants(id) on delete set null;
alter table public.seller_store_inventory_reservations
 drop constraint if exists seller_store_inventory_reservations_product_id_order_id_key;
create unique index if not exists seller_store_inventory_reservations_product_variant_order_uidx
 on public.seller_store_inventory_reservations(product_id,(coalesce(variant_id,'00000000-0000-0000-0000-000000000000'::uuid)),order_id);
create index if not exists seller_store_inventory_reservations_variant_active_idx
 on public.seller_store_inventory_reservations(variant_id,status,expires_at) where variant_id is not null;
create index if not exists seller_store_order_items_variant_idx
 on public.seller_store_order_items(variant_id) where variant_id is not null;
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
  v_variant public.seller_store_product_variants%rowtype;
  v_variant_id uuid;
  v_variant_count integer;
  v_variant_snapshot jsonb;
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
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_items) x(value) group by x.value->>'product_id',coalesce(x.value->>'variant_id','') having count(*) > 1) then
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
    v_variant_id:=nullif(v_item->>'variant_id','')::uuid;
    select count(*) into v_variant_count from public.seller_store_product_variants v
      where v.store_id=p_store_id and v.product_id=v_product.id and v.status='published';
    if v_variant_count>0 and v_variant_id is null then raise exception 'Select a size or colour option for %',v_product.published_data->>'title' using errcode='22023';end if;
    if v_variant_id is not null then
      select * into v_variant from public.seller_store_product_variants v
       where v.id=v_variant_id and v.store_id=p_store_id and v.product_id=v_product.id and v.status='published' for update;
      if not found then raise exception 'Selected product option is unavailable' using errcode='P0002';end if;
      v_price:=coalesce(v_variant.price_override,v_price);
      select coalesce(sum(r.quantity),0)::integer into v_reserved from public.seller_store_inventory_reservations r
       where r.product_id=v_product.id and r.variant_id=v_variant_id
        and (r.status='committed' or (r.status='reserved' and r.expires_at>pg_catalog.now()));
      v_available:=v_variant.inventory-v_reserved;
      if v_qty>v_available then raise exception 'Not enough stock for selected option %',v_variant.sku using errcode='23514';end if;
    else
      if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
       if coalesce(v_product.published_data->>'inventory','') !~ '^(0|[1-9][0-9]{0,8})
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
    v_variant_id:=nullif(v_item->>'variant_id','')::uuid;
    v_variant_snapshot:=null;
    if v_variant_id is not null then
      select * into v_variant from public.seller_store_product_variants v
       where v.id=v_variant_id and v.store_id=p_store_id and v.product_id=v_product.id and v.status='published' for update;
      if not found then raise exception 'Selected product option is no longer available' using errcode='P0002';end if;
      v_price:=coalesce(v_variant.price_override,v_price);
      v_variant_snapshot:=pg_catalog.jsonb_build_object('id',v_variant.id,'sku',v_variant.sku,'options',v_variant.option_values,'price_override',v_variant.price_override);
    end if;
    insert into public.seller_store_order_items(
      order_id,store_id,product_id,variant_id,product_snapshot,variant_snapshot,quantity,unit_price,line_total
    ) values(v_order_id,p_store_id,v_product.id,v_variant_id,v_product.published_data,v_variant_snapshot,v_qty,v_price,v_price*v_qty);
    if v_variant_id is not null then
      insert into public.seller_store_inventory_reservations(store_id,product_id,variant_id,order_id,quantity,expires_at)
      values(p_store_id,v_product.id,v_variant_id,v_order_id,v_qty,v_expires);
    elsif v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      insert into public.seller_store_inventory_reservations(store_id,product_id,order_id,quantity,expires_at)
      values(p_store_id,v_product.id,v_order_id,v_qty,v_expires);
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

 then raise exception 'Product inventory is invalid' using errcode='22023';end if;
       v_inventory:=(v_product.published_data->>'inventory')::integer;
       select coalesce(sum(r.quantity),0)::integer into v_reserved from public.seller_store_inventory_reservations r
        where r.product_id=v_product.id and r.variant_id is null
         and (r.status='committed' or (r.status='reserved' and r.expires_at>pg_catalog.now()));
       v_available:=v_inventory-v_reserved;
       if v_qty>v_available then raise exception 'Not enough inventory for %',v_product.published_data->>'title' using errcode='23514';end if;
      else v_inventory:=null;end if;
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

