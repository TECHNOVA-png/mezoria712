-- Variant-aware checkout and inventory reservation for MÉZORIA-owned shop products.
-- Safe forward migration: does not alter seller-store inventory.

alter table public.order_items
  add column if not exists variant_id uuid references public.product_variants(id) on delete set null,
  add column if not exists variant_size text,
  add column if not exists variant_color text,
  add column if not exists variant_sku text,
  add column if not exists variant_label text;

alter table public.inventory_movements
  add column if not exists variant_id uuid references public.product_variants(id) on delete set null;

create index if not exists inventory_movements_variant_order_idx
  on public.inventory_movements (variant_id, order_id)
  where variant_id is not null;

create or replace function public.release_order_inventory_reservation(
  p_order_id uuid,
  p_reason text default 'checkout_expired'
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_movement record;
  v_added integer;
  v_after integer;
  v_variant_after integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role access required';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.inventory_reservation_released_at is not null then return false; end if;

  for v_movement in
    select product_id, variant_id, quantity_change
    from public.inventory_movements
    where order_id = p_order_id
      and reason = 'order_deduction'
      and quantity_change < 0
    order by product_id
  loop
    v_added := -v_movement.quantity_change;
    if v_movement.variant_id is not null then
      update public.product_variants
        set stock_quantity = stock_quantity + v_added, updated_at = now()
        where id = v_movement.variant_id and product_id = v_movement.product_id
        returning stock_quantity into v_variant_after;
      if not found then raise exception 'Could not restore reserved hoodie variant stock'; end if;
      v_after := v_variant_after;
    else
      update public.products
        set stock_quantity = stock_quantity + v_added, updated_at = now()
        where id = v_movement.product_id
        returning stock_quantity into v_after;
      if not found then raise exception 'Could not restore reserved product stock'; end if;
    end if;
    insert into public.inventory_movements (
      product_id, variant_id, quantity_change, previous_quantity, new_quantity,
      reason, note, order_id
    ) values (
      v_movement.product_id, v_movement.variant_id, v_added, v_after - v_added, v_after,
      'return_restock', left('Released checkout stock: ' || coalesce(p_reason, 'admin_action'), 1000), p_order_id
    );
  end loop;

  update public.orders
    set inventory_reservation_released_at = now(),
        inventory_reserved_until = null,
        updated_at = now()
    where id = p_order_id;
  return true;
end;
$$;


revoke all on function public.release_order_inventory_reservation(uuid, text) from public, anon, authenticated;
grant execute on function public.release_order_inventory_reservation(uuid, text) to service_role;

create or replace function public.create_order_atomic(
  p_checkout_request_id uuid,
  p_user_id uuid,
  p_customer_email text,
  p_customer_name text,
  p_currency text,
  p_total numeric,
  p_payment_provider text,
  p_metadata jsonb,
  p_order_items jsonb,
  p_payment_event_type text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing public.orders%rowtype;
  v_order public.orders%rowtype;
  v_item jsonb;
  v_product public.products%rowtype;
  v_variant public.product_variants%rowtype;
  v_product_id uuid;
  v_variant_id uuid;
  v_quantity integer;
  v_unit_price numeric;
  v_line_total numeric;
  v_after integer;
  v_expected_price numeric;
  v_exchange_rate numeric;
  v_item_count integer;
  v_distinct_count integer;
  v_variant_after integer;
  v_order_total numeric;
  v_shipping_amount numeric := 0;
  v_delivery_fee numeric;
  v_free_delivery_limit integer := 500;
  v_qualifying_orders bigint := 0;
  v_has_physical boolean := false;
  v_shipping_settings jsonb := '{}'::jsonb;
  v_order_metadata jsonb;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role access required';
  end if;
  perform public.expire_checkout_inventory_reservations();
  if p_checkout_request_id is null or p_user_id is null then
    raise exception 'Checkout request and customer are required';
  end if;
  if p_currency is null or p_currency not in ('PKR', 'USD') or p_total is null or p_total < 0 then
    raise exception 'Invalid checkout total or currency';
  end if;
  v_exchange_rate := nullif(p_metadata->>'exchange_rate', '')::numeric;
  if v_exchange_rate is null or v_exchange_rate < 1 then
    raise exception 'A valid exchange rate is required';
  end if;
  if p_order_items is null or jsonb_typeof(p_order_items) is distinct from 'array' then
    raise exception 'Checkout items must be an array';
  end if;
  v_item_count := jsonb_array_length(p_order_items);
  if v_item_count < 1 or v_item_count > 30 then
    raise exception 'Checkout must contain between 1 and 30 items';
  end if;
  select count(distinct ((value->>'product_id') || ':' || coalesce(value->>'variant_id', 'base')))
    into v_distinct_count
    from jsonb_array_elements(p_order_items);
  if v_distinct_count <> v_item_count then
    raise exception 'Checkout items must be normalized to one row per product variant';
  end if;
  select round(sum((value->>'line_total')::numeric), 2)
    into v_line_total
    from jsonb_array_elements(p_order_items);
  if v_line_total is null or v_line_total <> round(p_total, 2) then
    raise exception 'Order total does not match checkout items';
  end if;

  -- Serialize retries using the same request key before checking for an order.
  perform pg_advisory_xact_lock(hashtextextended(p_checkout_request_id::text, 0));
  select * into v_existing
    from public.orders
    where checkout_request_id = p_checkout_request_id;
  if found then
    if v_existing.user_id <> p_user_id then
      raise exception 'Checkout request key belongs to another customer';
    end if;
    if v_existing.status = 'failed' or v_existing.inventory_reservation_released_at is not null then
      raise exception 'This checkout reservation has expired. Start a new checkout';
    end if;
    return jsonb_build_object(
      'success', true,
      'replayed', true,
      'order_id', v_existing.id,
      'total', v_existing.total,
      'shipping_amount', coalesce(nullif(v_existing.metadata->>'shipping_amount','')::numeric, 0),
      'currency', v_existing.currency,
      'payment_method', v_existing.payment_provider
    );
  end if;

  -- Lock products and their selected variants in stable order to prevent overselling and deadlocks.
  perform p.id
    from public.products p
    join (
      select (value->>'product_id')::uuid as product_id
      from jsonb_array_elements(p_order_items)
    ) requested on requested.product_id = p.id
    order by p.id
    for update of p;

  perform pv.id
    from public.product_variants pv
    join (select distinct (value->>'variant_id')::uuid as variant_id from jsonb_array_elements(p_order_items) where nullif(value->>'variant_id','') is not null) requested
      on requested.variant_id = pv.id
    order by pv.id
    for update of pv;

  for v_item in select value from jsonb_array_elements(p_order_items)
  loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_variant_id := nullif(v_item->>'variant_id','')::uuid;
    v_quantity := (v_item->>'quantity')::integer;
    v_unit_price := (v_item->>'unit_price')::numeric;
    v_line_total := (v_item->>'line_total')::numeric;
    if v_quantity is null or v_quantity < 1 or v_quantity > 20
       or v_unit_price is null or v_unit_price < 0
       or v_line_total is null or v_line_total < 0
       or round(v_unit_price * v_quantity, 2) <> round(v_line_total, 2) then
      raise exception 'Invalid quantity or price for a checkout item';
    end if;
    select * into v_product from public.products where id = v_product_id;
    if not found or v_product.status <> 'published' then
      raise exception 'A selected product is no longer available';
    end if;
    if v_product.currency not in ('PKR', 'USD') then
      raise exception 'Product currency is not supported';
    end if;
    if v_variant_id is not null then
      select * into v_variant from public.product_variants where id = v_variant_id and product_id = v_product.id;
      if not found or v_product.product_type <> 'physical' or v_variant.is_active is not true then
        raise exception 'The selected hoodie size or colour is no longer available';
      end if;
      if v_variant.stock_quantity < v_quantity then
        raise exception '% / % has only % unit(s) currently in stock', v_variant.size, v_variant.color, v_variant.stock_quantity;
      end if;
    else
      v_variant := null;
    end if;
    v_expected_price := coalesce(v_variant.price, v_product.sale_price, v_product.price, 0);
    if p_currency = 'PKR' and v_product.currency = 'USD' then
      v_expected_price := v_expected_price * v_exchange_rate;
    elsif p_currency = 'USD' and v_product.currency = 'PKR' then
      v_expected_price := v_expected_price / v_exchange_rate;
    end if;
    if round(v_expected_price, 2) <> round(v_unit_price, 2) then
      raise exception 'A product price changed during checkout. Refresh your cart and try again';
    end if;
    if v_variant_id is null and v_product.product_type = 'physical'
       and v_product.track_inventory
       and v_product.stock_quantity < v_quantity then
      raise exception '% has only % unit(s) currently in stock',
        v_product.title, v_product.stock_quantity;
    end if;
  end loop;

  -- Determine whether this order needs physical delivery. Hoodie promotion
  -- claims are serialized so two simultaneous checkouts cannot both take slot 500.
  select exists (
    select 1 from public.products p
    join (select distinct (value->>'product_id')::uuid as product_id
          from jsonb_array_elements(p_order_items)) requested on requested.product_id = p.id
    where p.product_type = 'physical'
  ) into v_has_physical;

  if v_has_physical then
    if p_currency <> 'PKR' then
      raise exception 'Physical hoodie orders must be charged in PKR';
    end if;
    perform pg_advisory_xact_lock(hashtextextended('mezoria:hoodie-delivery-promotion', 0));
    select coalesce(value, '{}'::jsonb) into v_shipping_settings
      from public.site_settings where key = 'shipping_settings';
    v_free_delivery_limit := coalesce(nullif(v_shipping_settings->>'free_delivery_order_limit','')::integer, 500);
    v_delivery_fee := nullif(v_shipping_settings->>'delivery_fee_pkr','')::numeric;
    if v_free_delivery_limit < 0 or (v_delivery_fee is not null and v_delivery_fee < 0) then
      raise exception 'Shipping settings are invalid';
    end if;
    select count(*) into v_qualifying_orders
      from public.orders o
      where jsonb_typeof(o.metadata->'customer_details') = 'object'
        and o.status not in ('cancelled', 'failed', 'rejected');
    if v_qualifying_orders >= v_free_delivery_limit then
      if v_delivery_fee is null then
        raise exception 'Please contact MÉZORIA: standard delivery pricing is being configured.';
      end if;
      v_shipping_amount := round(v_delivery_fee, 2);
    end if;
  end if;

  v_order_total := round(p_total + v_shipping_amount, 2);
  v_order_metadata := coalesce(p_metadata, '{}'::jsonb);
  if v_has_physical then
    v_order_metadata := v_order_metadata
      || jsonb_build_object(
        'customer_details',
        coalesce(v_order_metadata->'customer_details', '{}'::jsonb)
          || jsonb_build_object('shipping_method', 'standard', 'shipping_amount', v_shipping_amount),
        'shipping_amount', v_shipping_amount,
        'shipping_promotion_applied', v_shipping_amount = 0,
        'shipping_promotion_order_limit', v_free_delivery_limit
      );
  end if;

  insert into public.orders (
    checkout_request_id, user_id, customer_email, customer_name, status,
    currency, subtotal, discount_total, total, payment_provider, metadata,
    inventory_reserved_until
  ) values (
    p_checkout_request_id, p_user_id, left(p_customer_email, 254),
    nullif(left(btrim(p_customer_name), 120), ''), 'pending',
    p_currency, p_total, 0, v_order_total, p_payment_provider,
    v_order_metadata,
    case when p_payment_provider = 'cod' then now() + interval '72 hours' else now() + interval '30 minutes' end
  ) returning * into v_order;

  for v_item in select value from jsonb_array_elements(p_order_items)
  loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_variant_id := nullif(v_item->>'variant_id','')::uuid;
    v_quantity := (v_item->>'quantity')::integer;
    v_unit_price := (v_item->>'unit_price')::numeric;
    v_line_total := (v_item->>'line_total')::numeric;
    select * into v_product from public.products where id = v_product_id;
    if v_variant_id is not null then
      select * into v_variant from public.product_variants where id = v_variant_id and product_id = v_product.id;
      if not found or v_product.product_type <> 'physical' or v_variant.is_active is not true then
        raise exception 'The selected hoodie size or colour is no longer available';
      end if;
    else
      v_variant := null;
    end if;

    insert into public.order_items (
      order_id, product_id, variant_id, variant_size, variant_color, variant_sku, variant_label,
      product_title, quantity, unit_price, line_total
    ) values (
      v_order.id, v_product.id, v_variant_id,
      case when v_variant_id is not null then v_variant.size else null end,
      case when v_variant_id is not null then v_variant.color else null end,
      case when v_variant_id is not null then v_variant.sku else null end,
      case when v_variant_id is not null then concat_ws(' / ', v_variant.size, v_variant.color) else null end,
      v_product.title, v_quantity, v_unit_price, v_line_total
    );

    if v_variant_id is not null then
      update public.product_variants
        set stock_quantity = stock_quantity - v_quantity, updated_at = now()
        where id = v_variant_id and product_id = v_product.id and is_active = true and stock_quantity >= v_quantity
        returning stock_quantity into v_variant_after;
      if not found then raise exception '% / % stock changed during checkout; please try again', v_variant.size, v_variant.color; end if;
      insert into public.inventory_movements (
        product_id, variant_id, quantity_change, previous_quantity, new_quantity,
        reason, note, order_id
      ) values (
        v_product.id, v_variant_id, -v_quantity, v_variant_after + v_quantity, v_variant_after,
        'order_deduction', 'Hoodie variant stock reserved by checkout', v_order.id
      );
    elsif v_product.product_type = 'physical' and v_product.track_inventory then
      update public.products
        set stock_quantity = stock_quantity - v_quantity, updated_at = now()
        where id = v_product.id and stock_quantity >= v_quantity
        returning stock_quantity into v_after;
      if not found then raise exception '% stock changed during checkout; please try again', v_product.title; end if;
      insert into public.inventory_movements (
        product_id, variant_id, quantity_change, previous_quantity, new_quantity,
        reason, note, order_id
      ) values (
        v_product.id, null, -v_quantity, v_after + v_quantity, v_after,
        'order_deduction', 'Stock reserved by checkout', v_order.id
      );
    end if;
  end loop;

  insert into public.payments (
    order_id, provider, status, amount, currency, event_type
  ) values (
    v_order.id, p_payment_provider, 'pending', v_order_total, p_currency, p_payment_event_type
  );

  return jsonb_build_object(
    'success', true,
    'replayed', false,
    'order_id', v_order.id,
    'total', v_order.total,
    'shipping_amount', v_shipping_amount,
    'currency', v_order.currency,
    'payment_method', v_order.payment_provider
  );
end;
$$;


revoke all on function public.create_order_atomic(uuid, uuid, text, text, text, numeric, text, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.create_order_atomic(uuid, uuid, text, text, text, numeric, text, jsonb, jsonb, text) to service_role;
