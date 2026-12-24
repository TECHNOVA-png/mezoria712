-- MÉZORIA physical product variants: size/colour/SKU stock and transactional checkout.
-- Feature-branch only. Do not apply to production until disposable database tests pass.

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  size text not null check (char_length(btrim(size)) between 1 and 40),
  color text not null default 'Default' check (char_length(btrim(color)) between 1 and 60),
  sku text not null check (char_length(btrim(sku)) between 2 and 80),
  price numeric(12,2) check (price is null or price >= 0),
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  low_stock_threshold integer not null default 2 check (low_stock_threshold >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint product_variants_product_sku_uidx unique (product_id, sku),
  constraint product_variants_product_size_color_uidx unique (product_id, size, color)
);

create index if not exists product_variants_product_active_idx
  on public.product_variants(product_id, is_active, sort_order);

create unique index if not exists product_variants_product_size_color_ci_uidx
  on public.product_variants(product_id, lower(btrim(size)), lower(btrim(color)));

do $
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'product_variants'
     ) then
    alter publication supabase_realtime add table public.product_variants;
  end if;
end;
$;

alter table public.product_variants enable row level security;
grant select on public.product_variants to anon, authenticated;
grant insert, update, delete on public.product_variants to authenticated;

create policy "public read active variants for published products"
  on public.product_variants for select to anon, authenticated
  using (
    (is_active and exists (
      select 1 from public.products p
      where p.id = product_variants.product_id and p.status = 'published'
    )) or (select private.is_admin())
  );
create policy "admin insert product variants"
  on public.product_variants for insert to authenticated
  with check ((select private.is_admin()));
create policy "admin update product variants"
  on public.product_variants for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "admin delete product variants"
  on public.product_variants for delete to authenticated
  using ((select private.is_admin()));

alter table public.order_items
  add column if not exists variant_id uuid references public.product_variants(id) on delete set null,
  add column if not exists variant_label text,
  add column if not exists variant_sku text;

alter table public.inventory_movements
  add column if not exists variant_id uuid references public.product_variants(id) on delete set null;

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
    select product_id, variant_id, quantity_change
    from public.inventory_movements
    where order_id = p_order_id
      and reason = 'order_deduction'
      and quantity_change < 0
    order by product_id
  loop
    v_added := -v_movement.quantity_change;
    if v_movement.variant_id is not null then
      update public.product_variants
        set stock_quantity = stock_quantity + v_added, updated_at = now()
        where id = v_movement.variant_id and product_id = v_movement.product_id
        returning stock_quantity into v_after;
    else
      update public.products
        set stock_quantity = stock_quantity + v_added, updated_at = now()
        where id = v_movement.product_id
        returning stock_quantity into v_after;
    end if;
    if not found then raise exception 'Could not restore reserved product or variant stock'; end if;
    insert into public.inventory_movements (
      product_id, variant_id, quantity_change, previous_quantity, new_quantity,
      reason, note, order_id
    ) values (
      v_movement.product_id, v_movement.variant_id, v_added, v_after - v_added, v_after,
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
  v_variant public.product_variants%rowtype;
  v_variant_id uuid;
  v_variant_label text;
  v_variant_sku text;
  v_variant_price numeric;
  v_variant_count integer;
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
  select count(distinct ((value->>'product_id') || ':' || coalesce(value->>'variant_id', '')))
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
      select distinct (value->>'product_id')::uuid as product_id
      from jsonb_array_elements(p_order_items)
    ) requested on requested.product_id = p.id
    order by p.id
    for update of p;

  -- Lock all requested variants in stable UUID order after product locks.
  perform pv.id
    from public.product_variants pv
    join (
      select nullif(value->>'variant_id', '')::uuid as variant_id
      from jsonb_array_elements(p_order_items)
      where nullif(value->>'variant_id', '') is not null
    ) requested on requested.variant_id = pv.id
    order by pv.id
    for update of pv;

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
    v_variant_id := nullif(v_item->>'variant_id', '')::uuid;
    v_variant_label := null;
    v_variant_sku := null;
    v_variant_price := null;
    v_expected_price := coalesce(v_product.sale_price, v_product.price, 0);
    select count(*) into v_variant_count
      from public.product_variants pv
      where pv.product_id = v_product.id and pv.is_active = true;
    if v_product.product_type = 'physical' and v_variant_count > 0 and v_variant_id is null then
      raise exception 'Select a size and colour for % before checkout', v_product.title;
    end if;
    if v_variant_id is not null then
      if v_product.product_type <> 'physical' then
        raise exception 'Digital products cannot use physical variants';
      end if;
      select * into v_variant
        from public.product_variants pv
        where pv.id = v_variant_id
          and pv.product_id = v_product.id
          and pv.is_active = true;
      if not found then raise exception 'The selected hoodie size or colour is no longer available'; end if;
      v_variant_label := concat_ws(' / ', nullif(v_variant.size, ''), nullif(v_variant.color, ''));
      v_variant_sku := v_variant.sku;
      v_variant_price := v_variant.price;
      v_expected_price := coalesce(v_variant_price, v_expected_price);
    end if;
    if p_currency = 'PKR' and v_product.currency = 'USD' then
      v_expected_price := v_expected_price * v_exchange_rate;
    elsif p_currency = 'USD' and v_product.currency = 'PKR' then
      v_expected_price := v_expected_price / v_exchange_rate;
    end if;
    if round(v_expected_price, 2) <> round(v_unit_price, 2) then
      raise exception 'A product price changed during checkout. Refresh your cart and try again';
    end if;
    if v_product.product_type = 'physical' and v_product.track_inventory then
      if v_variant_id is not null then
        if v_variant.stock_quantity < v_quantity then
          raise exception '% (% / %) has only % unit(s) currently in stock',
            v_product.title, v_variant.size, v_variant.color, v_variant.stock_quantity;
        end if;
      elsif v_variant_count = 0 and v_product.stock_quantity < v_quantity then
        raise exception '% has only % unit(s) currently in stock',
          v_product.title, v_product.stock_quantity;
      end if;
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

    v_variant_id := nullif(v_item->>'variant_id', '')::uuid;
    v_variant_label := null;
    v_variant_sku := null;
    if v_variant_id is not null then
      select * into v_variant from public.product_variants
        where id = v_variant_id and product_id = v_product.id and is_active = true;
      if not found then raise exception 'The selected hoodie variant is no longer available'; end if;
      v_variant_label := concat_ws(' / ', nullif(v_variant.size, ''), nullif(v_variant.color, ''));
      v_variant_sku := v_variant.sku;
    end if;
    insert into public.order_items (
      order_id, product_id, product_title, quantity, unit_price, line_total,
      variant_id, variant_label, variant_sku
    ) values (
      v_order.id, v_product.id,
      case when v_variant_label is null then v_product.title else v_product.title || ' — ' || v_variant_label end,
      v_quantity, v_unit_price, v_line_total, v_variant_id, v_variant_label, v_variant_sku
    );

    if v_product.product_type = 'physical' and v_product.track_inventory then
      if v_variant_id is not null then
        update public.product_variants
          set stock_quantity = stock_quantity - v_quantity, updated_at = now()
          where id = v_variant_id and product_id = v_product.id and stock_quantity >= v_quantity
          returning stock_quantity into v_after;
      elsif not exists (select 1 from public.product_variants pv where pv.product_id = v_product.id and pv.is_active = true) then
        update public.products
          set stock_quantity = stock_quantity - v_quantity, updated_at = now()
          where id = v_product.id and stock_quantity >= v_quantity
          returning stock_quantity into v_after;
      else
        raise exception 'A hoodie size and colour must be selected';
      end if;
      if not found then raise exception '% stock changed during checkout; please try again', v_product.title; end if;
      insert into public.inventory_movements (
        product_id, variant_id, quantity_change, previous_quantity, new_quantity,
        reason, note, order_id
      ) values (
        v_product.id, v_variant_id, -v_quantity, v_after + v_quantity, v_after,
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


create or replace function public.admin_adjust_product_variant_stock(
  p_variant_id uuid,
  p_quantity_change integer,
  p_reason text default 'restock',
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $
declare
  v_variant public.product_variants%rowtype;
  v_after integer;
begin
  if auth.uid() is null or not private.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_variant_id is null or p_quantity_change is null or p_quantity_change = 0
     or p_quantity_change < -1000000 or p_quantity_change > 1000000 then
    raise exception 'Enter a non-zero whole-number stock adjustment';
  end if;
  if p_reason not in ('restock', 'correction', 'manual_adjustment') then
    raise exception 'Unsupported stock adjustment reason';
  end if;
  select * into v_variant
    from public.product_variants
    where id = p_variant_id
    for update;
  if not found then raise exception 'Hoodie variant not found'; end if;
  if v_variant.stock_quantity + p_quantity_change < 0 then
    raise exception 'Variant stock cannot become negative';
  end if;
  update public.product_variants
    set stock_quantity = stock_quantity + p_quantity_change,
        updated_at = now()
    where id = p_variant_id
    returning stock_quantity into v_after;
  insert into public.inventory_movements (
    product_id, variant_id, quantity_change, previous_quantity, new_quantity,
    reason, note, changed_by
  ) values (
    v_variant.product_id, v_variant.id, p_quantity_change,
    v_variant.stock_quantity, v_after, p_reason,
    left(nullif(btrim(coalesce(p_note, '')), ''), 1000), auth.uid()
  );
  return jsonb_build_object(
    'success', true, 'variant_id', v_variant.id,
    'previous_quantity', v_variant.stock_quantity, 'new_quantity', v_after
  );
end;
$;

revoke all on function public.admin_adjust_product_variant_stock(uuid, integer, text, text) from public, anon;
grant execute on function public.admin_adjust_product_variant_stock(uuid, integer, text, text) to authenticated;


