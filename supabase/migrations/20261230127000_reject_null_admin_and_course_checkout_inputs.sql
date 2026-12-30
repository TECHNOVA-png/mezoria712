-- Explicitly reject NULL enum-like inputs in admin inventory, payout reconciliation and course checkout RPCs.

CREATE OR REPLACE FUNCTION public.admin_adjust_product_stock(p_product_id uuid, p_quantity_change integer, p_movement_type text, p_note text DEFAULT NULL::text)
 RETURNS products
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_product public.products;
 v_before integer;
begin
 if auth.uid() is null or not private.is_admin() then
  raise exception 'Admin access required';
 end if;
 if p_quantity_change is null or p_quantity_change=0
   or p_movement_type is null or p_movement_type not in ('opening','restock','adjustment','return','damage') then
  raise exception 'Invalid stock movement';
 end if;
 select * into v_product from public.products
 where id=p_product_id and product_type='physical' and track_inventory=true
 for update;
 if not found then raise exception 'Tracked physical product not found'; end if;
 v_before:=v_product.stock_quantity;
 if v_before+p_quantity_change<0 then raise exception 'Stock cannot become negative'; end if;
 update public.products set stock_quantity=v_before+p_quantity_change,updated_at=now()
 where id=p_product_id returning * into v_product;
 insert into public.inventory_movements(product_id,quantity_change,previous_quantity,new_quantity,reason,note,changed_by)
 values(p_product_id,p_quantity_change,v_before,v_product.stock_quantity,p_movement_type,left(p_note,1000),auth.uid());
 return v_product;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_review_seller_payout_reconciliation(p_request_id uuid, p_review_status text, p_note text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid();v_status text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode='42501';end if;
 if p_review_status is null or p_review_status not in('investigating','reconciled','exception') or char_length(btrim(coalesce(p_note,''))) not between 10 and 1000 then
  raise exception 'Choose a valid review status and provide a 10–1000 character note' using errcode='22023';
 end if;
 if not exists(select 1 from public.seller_store_payout_requests p where p.id=p_request_id) then raise exception 'Payout request not found' using errcode='P0002';end if;
 select x->>'reconciliation_status' into v_status from jsonb_array_elements(public.admin_list_seller_payout_reconciliation()) x
 where x->>'payout_request_id'=p_request_id::text;
 if p_review_status='reconciled' and v_status is distinct from 'matched' then
  raise exception 'Only a matched payout ledger can be marked reconciled' using errcode='23514';
 end if;
 insert into public.seller_store_payout_reconciliation_reviews(payout_request_id,review_status,note,reviewed_by,reviewed_at)
 values(p_request_id,p_review_status,btrim(p_note),v_actor,pg_catalog.now())
 on conflict(payout_request_id) do update set review_status=excluded.review_status,note=excluded.note,reviewed_by=excluded.reviewed_by,reviewed_at=excluded.reviewed_at;
 return jsonb_build_object('success',true,'payout_request_id',p_request_id,'review_status',p_review_status);
end;$function$
;

CREATE OR REPLACE FUNCTION public.create_course_order_atomic(p_checkout_request_id uuid, p_user_id uuid, p_customer_email text, p_customer_name text, p_course_id uuid, p_total numeric, p_exchange_rate numeric, p_payment_provider text, p_metadata jsonb, p_payment_event_type text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_course public.courses%rowtype;
  v_order public.orders%rowtype;
  v_existing public.orders%rowtype;
  v_expected_total numeric;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Service role access required' using errcode = '42501';
  end if;
  if p_checkout_request_id is null or p_user_id is null or p_course_id is null then
    raise exception 'Checkout request, customer, and course are required' using errcode = '22023';
  end if;
  if p_payment_provider is null or p_payment_provider not in ('jazzcash', 'easypaisa', 'bank_transfer') then
    raise exception 'Unsupported course payment method' using errcode = '22023';
  end if;
  if p_total is null or p_total <= 0 or p_exchange_rate is null or p_exchange_rate < 1 then
    raise exception 'Invalid course total or exchange rate' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_checkout_request_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text || ':' || p_course_id::text, 0));

  select * into v_existing from public.orders
   where checkout_request_id = p_checkout_request_id for update;
  if found then
    if v_existing.user_id is distinct from p_user_id then
      raise exception 'Checkout request key belongs to another customer' using errcode = '42501';
    end if;
    return jsonb_build_object(
      'success', true, 'replayed', true, 'order_id', v_existing.id,
      'total', v_existing.total, 'currency', v_existing.currency,
      'payment_method', v_existing.payment_provider,
      'payment_instructions', v_existing.metadata->>'payment_instructions'
    );
  end if;

  select * into v_course from public.courses where id = p_course_id for update;
  if not found or v_course.status <> 'published' then
    raise exception 'This course is no longer available for enrolment' using errcode = 'P0002';
  end if;

  if exists (
    select 1 from public.enrollments e
     where e.user_id = p_user_id and e.course_id = p_course_id and e.status = 'active'
  ) then
    raise exception 'You are already enrolled in this course' using errcode = '23505';
  end if;

  select o.* into v_existing
    from public.orders o
    join public.payments p on p.order_id = o.id
   where o.user_id = p_user_id
     and o.status in ('pending', 'awaiting_payment')
     and o.metadata->>'fulfillment' = 'course_enrolment'
     and o.metadata->>'course_id' = p_course_id::text
     and p.status in ('pending', 'proof_submitted')
   order by o.created_at desc
   limit 1
   for update of o;

  if found then
    return jsonb_build_object(
      'success', true, 'reused_pending', true, 'order_id', v_existing.id,
      'total', v_existing.total, 'currency', v_existing.currency,
      'payment_method', v_existing.payment_provider,
      'payment_instructions', v_existing.metadata->>'payment_instructions'
    );
  end if;

  if upper(coalesce(v_course.currency, 'PKR')) = 'USD' then
    v_expected_total := round(v_course.price * p_exchange_rate, 2);
  elsif upper(coalesce(v_course.currency, 'PKR')) = 'PKR' then
    v_expected_total := round(v_course.price, 2);
  else
    raise exception 'Unsupported course currency' using errcode = '22023';
  end if;
  if v_expected_total is null or v_expected_total <= 0
     or round(p_total, 2) <> v_expected_total then
    raise exception 'Course price changed during checkout. Refresh and try again' using errcode = '22023';
  end if;

  insert into public.orders (
    checkout_request_id, user_id, customer_email, customer_name, status,
    currency, subtotal, discount_total, total, payment_provider, metadata
  ) values (
    p_checkout_request_id, p_user_id, left(p_customer_email, 254),
    nullif(left(btrim(p_customer_name), 120), ''), 'pending',
    'PKR', v_expected_total, 0, v_expected_total, p_payment_provider,
    coalesce(p_metadata, '{}'::jsonb) || jsonb_build_object(
      'fulfillment', 'course_enrolment',
      'course_id', p_course_id,
      'payment_method', p_payment_provider,
      'country_code', 'PK'
    )
  ) returning * into v_order;

  insert into public.order_items (
    order_id, course_id, product_title, quantity, unit_price, line_total
  ) values (
    v_order.id, v_course.id, v_course.title, 1, v_expected_total, v_expected_total
  );

  insert into public.payments (
    order_id, provider, status, amount, currency, event_type
  ) values (
    v_order.id, p_payment_provider, 'pending', v_expected_total, 'PKR',
    coalesce(nullif(p_payment_event_type, ''), 'manual_course_payment')
  );

  return jsonb_build_object(
    'success', true, 'replayed', false, 'reused_pending', false,
    'order_id', v_order.id, 'total', v_order.total,
    'currency', v_order.currency, 'payment_method', v_order.payment_provider,
    'payment_instructions', v_order.metadata->>'payment_instructions'
  );
end;
$function$;
