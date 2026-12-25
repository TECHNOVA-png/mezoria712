-- Atomic manual-payment course checkout. The Edge Function validates the
-- configured payment method; this RPC independently validates user, course,
-- price, and duplicate checkout state before creating order + item + payment.
alter table public.orders
  add column if not exists checkout_request_id uuid;

create unique index if not exists orders_checkout_request_id_key
  on public.orders(checkout_request_id)
  where checkout_request_id is not null;

create index if not exists order_items_course_order_idx
  on public.order_items(course_id, order_id)
  where course_id is not null;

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
  v_existing_payment public.payments%rowtype;
  v_expected_total numeric(14,2);
  v_metadata jsonb;
begin
  if auth.uid() is null or auth.uid() <> p_user_id then
    raise exception 'Authenticated user mismatch';
  end if;
  if p_checkout_request_id is null or p_course_id is null then
    raise exception 'Checkout request and course are required';
  end if;
  if p_payment_provider not in ('jazzcash','easypaisa','bank_transfer') then
    raise exception 'Unsupported manual payment method';
  end if;
  if p_exchange_rate is null or p_exchange_rate < 1 or p_exchange_rate > 100000 then
    raise exception 'Invalid exchange rate';
  end if;
  if p_total is null or p_total <= 0 then
    raise exception 'Invalid checkout total';
  end if;

  -- Serializes checkout attempts for this course and makes the pending-order
  -- reuse check safe against rapid repeat clicks by the same learner.
  select * into v_course
  from public.courses
  where id = p_course_id
  for update;

  if not found or v_course.status <> 'published' then
    raise exception 'Course is no longer available';
  end if;
  if v_course.price is null or v_course.price <= 0 then
    raise exception 'Course price is not configured';
  end if;

  if upper(coalesce(v_course.currency,'PKR')) = 'USD' then
    v_expected_total := round(v_course.price * p_exchange_rate, 2);
  elsif upper(coalesce(v_course.currency,'PKR')) = 'PKR' then
    v_expected_total := round(v_course.price, 2);
  else
    raise exception 'Unsupported course currency';
  end if;

  if abs(v_expected_total - p_total) > 0.01 then
    raise exception 'Course price changed; refresh and try again';
  end if;

  if exists (
    select 1 from public.enrollments e
    where e.user_id = p_user_id and e.course_id = p_course_id
      and e.status in ('active','completed')
  ) then
    raise exception 'Already enrolled';
  end if;

  select o.* into v_order
  from public.orders o
  join public.order_items oi on oi.order_id = o.id
  where o.user_id = p_user_id
    and oi.course_id = p_course_id
    and o.status = 'pending'
  order by o.created_at desc
  limit 1
  for update of o;

  if found then
    select * into v_existing_payment
    from public.payments
    where order_id = v_order.id
    order by created_at desc
    limit 1;

    v_metadata := coalesce(v_order.metadata, '{}'::jsonb);
    return jsonb_build_object(
      'success', true,
      'order_id', v_order.id,
      'total', v_order.total,
      'currency', v_order.currency,
      'payment_method', v_order.payment_provider,
      'payment_instructions', v_metadata->>'payment_instructions',
      'reused_pending', true
    );
  end if;

  v_metadata := coalesce(p_metadata, '{}'::jsonb)
    || jsonb_build_object('exchange_rate', p_exchange_rate);

  insert into public.orders (
    user_id, customer_email, customer_name, status, currency,
    subtotal, discount_total, total, payment_provider, metadata,
    checkout_request_id
  ) values (
    p_user_id,
    nullif(left(coalesce(p_customer_email,''),254),''),
    nullif(left(coalesce(p_customer_name,''),120),''),
    'pending','PKR',v_expected_total,0,v_expected_total,
    p_payment_provider,v_metadata,p_checkout_request_id
  )
  returning * into v_order;

  insert into public.order_items (
    order_id, product_id, course_id, product_title, quantity,
    unit_price, line_total
  ) values (
    v_order.id, null, v_course.id, v_course.title, 1,
    v_expected_total, v_expected_total
  );

  insert into public.payments (
    order_id, provider, status, amount, currency, event_type, raw_event
  ) values (
    v_order.id, p_payment_provider, 'pending', v_expected_total, 'PKR',
    left(coalesce(p_payment_event_type,'manual_course_payment'),80),
    jsonb_build_object('source','course_checkout','course_id',v_course.id)
  );

  return jsonb_build_object(
    'success', true,
    'order_id', v_order.id,
    'total', v_order.total,
    'currency', v_order.currency,
    'payment_method', v_order.payment_provider,
    'payment_instructions', v_metadata->>'payment_instructions',
    'reused_pending', false
  );
end;
$$;

revoke all on function public.create_course_order_atomic(uuid,uuid,text,text,uuid,numeric,numeric,text,jsonb,text)
  from public, anon;
grant execute on function public.create_course_order_atomic(uuid,uuid,text,text,uuid,numeric,numeric,text,jsonb,text)
  to authenticated;
