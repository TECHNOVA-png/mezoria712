-- Delivered parcels must not be restocked when a COD cash reconciliation is rejected.
create or replace function public.reject_order_payment_atomic(
  p_order_id uuid,
  p_reason text,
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
  v_reason text := left(btrim(coalesce(p_reason, '')), 500);
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role access required' using errcode = '42501';
  end if;
  if p_order_id is null or p_reviewed_by is null or length(v_reason) < 4 then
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

  -- A delivered parcel is already out of inventory; a rejected COD reconciliation
  -- must never add that item back to sellable stock.
  if coalesce(v_order.fulfilment_status, 'unfulfilled') <> 'delivered' then
    v_released := public.release_order_inventory_reservation(p_order_id, 'admin_rejected');
  end if;

  update public.orders
  set status = 'failed',
      metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
        'rejected_at', v_now,
        'rejection_reason', v_reason,
        'payment_review_status', 'rejected',
        'payment_reviewed_by', p_reviewed_by,
        'inventory_released', v_released
      ),
      updated_at = v_now
  where id = p_order_id;
  update public.payments
  set status = 'rejected',
      raw_event = coalesce(raw_event, '{}'::jsonb) || jsonb_build_object(
        'rejected_at', v_now,
        'rejection_reason', v_reason,
        'reviewed_by', p_reviewed_by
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
revoke all on function public.reject_order_payment_atomic(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.reject_order_payment_atomic(uuid, text, uuid) to service_role;
