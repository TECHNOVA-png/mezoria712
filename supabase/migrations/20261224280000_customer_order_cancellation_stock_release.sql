-- Customer cancellation must release reserved stock in the same transaction as order/payment state.
-- This migration follows atomic checkout and hoodie variant migrations.

create or replace function public.cancel_unpaid_customer_order(
  p_order_id uuid,
  p_reason text default 'Customer requested cancellation'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
  v_movement record;
  v_added integer;
  v_after integer;
  v_now timestamptz := now();
  v_reason text := left(btrim(coalesce(p_reason, 'Customer requested cancellation')), 500);
  v_released boolean := false;
begin
  if v_user is null then
    raise exception 'Sign in is required' using errcode = '28000';
  end if;
  if p_order_id is null then
    raise exception 'Order ID is required' using errcode = '22023';
  end if;

  -- Lock order first, matching payment finalization/rejection lock order.
  select * into v_order
  from public.orders
  where id = p_order_id and user_id = v_user
  for update;

  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  -- Safe retry after a successful cancellation.
  if v_order.status = 'cancelled' then
    return jsonb_build_object('success', true, 'order_id', p_order_id, 'status', 'cancelled', 'already_cancelled', true);
  end if;

  if v_order.status <> 'pending' then
    raise exception 'Only unpaid pending orders can be cancelled from your account' using errcode = '55000';
  end if;
  if v_order.fulfilment_status <> 'unfulfilled' then
    raise exception 'This order has entered fulfilment and cannot be cancelled here' using errcode = '55000';
  end if;

  select * into v_payment
  from public.payments
  where order_id = p_order_id
  for update;

  if not found or v_payment.status <> 'pending' then
    raise exception 'Payment has been submitted or processed. Contact support for help' using errcode = '55000';
  end if;

  -- A reservation may already have been released by expiry. Otherwise restore
  -- every recorded deduction, including size/colour variant stock, exactly once.
  if v_order.inventory_reservation_released_at is null then
    for v_movement in
      select product_id, variant_id, quantity_change
      from public.inventory_movements
      where order_id = p_order_id
        and reason = 'order_deduction'
        and quantity_change < 0
      order by product_id, variant_id
      for update
    loop
      v_added := -v_movement.quantity_change;

      if v_movement.variant_id is not null then
        update public.product_variants
        set stock_quantity = stock_quantity + v_added,
            updated_at = v_now
        where id = v_movement.variant_id
          and product_id = v_movement.product_id
        returning stock_quantity into v_after;
      else
        update public.products
        set stock_quantity = stock_quantity + v_added,
            updated_at = v_now
        where id = v_movement.product_id
        returning stock_quantity into v_after;
      end if;

      if not found then
        raise exception 'Could not restore reserved stock for this order' using errcode = '55000';
      end if;

      insert into public.inventory_movements (
        product_id, variant_id, quantity_change, previous_quantity, new_quantity,
        reason, note, order_id, changed_by
      ) values (
        v_movement.product_id, v_movement.variant_id, v_added, v_after - v_added, v_after,
        'return_restock', left('Customer cancelled unpaid order: ' || v_reason, 1000),
        p_order_id, v_user
      );
    end loop;

    update public.orders
    set inventory_reservation_released_at = v_now,
        inventory_reserved_until = null
    where id = p_order_id;
    v_released := true;
  end if;

  update public.orders
  set status = 'cancelled',
      fulfilment_status = 'cancelled',
      metadata = coalesce(metadata, '{}'::jsonb) ||
        jsonb_build_object('customer_cancelled_at', v_now, 'customer_cancellation_reason', v_reason),
      updated_at = v_now
  where id = p_order_id;

  update public.payments
  set status = 'cancelled',
      raw_event = coalesce(raw_event, '{}'::jsonb) ||
        jsonb_build_object('cancelled_by_customer', v_user, 'cancelled_at', v_now)
  where id = v_payment.id and status = 'pending';

  if not found then
    raise exception 'Payment state changed; cancellation was not completed' using errcode = '40001';
  end if;

  insert into public.payment_audit_log (
    order_id, payment_id, event_source, event_name, previous_value, new_value, actor_id
  ) values
  (
    p_order_id, v_payment.id, 'order', 'customer_order_cancelled',
    jsonb_build_object('status', v_order.status, 'fulfilment_status', v_order.fulfilment_status),
    jsonb_build_object('status', 'cancelled', 'reason', v_reason, 'inventory_released', v_released),
    v_user
  ),
  (
    p_order_id, v_payment.id, 'payment', 'customer_payment_cancelled',
    jsonb_build_object('status', v_payment.status),
    jsonb_build_object('status', 'cancelled'),
    v_user
  );

  return jsonb_build_object(
    'success', true,
    'order_id', p_order_id,
    'status', 'cancelled',
    'inventory_released', v_released,
    'cancelled_at', v_now
  );
end;
$$;

revoke all on function public.cancel_unpaid_customer_order(uuid, text) from public, anon;
grant execute on function public.cancel_unpaid_customer_order(uuid, text) to authenticated;
