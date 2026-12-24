-- Atomic checkout: idempotency + stock reservation + order/payment creation.
-- This migration is intentionally forward-only; do not apply to production until
-- the feature branch has been tested against a disposable database.

alter table public.orders
  add column if not exists checkout_request_id uuid;

create unique index if not exists orders_checkout_request_id_uidx
  on public.orders (checkout_request_id)
  where checkout_request_id is not null;

alter table public.orders
  add column if not exists inventory_reserved_until timestamptz,
  add column if not exists inventory_reservation_released_at timestamptz;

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
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role access required';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.inventory_reservation_released_at is not null then return false; end if;

  for v_movement in
    select product_id, quantity_change
    from public.inventory_movements
    where order_id = p_order_id
      and reason = 'order_deduction'
      and quantity_change < 0
    order by product_id
  loop
    v_added := -v_movement.quantity_change;
    update public.products
      set stock_quantity = stock_quantity + v_added, updated_at = now()
      where id = v_movement.product_id
      returning stock_quantity into v_after;
    if not found then raise exception 'Could not restore reserved product stock'; end if;
    insert into public.inventory_movements (
      product_id, quantity_change, previous_quantity, new_quantity,
      reason, note, order_id
    ) values (
      v_movement.product_id, v_added, v_after - v_added, v_after,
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

create or replace function public.expire_checkout_inventory_reservations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_count integer := 0;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role access required';
  end if;
  for v_order_id in
    select o.id
    from public.orders o
    where o.status in ('pending', 'awaiting_payment')
      and o.fulfilment_status = 'unfulfilled'
      and o.inventory_reservation_released_at is null
      and o.inventory_reserved_until is not null
      and o.inventory_reserved_until <= now()
      and not exists (
        select 1 from public.payments p
        where p.order_id = o.id and p.status = 'proof_submitted'
      )
    order by o.inventory_reserved_until, o.id
    for update of o skip locked
  loop
    perform public.release_order_inventory_reservation(v_order_id, 'checkout_expired');
    update public.orders
      set status = 'failed',
          metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('checkout_expired_at', now())
      where id = v_order_id and status in ('pending', 'awaiting_payment');
    update public.payments
      set status = 'expired'
      where order_id = v_order_id and status = 'pending';
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.expire_checkout_inventory_reservations() from public, anon, authenticated;
grant execute on function public.expire_checkout_inventory_reservations() to service_role;

create or replace function public.reject_order_and_release_inventory(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
  v_released boolean := false;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role access required';
  end if;
  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_order.status not in ('pending', 'awaiting_payment') then
    raise exception 'Order is already finalized';
  end if;
  select * into v_payment from public.payments where order_id = p_order_id for update;
  if not found or v_payment.status not in ('pending', 'proof_submitted') then
    raise exception 'Payment is not eligible for rejection';
  end if;
  v_released := public.release_order_inventory_reservation(p_order_id, 'admin_rejected');
  update public.orders
    set status = 'failed',
        metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('rejected_at', now()),
        updated_at = now()
    where id = p_order_id;
  update public.payments set status = 'rejected' where id = v_payment.id;
  return jsonb_build_object('success', true, 'status', 'failed', 'inventory_released', v_released);
end;
$$;

revoke all on function public.reject_order_and_release_inventory(uuid) from public, anon, authenticated;
grant execute on function public.reject_order_and_release_inventory(uuid) to service_role;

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
  v_expected_price numeric;
  v_exchange_rate numeric;
  v_item_count integer;
  v_distinct_count integer;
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
  select count(distinct (value->>'product_id')::uuid)
    into v_distinct_count
    from jsonb_array_elements(p_order_items);
  if v_distinct_count <> v_item_count then
    raise exception 'Checkout items must be normalized to one row per product';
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
    v_expected_price := coalesce(v_product.sale_price, v_product.price, 0);
    if p_currency = 'PKR' and v_product.currency = 'USD' then
      v_expected_price := v_expected_price * v_exchange_rate;
    elsif p_currency = 'USD' and v_product.currency = 'PKR' then
      v_expected_price := v_expected_price / v_exchange_rate;
    end if;
    if round(v_expected_price, 2) <> round(v_unit_price, 2) then
      raise exception 'A product price changed during checkout. Refresh your cart and try again';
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
    currency, subtotal, discount_total, total, payment_provider, metadata,
    inventory_reserved_until
  ) values (
    p_checkout_request_id, p_user_id, left(p_customer_email, 254),
    nullif(left(btrim(p_customer_name), 120), ''), 'pending',
    p_currency, p_total, 0, p_total, p_payment_provider,
    coalesce(p_metadata, '{}'::jsonb),
    case when p_payment_provider = 'cod' then now() + interval '72 hours' else now() + interval '30 minutes' end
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
