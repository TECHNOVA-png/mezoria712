-- Atomic checkout: idempotency + stock reservation + order/payment creation.
-- This migration is intentionally forward-only; do not apply to production until
-- the feature branch has been tested against a disposable database.

alter table public.orders
  add column if not exists checkout_request_id uuid;

create unique index if not exists orders_checkout_request_id_uidx
  on public.orders (checkout_request_id)
  where checkout_request_id is not null;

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
  v_product_id uuid;
  v_quantity integer;
  v_unit_price numeric;
  v_line_total numeric;
  v_after integer;
  v_item_count integer;
  v_distinct_count integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role access required';
  end if;
  if p_checkout_request_id is null or p_user_id is null then
    raise exception 'Checkout request and customer are required';
  end if;
  if p_currency not in ('PKR', 'USD') or p_total is null or p_total < 0 then
    raise exception 'Invalid checkout total or currency';
  end if;
  if jsonb_typeof(p_order_items) <> 'array' then
    raise exception 'Checkout items must be an array';
  end if;
  v_item_count := jsonb_array_length(p_order_items);
  if v_item_count < 1 or v_item_count > 30 then
    raise exception 'Checkout must contain between 1 and 30 items';
  end if;
  select count(distinct (value->>'product_id')::uuid)
    into v_distinct_count
    from jsonb_array_elements(p_order_items);
  if v_distinct_count <> v_item_count then
    raise exception 'Checkout items must be normalized to one row per product';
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
    return jsonb_build_object(
      'success', true,
      'replayed', true,
      'order_id', v_existing.id,
      'total', v_existing.total,
      'currency', v_existing.currency,
      'payment_method', v_existing.payment_provider
    );
  end if;

  -- Lock every product in stable UUID order to prevent overselling and deadlocks.
  perform p.id
    from public.products p
    join (
      select (value->>'product_id')::uuid as product_id
      from jsonb_array_elements(p_order_items)
    ) requested on requested.product_id = p.id
    order by p.id
    for update of p;

  for v_item in select value from jsonb_array_elements(p_order_items)
  loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_quantity := (v_item->>'quantity')::integer;
    v_unit_price := (v_item->>'unit_price')::numeric;
    v_line_total := (v_item->>'line_total')::numeric;
    if v_quantity is null or v_quantity < 1 or v_quantity > 20
       or v_unit_price is null or v_unit_price < 0
       or v_line_total is null or v_line_total < 0 then
      raise exception 'Invalid quantity or price for a checkout item';
    end if;
    select * into v_product from public.products where id = v_product_id;
    if not found or v_product.status <> 'published' then
      raise exception 'A selected product is no longer available';
    end if;
    if v_product.product_type = 'physical'
       and v_product.track_inventory
       and v_product.stock_quantity < v_quantity then
      raise exception '% has only % unit(s) currently in stock',
        v_product.title, v_product.stock_quantity;
    end if;
  end loop;

  insert into public.orders (
    checkout_request_id, user_id, customer_email, customer_name, status,
    currency, subtotal, discount_total, total, payment_provider, metadata
  ) values (
    p_checkout_request_id, p_user_id, left(p_customer_email, 254),
    nullif(left(btrim(p_customer_name), 120), ''), 'pending',
    p_currency, p_total, 0, p_total, p_payment_provider,
    coalesce(p_metadata, '{}'::jsonb)
  ) returning * into v_order;

  for v_item in select value from jsonb_array_elements(p_order_items)
  loop
    v_product_id := (v_item->>'product_id')::uuid;
    v_quantity := (v_item->>'quantity')::integer;
    v_unit_price := (v_item->>'unit_price')::numeric;
    v_line_total := (v_item->>'line_total')::numeric;
    select * into v_product from public.products where id = v_product_id;

    insert into public.order_items (
      order_id, product_id, product_title, quantity, unit_price, line_total
    ) values (
      v_order.id, v_product.id, v_product.title, v_quantity, v_unit_price, v_line_total
    );

    if v_product.product_type = 'physical' and v_product.track_inventory then
      update public.products
        set stock_quantity = stock_quantity - v_quantity, updated_at = now()
        where id = v_product.id and stock_quantity >= v_quantity
        returning stock_quantity into v_after;
      if not found then
        raise exception '% stock changed during checkout; please try again', v_product.title;
      end if;
      insert into public.inventory_movements (
        product_id, quantity_change, previous_quantity, new_quantity,
        reason, note, order_id
      ) values (
        v_product.id, -v_quantity, v_after + v_quantity, v_after,
        'order_deduction', 'Stock reserved by checkout', v_order.id
      );
    end if;
  end loop;

  insert into public.payments (
    order_id, provider, status, amount, currency, event_type
  ) values (
    v_order.id, p_payment_provider, 'pending', p_total, p_currency, p_payment_event_type
  );

  return jsonb_build_object(
    'success', true,
    'replayed', false,
    'order_id', v_order.id,
    'total', v_order.total,
    'currency', v_order.currency,
    'payment_method', v_order.payment_provider
  );
end;
$$;

revoke all on function public.create_order_atomic(uuid, uuid, text, text, text, numeric, text, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.create_order_atomic(uuid, uuid, text, text, text, numeric, text, jsonb, jsonb, text) to service_role;
