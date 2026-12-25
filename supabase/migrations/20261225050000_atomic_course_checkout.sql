-- Atomic Academy checkout.
-- Creates the order, course line item, and pending manual-payment row in one transaction.
-- This migration is forward-only and must be tested on a disposable database before production rollout.

alter table public.orders
  add column if not exists checkout_request_id uuid;

create unique index if not exists orders_checkout_request_id_uidx
  on public.orders (checkout_request_id)
  where checkout_request_id is not null;

create or replace function public.create_course_order_atomic(
  p_checkout_request_id uuid,
  p_user_id uuid,
  p_customer_email text,
  p_customer_name text,
  p_course_id uuid,
  p_total numeric,
  p_exchange_rate numeric,
  p_payment_provider text,
  p_metadata jsonb,
  p_payment_event_type text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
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
  if p_payment_provider not in ('jazzcash', 'easypaisa', 'bank_transfer') then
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
$$;

revoke all on function public.create_course_order_atomic(uuid, uuid, text, text, uuid, numeric, numeric, text, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.create_course_order_atomic(uuid, uuid, text, text, uuid, numeric, numeric, text, jsonb, text)
  to service_role;
