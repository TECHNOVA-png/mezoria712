-- Restore the atomic admin rejection workflow used by admin-review-order.
-- The Supabase migration ledger showed this RPC missing from the live schema,
-- even though the checkout migration is recorded as applied.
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
    raise exception 'Service role access required' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
  if v_order.inventory_reservation_released_at is not null then return false; end if;

  for v_movement in
    select product_id, variant_id, quantity_change
    from public.inventory_movements
    where order_id = p_order_id and reason = 'order_deduction' and quantity_change < 0
    order by product_id, variant_id
    for update
  loop
    v_added := -v_movement.quantity_change;
    if v_movement.variant_id is not null then
      update public.product_variants
      set stock_quantity = stock_quantity + v_added, updated_at = now()
      where id = v_movement.variant_id and product_id = v_movement.product_id
      returning stock_quantity into v_after;
      if not found then raise exception 'Could not restore reserved hoodie variant stock'; end if;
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
  set inventory_reservation_released_at = now(), inventory_reserved_until = null, updated_at = now()
  where id = p_order_id;
  return true;
end;
$$;

create or replace function public.reject_order_and_release_inventory(
  p_order_id uuid,
  p_reason text default 'Admin rejected payment',
  p_reviewed_by uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
  v_released boolean := false;
  v_now timestamptz := now();
  v_reason text := left(btrim(coalesce(p_reason, 'Admin rejected payment')), 500);
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role access required' using errcode = '42501';
  end if;
  if p_order_id is null or length(v_reason) < 4 or p_reviewed_by is null then
    raise exception 'A clear rejection reason and admin reviewer are required' using errcode = '22023';
  end if;
  if not exists (select 1 from public.user_roles where user_id = p_reviewed_by and role = 'admin') then
    raise exception 'Admin reviewer could not be verified' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
  if v_order.status not in ('pending', 'awaiting_payment') then
    raise exception 'Order is already finalized' using errcode = '55000';
  end if;

  select * into v_payment from public.payments where order_id = p_order_id for update;
  if not found or v_payment.status not in ('pending', 'proof_submitted') then
    raise exception 'Payment is not eligible for rejection' using errcode = '55000';
  end if;

  v_released := public.release_order_inventory_reservation(p_order_id, 'admin_rejected');

  update public.orders
  set status = 'failed',
      metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
        'rejected_at', v_now,
        'rejection_reason', v_reason,
        'payment_review_status', 'rejected'
      ),
      updated_at = v_now
  where id = p_order_id;

  update public.payments
  set status = 'rejected',
      raw_event = coalesce(raw_event, '{}'::jsonb) || jsonb_build_object(
        'rejected_at', v_now,
        'rejection_reason', v_reason
      )
  where id = v_payment.id;

  insert into public.payment_audit_log (
    order_id, payment_id, event_source, event_name, previous_value, new_value, actor_id
  ) values (
    p_order_id, v_payment.id, 'order', 'admin_payment_rejected',
    jsonb_build_object('order_status', v_order.status, 'payment_status', v_payment.status),
    jsonb_build_object('order_status', 'failed', 'payment_status', 'rejected',
      'reason', v_reason, 'inventory_released', v_released),
    p_reviewed_by
  );

  return jsonb_build_object(
    'success', true, 'status', 'failed', 'inventory_released', v_released,
    'rejection_reason', v_reason, 'rejected_at', v_now
  );
end;
$$;

revoke all on function public.release_order_inventory_reservation(uuid, text) from public, anon, authenticated;
grant execute on function public.release_order_inventory_reservation(uuid, text) to service_role;
revoke all on function public.reject_order_and_release_inventory(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.reject_order_and_release_inventory(uuid, text, uuid) to service_role;
