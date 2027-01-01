-- Prevent paid-order inventory from being deducted twice when checkout already
-- reserved stock, and restore that reservation when a customer cancels an
-- unpaid order. This migration is intentionally branch-only until approved.

create or replace function public.deduct_inventory_on_paid_order()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  item record;
  v_product public.products%rowtype;
  v_variant public.product_variants%rowtype;
  v_before integer;
  v_after integer;
  v_quantity integer;
begin
  if new.status is distinct from old.status and new.status = 'paid' then
    for item in
      select oi.product_id, oi.variant_id, sum(oi.quantity)::integer as quantity
      from public.order_items oi
      join public.products pr on pr.id = oi.product_id
      where oi.order_id = new.id
        and pr.product_type = 'physical'
        and pr.track_inventory = true
      group by oi.product_id, oi.variant_id
      order by oi.product_id, oi.variant_id
    loop
      -- Checkout already deducted and recorded this exact product/variant.
      -- Payment approval must only finalize the order, never deduct it again.
      if exists (
        select 1
        from public.inventory_movements im
        where im.order_id = new.id
          and im.product_id = item.product_id
          and im.variant_id is not distinct from item.variant_id
          and im.reason = 'order_deduction'
          and im.quantity_change < 0
      ) then
        continue;
      end if;

      -- Preserve idempotency for legacy orders already processed by this trigger.
      if exists (
        select 1
        from public.inventory_movements im
        where im.order_id = new.id
          and im.product_id = item.product_id
          and im.variant_id is not distinct from item.variant_id
          and im.reason = 'sale'
      ) then
        continue;
      end if;

      v_quantity := item.quantity;
      if item.variant_id is not null then
        select * into v_variant
        from public.product_variants
        where id = item.variant_id and product_id = item.product_id
        for update;
        if not found then
          raise exception 'Order variant % no longer exists; payment finalization rolled back', item.variant_id;
        end if;
        v_before := v_variant.stock_quantity;
        if v_before < v_quantity then
          raise exception 'Insufficient variant stock for product %. Available %, required %.', item.product_id, v_before, v_quantity;
        end if;
        update public.product_variants
          set stock_quantity = v_before - v_quantity, updated_at = pg_catalog.now()
          where id = item.variant_id and product_id = item.product_id
          returning stock_quantity into v_after;
      else
        select * into v_product
        from public.products
        where id = item.product_id
        for update;
        if not found then
          raise exception 'Order product % no longer exists; payment finalization rolled back', item.product_id;
        end if;
        v_before := v_product.stock_quantity;
        if v_before < v_quantity then
          raise exception 'Insufficient stock for product %. Available %, required %.', v_product.title, v_before, v_quantity;
        end if;
        update public.products
          set stock_quantity = v_before - v_quantity, updated_at = pg_catalog.now()
          where id = item.product_id
          returning stock_quantity into v_after;
      end if;

      insert into public.inventory_movements (
        product_id, variant_id, quantity_change, previous_quantity,
        new_quantity, reason, note, order_id, changed_by
      ) values (
        item.product_id, item.variant_id, -v_quantity, v_before,
        v_after, 'sale', 'Fallback deduction on payment finalization (no checkout reservation found)', new.id, null
      );
    end loop;
  end if;
  return new;
end;
$function$;

create or replace function public.cancel_unpaid_customer_order(
  p_order_id uuid,
  p_reason text default 'Customer requested cancellation'
)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_user uuid := auth.uid();
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
  v_movement record;
  v_added integer;
  v_before integer;
  v_after integer;
  v_now timestamptz := pg_catalog.now();
  v_reason text := left(btrim(coalesce(p_reason, 'Customer requested cancellation')), 500);
begin
  if v_user is null then
    raise exception 'Sign in is required';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id and user_id = v_user
  for update;
  if not found then
    raise exception 'Order not found';
  end if;
  if v_order.status <> 'pending' then
    raise exception 'Only unpaid pending orders can be cancelled from your account';
  end if;
  if v_order.fulfilment_status not in ('unfulfilled', 'pending') then
    raise exception 'This order has entered fulfilment and cannot be cancelled here';
  end if;

  select * into v_payment
  from public.payments
  where order_id = p_order_id
  for update;
  if not found or v_payment.status <> 'pending' then
    raise exception 'Payment has been submitted or processed. Contact support for help';
  end if;

  -- The order row is locked above; the release timestamp makes this idempotent.
  if v_order.inventory_reservation_released_at is null then
    for v_movement in
      select product_id, variant_id, quantity_change
      from public.inventory_movements
      where order_id = p_order_id
        and reason = 'order_deduction'
        and quantity_change < 0
      order by product_id, variant_id
    loop
      v_added := -v_movement.quantity_change;
      if v_movement.variant_id is not null then
        select stock_quantity into v_before
        from public.product_variants
        where id = v_movement.variant_id and product_id = v_movement.product_id
        for update;
        if not found then
          raise exception 'Could not restore reserved variant stock for order %', p_order_id;
        end if;
        update public.product_variants
          set stock_quantity = stock_quantity + v_added, updated_at = pg_catalog.now()
          where id = v_movement.variant_id and product_id = v_movement.product_id
          returning stock_quantity into v_after;
      else
        select stock_quantity into v_before
        from public.products
        where id = v_movement.product_id
        for update;
        if not found then
          raise exception 'Could not restore reserved product stock for order %', p_order_id;
        end if;
        update public.products
          set stock_quantity = stock_quantity + v_added, updated_at = pg_catalog.now()
          where id = v_movement.product_id
          returning stock_quantity into v_after;
      end if;

      insert into public.inventory_movements (
        product_id, variant_id, quantity_change, previous_quantity,
        new_quantity, reason, note, order_id, changed_by
      ) values (
        v_movement.product_id, v_movement.variant_id, v_added,
        v_before, v_after, 'return_restock',
        left('Released customer-cancelled checkout reservation: ' || v_reason, 1000),
        p_order_id, v_user
      );
    end loop;
  end if;

  update public.orders
  set status = 'cancelled',
      inventory_reservation_released_at = coalesce(inventory_reservation_released_at, v_now),
      inventory_reserved_until = null,
      metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
        'customer_cancelled_at', v_now,
        'customer_cancellation_reason', v_reason,
        'inventory_released', true
      ),
      updated_at = v_now
  where id = p_order_id;

  update public.payments
  set status = 'cancelled',
      raw_event = coalesce(raw_event, '{}'::jsonb) || jsonb_build_object(
        'cancelled_by_customer', v_user,
        'cancelled_at', v_now
      )
  where id = v_payment.id and status = 'pending';

  return jsonb_build_object(
    'success', true,
    'order_id', p_order_id,
    'status', 'cancelled',
    'inventory_released', true,
    'cancelled_at', v_now
  );
end;
$function$;

revoke all on function public.cancel_unpaid_customer_order(uuid, text) from public, anon;
grant execute on function public.cancel_unpaid_customer_order(uuid, text) to authenticated;


-- Do not approve a payment after its checkout stock reservation was released
-- or its reservation window elapsed. This prevents selling stock that has
-- already been returned to the available inventory pool.
create or replace function public.finalize_order_payment(
  p_order_id uuid,
  p_expected_order_status text,
  p_expected_payment_status text,
  p_reference text,
  p_verified_by uuid,
  p_metadata jsonb,
  p_payment_event jsonb,
  p_is_cod boolean default false
)
returns jsonb
language plpgsql
set search_path to ''
as $function$
declare
  v_order_id uuid;
  v_payment_id uuid;
  v_now timestamptz := pg_catalog.now();
  v_count integer;
  v_order public.orders%rowtype;
begin
  if p_reference is null or length(btrim(p_reference)) < 4 or length(btrim(p_reference)) > 120 then
    raise exception 'A valid payment collection reference is required';
  end if;
  if p_is_cod and p_expected_payment_status <> 'pending' then
    raise exception 'COD payment must still be pending';
  end if;
  if not p_is_cod and p_expected_payment_status <> 'proof_submitted' then
    raise exception 'A submitted payment proof is required';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id and status = p_expected_order_status
  for update;
  if not found then
    raise exception 'Order status changed. Refresh and review the order again';
  end if;
  if p_expected_order_status not in ('pending', 'awaiting_payment') then
    raise exception 'Order is not in a payable state';
  end if;

  if v_order.inventory_reservation_released_at is not null then
    raise exception 'This order reservation has already been released; payment cannot be approved';
  end if;
  if v_order.inventory_reserved_until is not null and v_order.inventory_reserved_until <= v_now and p_expected_payment_status <> 'proof_submitted' then
    raise exception 'This order reservation has expired; payment cannot be approved';
  end if;

  if p_is_cod and p_expected_payment_status <> 'pending' then
    raise exception 'COD payment must still be pending';
  end if;
  if p_is_cod then
    if coalesce(v_order.metadata->>'payment_method', '') <> 'cod'
       or coalesce(v_order.metadata->>'country_code', '') <> 'PK' then
      raise exception 'COD is only valid for Pakistan orders marked for cash on delivery';
    end if;
    if v_order.fulfilment_status <> 'delivered' then
      raise exception 'COD can only be reconciled after the order is marked delivered';
    end if;
    if not exists (
      select 1 from public.order_items oi
      join public.products pr on pr.id = oi.product_id
      where oi.order_id = p_order_id
    ) then
      raise exception 'COD order must contain physical products';
    end if;
    if exists (
      select 1 from public.order_items oi
      left join public.products pr on pr.id = oi.product_id
      where oi.order_id = p_order_id and (pr.id is null or pr.product_type <> 'physical')
    ) then
      raise exception 'COD is only valid for physical-product-only orders';
    end if;
  end if;

  update public.orders
  set status = 'paid',
      paid_at = v_now,
      metadata = coalesce(metadata, '{}'::jsonb) || coalesce(p_metadata, '{}'::jsonb)
  where id = p_order_id and status = p_expected_order_status
  returning id into v_order_id;
  if v_order_id is null then
    raise exception 'Order status changed. Refresh and review the order again';
  end if;

  update public.payments
  set status = 'approved',
      provider_payment_id = btrim(p_reference),
      raw_event = coalesce(p_payment_event, '{}'::jsonb)
        || jsonb_build_object('verified_by', p_verified_by, 'verified_at', v_now)
  where order_id = p_order_id and status = p_expected_payment_status
  returning id into v_payment_id;
  get diagnostics v_count = row_count;
  if v_count <> 1 or v_payment_id is null then
    raise exception 'Payment status changed or payment record is missing; order approval rolled back';
  end if;

  return jsonb_build_object(
    'success', true,
    'order_id', v_order_id,
    'payment_id', v_payment_id,
    'status', 'paid',
    'paid_at', v_now
  );
end;
$function$;
