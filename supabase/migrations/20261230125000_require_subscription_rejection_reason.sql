-- Every rejected seller subscription payment must include a usable seller-facing reason.
-- Late manual payment approval must grant the full paid period from approval time.
-- Reject null review decisions explicitly; SQL NOT IN returns NULL for NULL input.
create or replace function public.admin_review_seller_store_subscription_payment(
  p_proof_id uuid,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_proof public.seller_store_subscription_payment_proofs%rowtype;
  v_invoice public.seller_store_subscription_invoices%rowtype;
  v_subscription public.seller_store_subscriptions%rowtype;
  v_paid_period_start timestamptz;
  v_paid_period_end timestamptz;
  v_reviewed_at timestamptz := pg_catalog.now();
begin
  if v_actor is null or not (select private.is_admin()) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_decision is null or p_decision not in ('approve','reject') or length(coalesce(p_note,'')) > 1000 or (p_decision = 'reject' and char_length(btrim(coalesce(p_note,''))) < 3) then
    raise exception 'A valid review decision and note are required' using errcode = '22023';
  end if;

  select * into v_proof
  from public.seller_store_subscription_payment_proofs
  where id = p_proof_id
  for update;
  if not found then
    raise exception 'Payment proof not found' using errcode = 'P0002';
  end if;
  if v_proof.status <> 'pending' then
    raise exception 'Payment proof has already been reviewed' using errcode = '55000';
  end if;

  select * into v_invoice
  from public.seller_store_subscription_invoices
  where id = v_proof.invoice_id
  for update;
  if not found or v_invoice.status <> 'proof_submitted' then
    raise exception 'Invoice is no longer awaiting proof review' using errcode = '55000';
  end if;

  select * into v_subscription
  from public.seller_store_subscriptions
  where id = v_invoice.subscription_id
  for update;
  if not found then
    raise exception 'Seller subscription not found' using errcode = 'P0002';
  end if;

  if p_decision = 'approve' then
    -- If payment is approved after the invoice's scheduled start, grant the full paid period from approval.
    v_paid_period_start := greatest(v_invoice.period_start,v_reviewed_at);
    v_paid_period_end := v_paid_period_start + case
      when v_invoice.billing_phase = 'intro' then make_interval(months => v_subscription.intro_months)
      else interval '1 month'
    end;
    update public.seller_store_subscription_payment_proofs
      set status = 'approved',review_note = nullif(btrim(p_note),''),reviewed_by = v_actor,reviewed_at = v_reviewed_at
      where id = v_proof.id;
    update public.seller_store_subscription_invoices
      set status = 'paid',period_start = v_paid_period_start,period_end = v_paid_period_end,
          paid_at = v_reviewed_at,updated_at = v_reviewed_at
      where id = v_invoice.id;
    update public.seller_store_subscriptions
      set status = 'active',phase = v_invoice.billing_phase,
          current_period_start = v_paid_period_start,
          current_period_end = v_paid_period_end,
          next_invoice_at = v_paid_period_end,
          locked_at = null,updated_at = v_reviewed_at
      where id = v_subscription.id;
    update public.seller_stores
      set billing_locked = false,updated_at = v_reviewed_at
      where id = v_invoice.store_id;
    update public.seller_store_memberships
      set is_active = true,billing_paused = false
      where store_id = v_invoice.store_id and billing_paused = true;
  else
    update public.seller_store_subscription_payment_proofs
      set status = 'rejected',review_note = nullif(btrim(p_note),''),reviewed_by = v_actor,reviewed_at = pg_catalog.now()
      where id = v_proof.id;
    update public.seller_store_subscription_invoices
      set status = 'rejected',updated_at = pg_catalog.now()
      where id = v_invoice.id;
    update public.seller_store_subscriptions
      set status = 'payment_due',locked_at = coalesce(locked_at,pg_catalog.now()),updated_at = pg_catalog.now()
      where id = v_subscription.id;
  end if;

  insert into public.seller_store_subscription_events(
    subscription_id,store_id,actor_user_id,event_type,metadata
  ) values (
    v_subscription.id,v_invoice.store_id,v_actor,
    case when p_decision = 'approve' then 'payment_approved' else 'payment_rejected' end,
    jsonb_build_object('invoice_id',v_invoice.id,'proof_id',v_proof.id,'decision',p_decision,'note',nullif(btrim(p_note),''),'amount',v_invoice.amount,'currency',v_invoice.currency)
  );

  return jsonb_build_object('success',true,'decision',p_decision,'subscription_status',
    case when p_decision = 'approve' then 'active' else 'payment_due' end);
end;
$function$;
