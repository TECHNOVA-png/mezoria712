-- Stage 1: revoke direct browser execution of the legacy RPC but retain service_role access
-- so the currently deployed Edge Function remains compatible during the rollout.
-- Deploy this migration first, then deploy submit-payment-proof with the four-argument RPC.
-- Drop the legacy three-argument function only in the separate post-deploy cleanup step.
do $$
begin
  if to_regprocedure('public.submit_payment_proof_atomic(uuid,text,text)') is not null then
    execute 'revoke all on function public.submit_payment_proof_atomic(uuid,text,text) from public, anon, authenticated';
    execute 'grant execute on function public.submit_payment_proof_atomic(uuid,text,text) to service_role';
  end if;
end;
$$;

create or replace function public.submit_payment_proof_atomic(
  p_order_id uuid,
  p_proof_path text,
  p_reference text,
  p_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
  v_payment_count integer;
  v_resubmission boolean;
  v_old_order jsonb;
  v_old_payment jsonb;
  v_new_metadata jsonb;
  v_now timestamptz := now();
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role access required' using errcode = '42501';
  end if;
  if p_user_id is null
     or p_order_id is null
     or p_proof_path is null
     or p_proof_path not like p_user_id::text || '/' || p_order_id::text || '/%'
     or p_reference is null
     or length(btrim(p_reference)) < 4
     or length(btrim(p_reference)) > 120 then
    raise exception 'Invalid payment proof details' using errcode = '22023';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id and user_id = p_user_id
  for update;

  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;
  if v_order.status in ('paid','processing','fulfilled','cancelled','refunded') then
    raise exception 'This order can no longer accept payment proof' using errcode = '55000';
  end if;
  if v_order.status not in ('pending','failed') then
    raise exception 'Order is not awaiting payment proof' using errcode = '55000';
  end if;

  select count(*) into v_payment_count
  from public.payments
  where order_id = p_order_id;
  if v_payment_count <> 1 then
    raise exception 'Expected exactly one payment record for this order' using errcode = '55000';
  end if;

  select * into v_payment
  from public.payments
  where order_id = p_order_id
  for update;

  v_resubmission := v_order.status = 'failed' and v_payment.status = 'rejected';
  if v_order.status = 'failed' and not v_resubmission then
    raise exception 'This order cannot accept another payment proof' using errcode = '55000';
  end if;
  if v_resubmission and v_order.inventory_reservation_released_at is not null then
    raise exception 'This rejected order no longer holds stock. Please place a new order before submitting payment' using errcode = '55000';
  end if;
  if v_payment.status not in ('pending','rejected') then
    raise exception 'Payment is not eligible for proof submission' using errcode = '55000';
  end if;

  v_old_order := jsonb_build_object('status',v_order.status,'metadata',v_order.metadata);
  v_old_payment := jsonb_build_object('status',v_payment.status,'raw_event',v_payment.raw_event);
  v_new_metadata := coalesce(v_order.metadata,'{}'::jsonb) ||
    jsonb_build_object(
      'payment_proof_path',p_proof_path,
      'payment_reference',left(btrim(p_reference),120),
      'proof_submitted_at',v_now
    );

  update public.orders
  set status='pending', metadata=v_new_metadata, updated_at=v_now
  where id=p_order_id;

  update public.payments
  set status='proof_submitted',
      raw_event=coalesce(raw_event,'{}'::jsonb) ||
        jsonb_build_object('proof_path',p_proof_path,'reference',left(btrim(p_reference),120),'resubmission',v_resubmission)
  where id=v_payment.id;

  insert into public.payment_audit_log
    (order_id,payment_id,event_source,event_name,previous_value,new_value,actor_id)
  values
    (p_order_id,v_payment.id,'order','payment_proof_submitted',
     jsonb_build_object('order',v_old_order,'payment',v_old_payment),
     jsonb_build_object('order_status','pending','payment_status','proof_submitted',
       'proof_path',p_proof_path,'resubmission',v_resubmission),
     p_user_id);

  return jsonb_build_object('success',true,'order_id',p_order_id,'status','proof_submitted');
end;
$$;

revoke all on function public.submit_payment_proof_atomic(uuid, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.submit_payment_proof_atomic(uuid, text, text, uuid)
  to service_role;
