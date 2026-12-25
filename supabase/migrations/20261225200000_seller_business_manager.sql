-- MÉZORIA seller business manager: inventory, POS, customers, expenses, order timeline and reporting.
-- STAGED ONLY: not applied to production.
create table if not exists public.seller_store_inventory (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 product_id uuid not null references public.seller_store_products(id) on delete restrict,
 sku text check(sku is null or char_length(sku)<=80),
 barcode text check(barcode is null or char_length(barcode)<=80),
 quantity_on_hand integer not null default 0 check(quantity_on_hand>=0),
 unit_cost numeric(12,2) not null default 0 check(unit_cost>=0),
 low_stock_threshold integer not null default 5 check(low_stock_threshold>=0),
 updated_at timestamptz not null default now(),
 unique(store_id,product_id),
 unique(store_id,barcode),
 unique(store_id,sku)
);
create index if not exists seller_store_inventory_low_stock_idx on public.seller_store_inventory(store_id,quantity_on_hand,low_stock_threshold);
create table if not exists public.seller_store_stock_movements (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 product_id uuid not null references public.seller_store_products(id) on delete restrict,
 movement_type text not null check(movement_type in ('opening_stock','stock_in','stock_out','adjustment','pos_sale','return','online_order')),
 quantity_delta integer not null check(quantity_delta<>0),
 unit_cost numeric(12,2) not null check(unit_cost>=0),
 reason text check(reason is null or char_length(reason)<=300),
 reference_id uuid,
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create index if not exists seller_store_stock_movements_store_created_idx on public.seller_store_stock_movements(store_id,created_at desc);
create table if not exists public.seller_store_customers (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 full_name text not null check(char_length(btrim(full_name)) between 2 and 120),
 email text check(email is null or char_length(email)<=254),
 phone text check(phone is null or char_length(phone)<=40),
 address text check(address is null or char_length(address)<=1000),
 notes text check(notes is null or char_length(notes)<=1000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists seller_store_customers_store_name_idx on public.seller_store_customers(store_id,lower(full_name));
create index if not exists seller_store_customers_store_phone_idx on public.seller_store_customers(store_id,phone) where phone is not null;
create table if not exists public.seller_store_expenses (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 category text not null check(category in ('rent','utilities','salaries','marketing','packaging','shipping','supplies','software','maintenance','tax','other')),
 description text not null check(char_length(btrim(description)) between 2 and 240),
 amount numeric(12,2) not null check(amount>0),
 currency text not null check(currency in ('PKR','USD')),
 expense_date date not null default current_date,
 reference text check(reference is null or char_length(reference)<=120),
 created_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now()
);
create index if not exists seller_store_expenses_store_date_idx on public.seller_store_expenses(store_id,expense_date desc);
create table if not exists public.seller_store_pos_sales (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 sale_number text not null unique,
 customer_id uuid references public.seller_store_customers(id) on delete set null,
 currency text not null check(currency in ('PKR','USD')),
 subtotal numeric(12,2) not null check(subtotal>0),
 discount_total numeric(12,2) not null default 0 check(discount_total>=0),
 tax_total numeric(12,2) not null default 0 check(tax_total>=0),
 total numeric(12,2) not null check(total>0),
 payment_method text not null check(payment_method in ('cash','card','bank_transfer','wallet','other')),
 status text not null default 'paid' check(status in ('paid','void','refunded')),
 note text check(note is null or char_length(note)<=500),
 created_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 check(total=subtotal-discount_total+tax_total)
);
create index if not exists seller_store_pos_sales_store_created_idx on public.seller_store_pos_sales(store_id,created_at desc);
create table if not exists public.seller_store_pos_sale_items (
 id uuid primary key default gen_random_uuid(),
 sale_id uuid not null references public.seller_store_pos_sales(id) on delete restrict,
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 product_id uuid not null references public.seller_store_products(id) on delete restrict,
 product_snapshot jsonb not null check(octet_length(product_snapshot::text)<=8192),
 quantity integer not null check(quantity between 1 and 1000),
 unit_price numeric(12,2) not null check(unit_price>0),
 unit_cost_snapshot numeric(12,2) not null check(unit_cost_snapshot>=0),
 line_total numeric(12,2) not null check(line_total=unit_price*quantity),
 created_at timestamptz not null default now()
);
create index if not exists seller_store_pos_sale_items_sale_idx on public.seller_store_pos_sale_items(sale_id);
create table if not exists public.seller_store_order_status_events (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 order_id uuid not null references public.seller_store_orders(id) on delete restrict,
 old_status text,
 new_status text not null,
 old_payment_status text,
 new_payment_status text not null,
 actor_user_id uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now()
);
create index if not exists seller_store_order_status_events_order_idx on public.seller_store_order_status_events(order_id,created_at);
alter table public.seller_store_order_items add column if not exists unit_cost_snapshot numeric(12,2);
alter table public.seller_store_order_items add column if not exists cost_snapshot_recorded boolean not null default false;

create or replace function private.capture_seller_order_item_cost()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_cost numeric(12,2);
begin
 if new.product_id is not null then
  select i.unit_cost into v_cost from public.seller_store_inventory i
   where i.store_id=new.store_id and i.product_id=new.product_id;
 end if;
 if v_cost is not null then new.unit_cost_snapshot:=v_cost;new.cost_snapshot_recorded:=true;
 else new.unit_cost_snapshot:=null;new.cost_snapshot_recorded:=false;end if;
 return new;
end; $$;
drop trigger if exists seller_order_item_capture_cost on public.seller_store_order_items;
create trigger seller_order_item_capture_cost before insert on public.seller_store_order_items
for each row execute function private.capture_seller_order_item_cost();

create or replace function private.capture_seller_order_status_event()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  insert into public.seller_store_order_status_events(store_id,order_id,new_status,new_payment_status,actor_user_id)
  values(new.store_id,new.id,new.status,new.payment_status,auth.uid());
 elsif old.status is distinct from new.status or old.payment_status is distinct from new.payment_status then
  insert into public.seller_store_order_status_events(store_id,order_id,old_status,new_status,old_payment_status,new_payment_status,actor_user_id)
  values(new.store_id,new.id,old.status,new.status,old.payment_status,new.payment_status,auth.uid());
 end if;
 return new;
end; $$;
drop trigger if exists seller_order_status_timeline on public.seller_store_orders;
create trigger seller_order_status_timeline after insert or update of status,payment_status on public.seller_store_orders
for each row execute function private.capture_seller_order_status_event();

alter table public.seller_store_inventory enable row level security;
alter table public.seller_store_stock_movements enable row level security;
alter table public.seller_store_customers enable row level security;
alter table public.seller_store_expenses enable row level security;
alter table public.seller_store_pos_sales enable row level security;
alter table public.seller_store_pos_sale_items enable row level security;
alter table public.seller_store_order_status_events enable row level security;
revoke all on public.seller_store_inventory,public.seller_store_stock_movements,public.seller_store_customers,public.seller_store_expenses,public.seller_store_pos_sales,public.seller_store_pos_sale_items,public.seller_store_order_status_events from public,anon,authenticated;
grant select on public.seller_store_inventory,public.seller_store_stock_movements,public.seller_store_customers,public.seller_store_expenses,public.seller_store_pos_sales,public.seller_store_pos_sale_items to authenticated;
grant select on public.seller_store_order_status_events to authenticated;
grant all on public.seller_store_inventory,public.seller_store_stock_movements,public.seller_store_customers,public.seller_store_expenses,public.seller_store_pos_sales,public.seller_store_pos_sale_items,public.seller_store_order_status_events to service_role;
create policy "Store members read business inventory" on public.seller_store_inventory for select to authenticated using(private.is_active_seller_store_member(store_id));
create policy "Store members read stock movements" on public.seller_store_stock_movements for select to authenticated using(private.is_active_seller_store_member(store_id));
create policy "Store members read business customers" on public.seller_store_customers for select to authenticated using(private.is_active_seller_store_member(store_id));
create policy "Finance roles read business expenses" on public.seller_store_expenses for select to authenticated using(exists(select 1 from public.seller_store_memberships m where m.store_id=seller_store_expenses.store_id and m.user_id=auth.uid() and m.is_active and m.role in ('owner','manager','analyst')));
create policy "Store members read POS sales" on public.seller_store_pos_sales for select to authenticated using(private.is_active_seller_store_member(store_id));
create policy "Store members read POS sale items" on public.seller_store_pos_sale_items for select to authenticated using(private.is_active_seller_store_member(store_id));
create policy "Buyers and store members read order status timeline" on public.seller_store_order_status_events for select to authenticated using(
 exists(select 1 from public.seller_store_orders o where o.id=order_id and o.buyer_user_id=auth.uid())
 or private.is_active_seller_store_member(store_id)
);

create or replace function private.apply_seller_inventory_reservation()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_cost numeric(12,2);v_remaining integer;
begin
 if new.status='committed' and old.status is distinct from new.status then
  select unit_cost into v_cost from public.seller_store_inventory
   where store_id=new.store_id and product_id=new.product_id for update;
  if found then
   update public.seller_store_inventory set quantity_on_hand=quantity_on_hand-new.quantity,updated_at=now()
    where store_id=new.store_id and product_id=new.product_id and quantity_on_hand>=new.quantity
    returning quantity_on_hand into v_remaining;
   if not found then raise exception 'Insufficient stock to commit online order reservation' using errcode='23514';end if;
   insert into public.seller_store_stock_movements(store_id,product_id,movement_type,quantity_delta,unit_cost,reason,reference_id)
   values(new.store_id,new.product_id,'online_order',-new.quantity,v_cost,'Online order reservation committed',new.order_id);
  end if;
 end if;
 return new;
end; $$;
drop trigger if exists seller_inventory_reservation_commit on public.seller_store_inventory_reservations;
create trigger seller_inventory_reservation_commit after update of status on public.seller_store_inventory_reservations
for each row execute function private.apply_seller_inventory_reservation();

create or replace function public.create_seller_store_order(
  p_store_id uuid,
  p_items jsonb,
  p_shipping_snapshot jsonb default '{}'::jsonb,
  p_payment_method text default 'manual_wallet',
  p_buyer_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_email text;
  v_email_confirmed_at timestamptz;
  v_currency text;
  v_fee_bps integer;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(12,2) := 0;
  v_total numeric(12,2);
  v_shipping_fee numeric(12,2) := 0;
  v_free_shipping_threshold numeric(12,2);
  v_shipping_country text;
  v_allowed_countries text[] := '{}';
  v_shipping_currency text;
  v_fee numeric(12,2);
  v_item jsonb;
  v_product public.seller_store_products%rowtype;
  v_qty integer;
  v_price numeric(12,2);
  v_available integer;
  v_reserved integer;
  v_inventory integer;
  v_stock_on_hand integer;
  v_has_business_inventory boolean := false;
  v_expires timestamptz := pg_catalog.now() + interval '20 minutes';
  v_count integer := 0;
begin
  if v_actor is null then raise exception 'Sign in is required to place a seller-store order' using errcode = '28000'; end if;
  if p_store_id is null or p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array'
     or pg_catalog.jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Choose between 1 and 30 products from one store' using errcode = '22023';
  end if;
  if (select count(*) from pg_catalog.jsonb_array_elements(p_items) as item(value)) <> (select count(distinct value->>'product_id') from pg_catalog.jsonb_array_elements(p_items) as item(value)) then raise exception 'Each product can appear only once per order; combine quantities' using errcode='22023'; end if;
  if pg_catalog.octet_length(coalesce(p_shipping_snapshot,'{}'::jsonb)::text) > 8192
     or pg_catalog.jsonb_typeof(coalesce(p_shipping_snapshot,'{}'::jsonb)) <> 'object' then
    raise exception 'Shipping details are invalid' using errcode = '22023';
  end if;
  if pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'full_name',''))) not between 2 and 120
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'phone',''))) not between 6 and 40
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'address',''))) not between 5 and 1000
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'city',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'region',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'country',''))) not between 2 and 80
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'postal_code',''))) > 30 then
    raise exception 'Complete valid delivery details are required' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('manual_bank','manual_wallet') then
    raise exception 'Unsupported payment method' using errcode = '22023';
  end if;
  if p_buyer_note is not null and pg_catalog.char_length(p_buyer_note) > 1000 then
    raise exception 'Order note is too long' using errcode = '22023';
  end if;
  select u.email,u.email_confirmed_at into v_email,v_email_confirmed_at from auth.users u where u.id = v_actor;
  if v_email is null or v_email_confirmed_at is null then raise exception 'A verified account email is required' using errcode = '22023'; end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_items) x(value) group by x.value->>'product_id' having count(*) > 1) then
    raise exception 'Add each product once and adjust its quantity' using errcode = '22023';
  end if;
  perform 1 from public.seller_stores s where s.id=p_store_id and s.status='published' for update;
  if not found then raise exception 'Store is not published' using errcode = 'P0002'; end if;
  select c.platform_fee_bps into v_fee_bps
    from public.seller_store_commerce_settings c where c.store_id=p_store_id;
  if v_fee_bps is null then raise exception 'Seller checkout is not enabled until the platform fee is configured' using errcode = '55000'; end if;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item->>'product_id','') !~ '^[0-9a-fA-F-]{36}$'
       or coalesce(v_item->>'quantity','') !~ '^[1-9][0-9]{0,2}$' then
      raise exception 'Each item needs a valid product ID and quantity' using errcode = '22023';
    end if;
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    if not found then raise exception 'A selected product is unavailable' using errcode = 'P0002'; end if;
    if coalesce(v_product.published_data->>'product_type','') <> 'physical' then
      raise exception 'Digital product checkout is not enabled yet' using errcode = '55000';
    end if;
    if v_count > 0 and v_currency is distinct from (v_product.published_data->>'currency') then
      raise exception 'All products in one order must use the same currency' using errcode = '22023';
    end if;
    v_currency := v_product.published_data->>'currency';
    if v_currency not in ('PKR','USD') then raise exception 'Product currency is invalid' using errcode = '22023'; end if;
    if coalesce(v_product.published_data->>'price','') !~ '^[0-9]+([.][0-9]{1,2})?$' then
      raise exception 'Product price is invalid' using errcode = '22023';
    end if;
    v_price := (v_product.published_data->>'price')::numeric;
    if v_price <= 0 then raise exception 'Product price must be positive' using errcode = '22023'; end if;
    select i.quantity_on_hand into v_stock_on_hand from public.seller_store_inventory i
      where i.store_id=p_store_id and i.product_id=v_product.id for update;
    v_has_business_inventory := found;
    if v_has_business_inventory then
      select coalesce(sum(r.quantity),0)::integer into v_reserved
      from public.seller_store_inventory_reservations r
      where r.product_id=v_product.id and r.status='reserved' and r.expires_at>pg_catalog.now();
      v_available := v_stock_on_hand-v_reserved;
      if v_qty > v_available then raise exception 'Not enough inventory for %',v_product.published_data->>'title' using errcode = '23514'; end if;
    elsif v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      if coalesce(v_product.published_data->>'inventory','') !~ '^(0|[1-9][0-9]{0,8})
    v_subtotal := v_subtotal + (v_price*v_qty);
    v_count := v_count+1;
  end loop;
  if v_count <> pg_catalog.jsonb_array_length(p_items) then raise exception 'Order items are invalid' using errcode = '22023'; end if;
  select coalesce(p.flat_fee,0),p.free_shipping_threshold,p.allowed_countries,p.fee_currency
    into v_shipping_fee,v_free_shipping_threshold,v_allowed_countries,v_shipping_currency
    from public.seller_store_shipping_settings p where p.store_id=p_store_id and p.enabled=true;
  v_shipping_country := upper(btrim(coalesce(p_shipping_snapshot->>'country_code',p_shipping_snapshot->>'country')));
  if not found then v_shipping_fee:=0; v_free_shipping_threshold:=null; v_allowed_countries:='{}'; v_shipping_currency:=v_currency; end if;
  if v_shipping_currency is distinct from v_currency then raise exception 'Seller shipping fee currency does not match this product currency' using errcode='22023'; end if;
  if cardinality(v_allowed_countries)>0 and (v_shipping_country is null or not (v_shipping_country=any(v_allowed_countries))) then raise exception 'Seller does not ship to this country' using errcode='22023'; end if;
  if v_free_shipping_threshold is not null and v_subtotal >= v_free_shipping_threshold then v_shipping_fee:=0; end if;
  v_total := v_subtotal + v_shipping_fee;
  v_fee := round(v_subtotal*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,shipping_total,shipping_fee,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_shipping_fee,v_shipping_fee,v_total,
    'awaiting_payment','unpaid',p_payment_method,coalesce(p_shipping_snapshot,'{}'::jsonb),p_buyer_note,
    v_fee_bps,v_fee,v_expires
  ) returning id into v_order_id;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    v_price := (v_product.published_data->>'price')::numeric;
    insert into public.seller_store_order_items(
      order_id,store_id,product_id,product_snapshot,quantity,unit_price,line_total
    ) values (
      v_order_id,p_store_id,v_product.id,v_product.published_data,v_qty,v_price,v_price*v_qty
    );
    if exists(select 1 from public.seller_store_inventory i where i.store_id=p_store_id and i.product_id=v_product.id) or (v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb) then
      insert into public.seller_store_inventory_reservations(
        store_id,product_id,order_id,quantity,expires_at
      ) values(p_store_id,v_product.id,v_order_id,v_qty,v_expires);
    end if;
  end loop;
  return pg_catalog.jsonb_build_object(
    'success',true,'order_id',v_order_id,'order_number',v_order_number,
    'currency',v_currency,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$;
) then raise exception 'Use ISO 2-letter country codes' using errcode='22023'; end if;
 select status into v_status from public.seller_stores where id=p_store_id for update;
 if not found or v_status in ('suspended','archived') then raise exception 'Store unavailable' using errcode='P0002'; end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role='owner') then raise exception 'Only the active store owner can change shipping settings' using errcode='42501'; end if;
 insert into public.seller_store_shipping_settings(store_id,enabled,fee_currency,flat_fee,free_shipping_threshold,allowed_countries,updated_at) values(p_store_id,coalesce(p_enabled,false),p_fee_currency,p_flat_fee,p_free_shipping_threshold,coalesce(p_allowed_countries,'{}'),now()) on conflict(store_id) do update set enabled=excluded.enabled,fee_currency=excluded.fee_currency,flat_fee=excluded.flat_fee,free_shipping_threshold=excluded.free_shipping_threshold,allowed_countries=excluded.allowed_countries,updated_at=excluded.updated_at;
 return jsonb_build_object('success',true,'store_id',p_store_id);
end; $$;
revoke all on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) from public,anon;
grant execute on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) to authenticated;
create or replace function public.create_seller_store_order(
  p_store_id uuid,
  p_items jsonb,
  p_shipping_snapshot jsonb default '{}'::jsonb,
  p_payment_method text default 'manual_wallet',
  p_buyer_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_email text;
  v_email_confirmed_at timestamptz;
  v_currency text;
  v_fee_bps integer;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(12,2) := 0;
  v_total numeric(12,2);
  v_shipping_fee numeric(12,2) := 0;
  v_free_shipping_threshold numeric(12,2);
  v_shipping_country text;
  v_allowed_countries text[] := '{}';
  v_shipping_currency text;
  v_fee numeric(12,2);
  v_item jsonb;
  v_product public.seller_store_products%rowtype;
  v_qty integer;
  v_price numeric(12,2);
  v_available integer;
  v_reserved integer;
  v_inventory integer;
  v_expires timestamptz := pg_catalog.now() + interval '20 minutes';
  v_count integer := 0;
begin
  if v_actor is null then raise exception 'Sign in is required to place a seller-store order' using errcode = '28000'; end if;
  if p_store_id is null or p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array'
     or pg_catalog.jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Choose between 1 and 30 products from one store' using errcode = '22023';
  end if;
  if pg_catalog.octet_length(coalesce(p_shipping_snapshot,'{}'::jsonb)::text) > 8192
     or pg_catalog.jsonb_typeof(coalesce(p_shipping_snapshot,'{}'::jsonb)) <> 'object' then
    raise exception 'Shipping details are invalid' using errcode = '22023';
  end if;
  if pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'full_name',''))) not between 2 and 120
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'phone',''))) not between 6 and 40
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'address',''))) not between 5 and 1000
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'city',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'region',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'country',''))) not between 2 and 80
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'postal_code',''))) > 30 then
    raise exception 'Complete valid delivery details are required' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('manual_bank','manual_wallet') then
    raise exception 'Unsupported payment method' using errcode = '22023';
  end if;
  if p_buyer_note is not null and pg_catalog.char_length(p_buyer_note) > 1000 then
    raise exception 'Order note is too long' using errcode = '22023';
  end if;
  select u.email,u.email_confirmed_at into v_email,v_email_confirmed_at from auth.users u where u.id = v_actor;
  if v_email is null or v_email_confirmed_at is null then raise exception 'A verified account email is required' using errcode = '22023'; end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_items) x(value) group by x.value->>'product_id' having count(*) > 1) then
    raise exception 'Add each product once and adjust its quantity' using errcode = '22023';
  end if;
  perform 1 from public.seller_stores s where s.id=p_store_id and s.status='published' for update;
  if not found then raise exception 'Store is not published' using errcode = 'P0002'; end if;
  select c.platform_fee_bps into v_fee_bps
    from public.seller_store_commerce_settings c where c.store_id=p_store_id;
  if v_fee_bps is null then raise exception 'Seller checkout is not enabled until the platform fee is configured' using errcode = '55000'; end if;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item->>'product_id','') !~ '^[0-9a-fA-F-]{36}$'
       or coalesce(v_item->>'quantity','') !~ '^[1-9][0-9]{0,2}$' then
      raise exception 'Each item needs a valid product ID and quantity' using errcode = '22023';
    end if;
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    if not found then raise exception 'A selected product is unavailable' using errcode = 'P0002'; end if;
    if coalesce(v_product.published_data->>'product_type','') <> 'physical' then
      raise exception 'Digital product checkout is not enabled yet' using errcode = '55000';
    end if;
    if v_count > 0 and v_currency is distinct from (v_product.published_data->>'currency') then
      raise exception 'All products in one order must use the same currency' using errcode = '22023';
    end if;
    v_currency := v_product.published_data->>'currency';
    if v_currency not in ('PKR','USD') then raise exception 'Product currency is invalid' using errcode = '22023'; end if;
    if coalesce(v_product.published_data->>'price','') !~ '^[0-9]+([.][0-9]{1,2})?$' then
      raise exception 'Product price is invalid' using errcode = '22023';
    end if;
    v_price := (v_product.published_data->>'price')::numeric;
    if v_price <= 0 then raise exception 'Product price must be positive' using errcode = '22023'; end if;
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      if coalesce(v_product.published_data->>'inventory','') !~ '^(0|[1-9][0-9]{0,8})$' then
        raise exception 'Product inventory is invalid' using errcode = '22023';
      end if;
      v_inventory := (v_product.published_data->>'inventory')::integer;
      select coalesce(sum(r.quantity),0)::integer into v_reserved
      from public.seller_store_inventory_reservations r
      where r.product_id=v_product.id
        and (r.status='committed' or (r.status='reserved' and r.expires_at > pg_catalog.now()));
      v_available := v_inventory-v_reserved;
      if v_qty > v_available then raise exception 'Not enough inventory for %',v_product.published_data->>'title' using errcode = '23514'; end if;
    else
      v_inventory := null;
    end if;
    v_subtotal := v_subtotal + (v_price*v_qty);
    v_count := v_count+1;
  end loop;
  if v_count <> pg_catalog.jsonb_array_length(p_items) then raise exception 'Order items are invalid' using errcode = '22023'; end if;
  select coalesce(p.flat_fee,0),p.free_shipping_threshold,p.allowed_countries,p.fee_currency
    into v_shipping_fee,v_free_shipping_threshold,v_allowed_countries,v_shipping_currency
    from public.seller_store_shipping_settings p where p.store_id=p_store_id and p.enabled=true;
  v_shipping_country := upper(btrim(coalesce(p_shipping_snapshot->>'country_code',p_shipping_snapshot->>'country')));
  if not found then v_shipping_fee:=0; v_free_shipping_threshold:=null; v_allowed_countries:='{}'; v_shipping_currency:=v_currency; end if;
  if v_shipping_currency is distinct from v_currency then raise exception 'Seller shipping fee currency does not match this product currency' using errcode='22023'; end if;
  if cardinality(v_allowed_countries)>0 and not (v_shipping_country=any(v_allowed_countries)) then raise exception 'Seller does not ship to this country' using errcode='22023'; end if;
  if v_free_shipping_threshold is not null and v_subtotal >= v_free_shipping_threshold then v_shipping_fee:=0; end if;
  v_total := v_subtotal + v_shipping_fee;
  v_fee := round(v_subtotal*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,shipping_fee,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_shipping_fee,v_total,
    'awaiting_payment','unpaid',p_payment_method,coalesce(p_shipping_snapshot,'{}'::jsonb),p_buyer_note,
    v_fee_bps,v_fee,v_expires
  ) returning id into v_order_id;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    v_price := (v_product.published_data->>'price')::numeric;
    insert into public.seller_store_order_items(
      order_id,store_id,product_id,product_snapshot,quantity,unit_price,line_total
    ) values (
      v_order_id,p_store_id,v_product.id,v_product.published_data,v_qty,v_price,v_price*v_qty
    );
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      insert into public.seller_store_inventory_reservations(
        store_id,product_id,order_id,quantity,expires_at
      ) values(p_store_id,v_product.id,v_order_id,v_qty,v_expires);
    end if;
  end loop;
  return pg_catalog.jsonb_build_object(
    'success',true,'order_id',v_order_id,'order_number',v_order_number,
    'currency',v_currency,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$$;


) then raise exception 'Use ISO 2-letter country codes' using errcode='22023'; end if;
 select status into v_status from public.seller_stores where id=p_store_id for update;
 if not found or v_status in ('suspended','archived') then raise exception 'Store unavailable' using errcode='P0002'; end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role='owner') then raise exception 'Only the active store owner can change shipping settings' using errcode='42501'; end if;
 insert into public.seller_store_shipping_settings(store_id,enabled,fee_currency,flat_fee,free_shipping_threshold,allowed_countries,updated_at) values(p_store_id,coalesce(p_enabled,false),p_fee_currency,p_flat_fee,p_free_shipping_threshold,coalesce(p_allowed_countries,'{}'),now()) on conflict(store_id) do update set enabled=excluded.enabled,fee_currency=excluded.fee_currency,flat_fee=excluded.flat_fee,free_shipping_threshold=excluded.free_shipping_threshold,allowed_countries=excluded.allowed_countries,updated_at=excluded.updated_at;
 return jsonb_build_object('success',true,'store_id',p_store_id);
end; $$;
revoke all on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) from public,anon;
grant execute on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) to authenticated;
create or replace function public.create_seller_store_order(
  p_store_id uuid,
  p_items jsonb,
  p_shipping_snapshot jsonb default '{}'::jsonb,
  p_payment_method text default 'manual_wallet',
  p_buyer_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_email text;
  v_email_confirmed_at timestamptz;
  v_currency text;
  v_fee_bps integer;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(12,2) := 0;
  v_total numeric(12,2);
  v_shipping_fee numeric(12,2) := 0;
  v_free_shipping_threshold numeric(12,2);
  v_shipping_country text;
  v_allowed_countries text[] := '{}';
  v_shipping_currency text;
  v_fee numeric(12,2);
  v_item jsonb;
  v_product public.seller_store_products%rowtype;
  v_qty integer;
  v_price numeric(12,2);
  v_available integer;
  v_reserved integer;
  v_inventory integer;
  v_expires timestamptz := pg_catalog.now() + interval '20 minutes';
  v_count integer := 0;
begin
  if v_actor is null then raise exception 'Sign in is required to place a seller-store order' using errcode = '28000'; end if;
  if p_store_id is null or p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array'
     or pg_catalog.jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Choose between 1 and 30 products from one store' using errcode = '22023';
  end if;
  if pg_catalog.octet_length(coalesce(p_shipping_snapshot,'{}'::jsonb)::text) > 8192
     or pg_catalog.jsonb_typeof(coalesce(p_shipping_snapshot,'{}'::jsonb)) <> 'object' then
    raise exception 'Shipping details are invalid' using errcode = '22023';
  end if;
  if pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'full_name',''))) not between 2 and 120
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'phone',''))) not between 6 and 40
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'address',''))) not between 5 and 1000
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'city',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'region',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'country',''))) not between 2 and 80
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'postal_code',''))) > 30 then
    raise exception 'Complete valid delivery details are required' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('manual_bank','manual_wallet') then
    raise exception 'Unsupported payment method' using errcode = '22023';
  end if;
  if p_buyer_note is not null and pg_catalog.char_length(p_buyer_note) > 1000 then
    raise exception 'Order note is too long' using errcode = '22023';
  end if;
  select u.email,u.email_confirmed_at into v_email,v_email_confirmed_at from auth.users u where u.id = v_actor;
  if v_email is null or v_email_confirmed_at is null then raise exception 'A verified account email is required' using errcode = '22023'; end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_items) x(value) group by x.value->>'product_id' having count(*) > 1) then
    raise exception 'Add each product once and adjust its quantity' using errcode = '22023';
  end if;
  perform 1 from public.seller_stores s where s.id=p_store_id and s.status='published' for update;
  if not found then raise exception 'Store is not published' using errcode = 'P0002'; end if;
  select c.platform_fee_bps into v_fee_bps
    from public.seller_store_commerce_settings c where c.store_id=p_store_id;
  if v_fee_bps is null then raise exception 'Seller checkout is not enabled until the platform fee is configured' using errcode = '55000'; end if;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item->>'product_id','') !~ '^[0-9a-fA-F-]{36}$'
       or coalesce(v_item->>'quantity','') !~ '^[1-9][0-9]{0,2}$' then
      raise exception 'Each item needs a valid product ID and quantity' using errcode = '22023';
    end if;
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    if not found then raise exception 'A selected product is unavailable' using errcode = 'P0002'; end if;
    if coalesce(v_product.published_data->>'product_type','') <> 'physical' then
      raise exception 'Digital product checkout is not enabled yet' using errcode = '55000';
    end if;
    if v_count > 0 and v_currency is distinct from (v_product.published_data->>'currency') then
      raise exception 'All products in one order must use the same currency' using errcode = '22023';
    end if;
    v_currency := v_product.published_data->>'currency';
    if v_currency not in ('PKR','USD') then raise exception 'Product currency is invalid' using errcode = '22023'; end if;
    if coalesce(v_product.published_data->>'price','') !~ '^[0-9]+([.][0-9]{1,2})?$' then
      raise exception 'Product price is invalid' using errcode = '22023';
    end if;
    v_price := (v_product.published_data->>'price')::numeric;
    if v_price <= 0 then raise exception 'Product price must be positive' using errcode = '22023'; end if;
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      if coalesce(v_product.published_data->>'inventory','') !~ '^(0|[1-9][0-9]{0,8})$' then
        raise exception 'Product inventory is invalid' using errcode = '22023';
      end if;
      v_inventory := (v_product.published_data->>'inventory')::integer;
      select coalesce(sum(r.quantity),0)::integer into v_reserved
      from public.seller_store_inventory_reservations r
      where r.product_id=v_product.id
        and (r.status='committed' or (r.status='reserved' and r.expires_at > pg_catalog.now()));
      v_available := v_inventory-v_reserved;
      if v_qty > v_available then raise exception 'Not enough inventory for %',v_product.published_data->>'title' using errcode = '23514'; end if;
    else
      v_inventory := null;
    end if;
    v_subtotal := v_subtotal + (v_price*v_qty);
    v_count := v_count+1;
  end loop;
  if v_count <> pg_catalog.jsonb_array_length(p_items) then raise exception 'Order items are invalid' using errcode = '22023'; end if;
  select coalesce(p.flat_fee,0),p.free_shipping_threshold,p.allowed_countries,p.fee_currency
    into v_shipping_fee,v_free_shipping_threshold,v_allowed_countries,v_shipping_currency
    from public.seller_store_shipping_settings p where p.store_id=p_store_id and p.enabled=true;
  v_shipping_country := upper(btrim(coalesce(p_shipping_snapshot->>'country_code',p_shipping_snapshot->>'country')));
  if not found then v_shipping_fee:=0; v_free_shipping_threshold:=null; v_allowed_countries:='{}'; v_shipping_currency:=v_currency; end if;
  if v_shipping_currency is distinct from v_currency then raise exception 'Seller shipping fee currency does not match this product currency' using errcode='22023'; end if;
  if cardinality(v_allowed_countries)>0 and (v_shipping_country is null or not (v_shipping_country=any(v_allowed_countries))) then raise exception 'Seller does not ship to this country' using errcode='22023'; end if;
  if v_free_shipping_threshold is not null and v_subtotal >= v_free_shipping_threshold then v_shipping_fee:=0; end if;
  v_total := v_subtotal + v_shipping_fee;
  v_fee := round(v_subtotal*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,shipping_fee,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_shipping_fee,v_total,
    'awaiting_payment','unpaid',p_payment_method,coalesce(p_shipping_snapshot,'{}'::jsonb),p_buyer_note,
    v_fee_bps,v_fee,v_expires
  ) returning id into v_order_id;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    v_price := (v_product.published_data->>'price')::numeric;
    insert into public.seller_store_order_items(
      order_id,store_id,product_id,product_snapshot,quantity,unit_price,line_total
    ) values (
      v_order_id,p_store_id,v_product.id,v_product.published_data,v_qty,v_price,v_price*v_qty
    );
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      insert into public.seller_store_inventory_reservations(
        store_id,product_id,order_id,quantity,expires_at
      ) values(p_store_id,v_product.id,v_order_id,v_qty,v_expires);
    end if;
  end loop;
  return pg_catalog.jsonb_build_object(
    'success',true,'order_id',v_order_id,'order_number',v_order_number,
    'currency',v_currency,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$;
 then
        raise exception 'Product inventory is invalid' using errcode = '22023';
      end if;
      v_inventory := (v_product.published_data->>'inventory')::integer;
      select coalesce(sum(r.quantity),0)::integer into v_reserved
      from public.seller_store_inventory_reservations r
      where r.product_id=v_product.id
        and (r.status='committed' or (r.status='reserved' and r.expires_at > pg_catalog.now()));
      v_available := v_inventory-v_reserved;
      if v_qty > v_available then raise exception 'Not enough inventory for %',v_product.published_data->>'title' using errcode = '23514'; end if;
    else
      v_inventory := null;
    end if;
    v_subtotal := v_subtotal + (v_price*v_qty);
    v_count := v_count+1;
  end loop;
  if v_count <> pg_catalog.jsonb_array_length(p_items) then raise exception 'Order items are invalid' using errcode = '22023'; end if;
  select coalesce(p.flat_fee,0),p.free_shipping_threshold,p.allowed_countries,p.fee_currency
    into v_shipping_fee,v_free_shipping_threshold,v_allowed_countries,v_shipping_currency
    from public.seller_store_shipping_settings p where p.store_id=p_store_id and p.enabled=true;
  v_shipping_country := upper(btrim(coalesce(p_shipping_snapshot->>'country_code',p_shipping_snapshot->>'country')));
  if not found then v_shipping_fee:=0; v_free_shipping_threshold:=null; v_allowed_countries:='{}'; v_shipping_currency:=v_currency; end if;
  if v_shipping_currency is distinct from v_currency then raise exception 'Seller shipping fee currency does not match this product currency' using errcode='22023'; end if;
  if cardinality(v_allowed_countries)>0 and (v_shipping_country is null or not (v_shipping_country=any(v_allowed_countries))) then raise exception 'Seller does not ship to this country' using errcode='22023'; end if;
  if v_free_shipping_threshold is not null and v_subtotal >= v_free_shipping_threshold then v_shipping_fee:=0; end if;
  v_total := v_subtotal + v_shipping_fee;
  v_fee := round(v_subtotal*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,shipping_total,shipping_fee,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_shipping_fee,v_shipping_fee,v_total,
    'awaiting_payment','unpaid',p_payment_method,coalesce(p_shipping_snapshot,'{}'::jsonb),p_buyer_note,
    v_fee_bps,v_fee,v_expires
  ) returning id into v_order_id;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    v_price := (v_product.published_data->>'price')::numeric;
    insert into public.seller_store_order_items(
      order_id,store_id,product_id,product_snapshot,quantity,unit_price,line_total
    ) values (
      v_order_id,p_store_id,v_product.id,v_product.published_data,v_qty,v_price,v_price*v_qty
    );
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      insert into public.seller_store_inventory_reservations(
        store_id,product_id,order_id,quantity,expires_at
      ) values(p_store_id,v_product.id,v_order_id,v_qty,v_expires);
    end if;
  end loop;
  return pg_catalog.jsonb_build_object(
    'success',true,'order_id',v_order_id,'order_number',v_order_number,
    'currency',v_currency,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$;
) then raise exception 'Use ISO 2-letter country codes' using errcode='22023'; end if;
 select status into v_status from public.seller_stores where id=p_store_id for update;
 if not found or v_status in ('suspended','archived') then raise exception 'Store unavailable' using errcode='P0002'; end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role='owner') then raise exception 'Only the active store owner can change shipping settings' using errcode='42501'; end if;
 insert into public.seller_store_shipping_settings(store_id,enabled,fee_currency,flat_fee,free_shipping_threshold,allowed_countries,updated_at) values(p_store_id,coalesce(p_enabled,false),p_fee_currency,p_flat_fee,p_free_shipping_threshold,coalesce(p_allowed_countries,'{}'),now()) on conflict(store_id) do update set enabled=excluded.enabled,fee_currency=excluded.fee_currency,flat_fee=excluded.flat_fee,free_shipping_threshold=excluded.free_shipping_threshold,allowed_countries=excluded.allowed_countries,updated_at=excluded.updated_at;
 return jsonb_build_object('success',true,'store_id',p_store_id);
end; $$;
revoke all on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) from public,anon;
grant execute on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) to authenticated;
create or replace function public.create_seller_store_order(
  p_store_id uuid,
  p_items jsonb,
  p_shipping_snapshot jsonb default '{}'::jsonb,
  p_payment_method text default 'manual_wallet',
  p_buyer_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_email text;
  v_email_confirmed_at timestamptz;
  v_currency text;
  v_fee_bps integer;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(12,2) := 0;
  v_total numeric(12,2);
  v_shipping_fee numeric(12,2) := 0;
  v_free_shipping_threshold numeric(12,2);
  v_shipping_country text;
  v_allowed_countries text[] := '{}';
  v_shipping_currency text;
  v_fee numeric(12,2);
  v_item jsonb;
  v_product public.seller_store_products%rowtype;
  v_qty integer;
  v_price numeric(12,2);
  v_available integer;
  v_reserved integer;
  v_inventory integer;
  v_expires timestamptz := pg_catalog.now() + interval '20 minutes';
  v_count integer := 0;
begin
  if v_actor is null then raise exception 'Sign in is required to place a seller-store order' using errcode = '28000'; end if;
  if p_store_id is null or p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array'
     or pg_catalog.jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Choose between 1 and 30 products from one store' using errcode = '22023';
  end if;
  if pg_catalog.octet_length(coalesce(p_shipping_snapshot,'{}'::jsonb)::text) > 8192
     or pg_catalog.jsonb_typeof(coalesce(p_shipping_snapshot,'{}'::jsonb)) <> 'object' then
    raise exception 'Shipping details are invalid' using errcode = '22023';
  end if;
  if pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'full_name',''))) not between 2 and 120
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'phone',''))) not between 6 and 40
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'address',''))) not between 5 and 1000
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'city',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'region',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'country',''))) not between 2 and 80
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'postal_code',''))) > 30 then
    raise exception 'Complete valid delivery details are required' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('manual_bank','manual_wallet') then
    raise exception 'Unsupported payment method' using errcode = '22023';
  end if;
  if p_buyer_note is not null and pg_catalog.char_length(p_buyer_note) > 1000 then
    raise exception 'Order note is too long' using errcode = '22023';
  end if;
  select u.email,u.email_confirmed_at into v_email,v_email_confirmed_at from auth.users u where u.id = v_actor;
  if v_email is null or v_email_confirmed_at is null then raise exception 'A verified account email is required' using errcode = '22023'; end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_items) x(value) group by x.value->>'product_id' having count(*) > 1) then
    raise exception 'Add each product once and adjust its quantity' using errcode = '22023';
  end if;
  perform 1 from public.seller_stores s where s.id=p_store_id and s.status='published' for update;
  if not found then raise exception 'Store is not published' using errcode = 'P0002'; end if;
  select c.platform_fee_bps into v_fee_bps
    from public.seller_store_commerce_settings c where c.store_id=p_store_id;
  if v_fee_bps is null then raise exception 'Seller checkout is not enabled until the platform fee is configured' using errcode = '55000'; end if;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item->>'product_id','') !~ '^[0-9a-fA-F-]{36}$'
       or coalesce(v_item->>'quantity','') !~ '^[1-9][0-9]{0,2}$' then
      raise exception 'Each item needs a valid product ID and quantity' using errcode = '22023';
    end if;
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    if not found then raise exception 'A selected product is unavailable' using errcode = 'P0002'; end if;
    if coalesce(v_product.published_data->>'product_type','') <> 'physical' then
      raise exception 'Digital product checkout is not enabled yet' using errcode = '55000';
    end if;
    if v_count > 0 and v_currency is distinct from (v_product.published_data->>'currency') then
      raise exception 'All products in one order must use the same currency' using errcode = '22023';
    end if;
    v_currency := v_product.published_data->>'currency';
    if v_currency not in ('PKR','USD') then raise exception 'Product currency is invalid' using errcode = '22023'; end if;
    if coalesce(v_product.published_data->>'price','') !~ '^[0-9]+([.][0-9]{1,2})?$' then
      raise exception 'Product price is invalid' using errcode = '22023';
    end if;
    v_price := (v_product.published_data->>'price')::numeric;
    if v_price <= 0 then raise exception 'Product price must be positive' using errcode = '22023'; end if;
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      if coalesce(v_product.published_data->>'inventory','') !~ '^(0|[1-9][0-9]{0,8})$' then
        raise exception 'Product inventory is invalid' using errcode = '22023';
      end if;
      v_inventory := (v_product.published_data->>'inventory')::integer;
      select coalesce(sum(r.quantity),0)::integer into v_reserved
      from public.seller_store_inventory_reservations r
      where r.product_id=v_product.id
        and (r.status='committed' or (r.status='reserved' and r.expires_at > pg_catalog.now()));
      v_available := v_inventory-v_reserved;
      if v_qty > v_available then raise exception 'Not enough inventory for %',v_product.published_data->>'title' using errcode = '23514'; end if;
    else
      v_inventory := null;
    end if;
    v_subtotal := v_subtotal + (v_price*v_qty);
    v_count := v_count+1;
  end loop;
  if v_count <> pg_catalog.jsonb_array_length(p_items) then raise exception 'Order items are invalid' using errcode = '22023'; end if;
  select coalesce(p.flat_fee,0),p.free_shipping_threshold,p.allowed_countries,p.fee_currency
    into v_shipping_fee,v_free_shipping_threshold,v_allowed_countries,v_shipping_currency
    from public.seller_store_shipping_settings p where p.store_id=p_store_id and p.enabled=true;
  v_shipping_country := upper(btrim(coalesce(p_shipping_snapshot->>'country_code',p_shipping_snapshot->>'country')));
  if not found then v_shipping_fee:=0; v_free_shipping_threshold:=null; v_allowed_countries:='{}'; v_shipping_currency:=v_currency; end if;
  if v_shipping_currency is distinct from v_currency then raise exception 'Seller shipping fee currency does not match this product currency' using errcode='22023'; end if;
  if cardinality(v_allowed_countries)>0 and not (v_shipping_country=any(v_allowed_countries)) then raise exception 'Seller does not ship to this country' using errcode='22023'; end if;
  if v_free_shipping_threshold is not null and v_subtotal >= v_free_shipping_threshold then v_shipping_fee:=0; end if;
  v_total := v_subtotal + v_shipping_fee;
  v_fee := round(v_subtotal*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,shipping_fee,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_shipping_fee,v_total,
    'awaiting_payment','unpaid',p_payment_method,coalesce(p_shipping_snapshot,'{}'::jsonb),p_buyer_note,
    v_fee_bps,v_fee,v_expires
  ) returning id into v_order_id;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    v_price := (v_product.published_data->>'price')::numeric;
    insert into public.seller_store_order_items(
      order_id,store_id,product_id,product_snapshot,quantity,unit_price,line_total
    ) values (
      v_order_id,p_store_id,v_product.id,v_product.published_data,v_qty,v_price,v_price*v_qty
    );
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      insert into public.seller_store_inventory_reservations(
        store_id,product_id,order_id,quantity,expires_at
      ) values(p_store_id,v_product.id,v_order_id,v_qty,v_expires);
    end if;
  end loop;
  return pg_catalog.jsonb_build_object(
    'success',true,'order_id',v_order_id,'order_number',v_order_number,
    'currency',v_currency,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$$;


) then raise exception 'Use ISO 2-letter country codes' using errcode='22023'; end if;
 select status into v_status from public.seller_stores where id=p_store_id for update;
 if not found or v_status in ('suspended','archived') then raise exception 'Store unavailable' using errcode='P0002'; end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role='owner') then raise exception 'Only the active store owner can change shipping settings' using errcode='42501'; end if;
 insert into public.seller_store_shipping_settings(store_id,enabled,fee_currency,flat_fee,free_shipping_threshold,allowed_countries,updated_at) values(p_store_id,coalesce(p_enabled,false),p_fee_currency,p_flat_fee,p_free_shipping_threshold,coalesce(p_allowed_countries,'{}'),now()) on conflict(store_id) do update set enabled=excluded.enabled,fee_currency=excluded.fee_currency,flat_fee=excluded.flat_fee,free_shipping_threshold=excluded.free_shipping_threshold,allowed_countries=excluded.allowed_countries,updated_at=excluded.updated_at;
 return jsonb_build_object('success',true,'store_id',p_store_id);
end; $$;
revoke all on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) from public,anon;
grant execute on function public.save_seller_store_shipping_settings(uuid,boolean,text,numeric,numeric,text[]) to authenticated;
create or replace function public.create_seller_store_order(
  p_store_id uuid,
  p_items jsonb,
  p_shipping_snapshot jsonb default '{}'::jsonb,
  p_payment_method text default 'manual_wallet',
  p_buyer_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_email text;
  v_email_confirmed_at timestamptz;
  v_currency text;
  v_fee_bps integer;
  v_order_id uuid;
  v_order_number text;
  v_subtotal numeric(12,2) := 0;
  v_total numeric(12,2);
  v_shipping_fee numeric(12,2) := 0;
  v_free_shipping_threshold numeric(12,2);
  v_shipping_country text;
  v_allowed_countries text[] := '{}';
  v_shipping_currency text;
  v_fee numeric(12,2);
  v_item jsonb;
  v_product public.seller_store_products%rowtype;
  v_qty integer;
  v_price numeric(12,2);
  v_available integer;
  v_reserved integer;
  v_inventory integer;
  v_expires timestamptz := pg_catalog.now() + interval '20 minutes';
  v_count integer := 0;
begin
  if v_actor is null then raise exception 'Sign in is required to place a seller-store order' using errcode = '28000'; end if;
  if p_store_id is null or p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array'
     or pg_catalog.jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Choose between 1 and 30 products from one store' using errcode = '22023';
  end if;
  if pg_catalog.octet_length(coalesce(p_shipping_snapshot,'{}'::jsonb)::text) > 8192
     or pg_catalog.jsonb_typeof(coalesce(p_shipping_snapshot,'{}'::jsonb)) <> 'object' then
    raise exception 'Shipping details are invalid' using errcode = '22023';
  end if;
  if pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'full_name',''))) not between 2 and 120
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'phone',''))) not between 6 and 40
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'address',''))) not between 5 and 1000
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'city',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'region',''))) not between 2 and 100
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'country',''))) not between 2 and 80
     or pg_catalog.char_length(pg_catalog.btrim(coalesce(p_shipping_snapshot->>'postal_code',''))) > 30 then
    raise exception 'Complete valid delivery details are required' using errcode = '22023';
  end if;
  if p_payment_method is null or p_payment_method not in ('manual_bank','manual_wallet') then
    raise exception 'Unsupported payment method' using errcode = '22023';
  end if;
  if p_buyer_note is not null and pg_catalog.char_length(p_buyer_note) > 1000 then
    raise exception 'Order note is too long' using errcode = '22023';
  end if;
  select u.email,u.email_confirmed_at into v_email,v_email_confirmed_at from auth.users u where u.id = v_actor;
  if v_email is null or v_email_confirmed_at is null then raise exception 'A verified account email is required' using errcode = '22023'; end if;
  if exists (select 1 from pg_catalog.jsonb_array_elements(p_items) x(value) group by x.value->>'product_id' having count(*) > 1) then
    raise exception 'Add each product once and adjust its quantity' using errcode = '22023';
  end if;
  perform 1 from public.seller_stores s where s.id=p_store_id and s.status='published' for update;
  if not found then raise exception 'Store is not published' using errcode = 'P0002'; end if;
  select c.platform_fee_bps into v_fee_bps
    from public.seller_store_commerce_settings c where c.store_id=p_store_id;
  if v_fee_bps is null then raise exception 'Seller checkout is not enabled until the platform fee is configured' using errcode = '55000'; end if;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object'
       or coalesce(v_item->>'product_id','') !~ '^[0-9a-fA-F-]{36}$'
       or coalesce(v_item->>'quantity','') !~ '^[1-9][0-9]{0,2}$' then
      raise exception 'Each item needs a valid product ID and quantity' using errcode = '22023';
    end if;
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    if not found then raise exception 'A selected product is unavailable' using errcode = 'P0002'; end if;
    if coalesce(v_product.published_data->>'product_type','') <> 'physical' then
      raise exception 'Digital product checkout is not enabled yet' using errcode = '55000';
    end if;
    if v_count > 0 and v_currency is distinct from (v_product.published_data->>'currency') then
      raise exception 'All products in one order must use the same currency' using errcode = '22023';
    end if;
    v_currency := v_product.published_data->>'currency';
    if v_currency not in ('PKR','USD') then raise exception 'Product currency is invalid' using errcode = '22023'; end if;
    if coalesce(v_product.published_data->>'price','') !~ '^[0-9]+([.][0-9]{1,2})?$' then
      raise exception 'Product price is invalid' using errcode = '22023';
    end if;
    v_price := (v_product.published_data->>'price')::numeric;
    if v_price <= 0 then raise exception 'Product price must be positive' using errcode = '22023'; end if;
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      if coalesce(v_product.published_data->>'inventory','') !~ '^(0|[1-9][0-9]{0,8})$' then
        raise exception 'Product inventory is invalid' using errcode = '22023';
      end if;
      v_inventory := (v_product.published_data->>'inventory')::integer;
      select coalesce(sum(r.quantity),0)::integer into v_reserved
      from public.seller_store_inventory_reservations r
      where r.product_id=v_product.id
        and (r.status='committed' or (r.status='reserved' and r.expires_at > pg_catalog.now()));
      v_available := v_inventory-v_reserved;
      if v_qty > v_available then raise exception 'Not enough inventory for %',v_product.published_data->>'title' using errcode = '23514'; end if;
    else
      v_inventory := null;
    end if;
    v_subtotal := v_subtotal + (v_price*v_qty);
    v_count := v_count+1;
  end loop;
  if v_count <> pg_catalog.jsonb_array_length(p_items) then raise exception 'Order items are invalid' using errcode = '22023'; end if;
  select coalesce(p.flat_fee,0),p.free_shipping_threshold,p.allowed_countries,p.fee_currency
    into v_shipping_fee,v_free_shipping_threshold,v_allowed_countries,v_shipping_currency
    from public.seller_store_shipping_settings p where p.store_id=p_store_id and p.enabled=true;
  v_shipping_country := upper(btrim(coalesce(p_shipping_snapshot->>'country_code',p_shipping_snapshot->>'country')));
  if not found then v_shipping_fee:=0; v_free_shipping_threshold:=null; v_allowed_countries:='{}'; v_shipping_currency:=v_currency; end if;
  if v_shipping_currency is distinct from v_currency then raise exception 'Seller shipping fee currency does not match this product currency' using errcode='22023'; end if;
  if cardinality(v_allowed_countries)>0 and (v_shipping_country is null or not (v_shipping_country=any(v_allowed_countries))) then raise exception 'Seller does not ship to this country' using errcode='22023'; end if;
  if v_free_shipping_threshold is not null and v_subtotal >= v_free_shipping_threshold then v_shipping_fee:=0; end if;
  v_total := v_subtotal + v_shipping_fee;
  v_fee := round(v_subtotal*v_fee_bps/10000.0,2);
  v_order_number := 'MZ-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
  insert into public.seller_store_orders(
    store_id,order_number,buyer_user_id,buyer_email,currency,subtotal,shipping_fee,total,
    status,payment_status,payment_method,shipping_snapshot,buyer_note,
    platform_fee_bps_snapshot,platform_fee_amount,reservation_expires_at
  ) values (
    p_store_id,v_order_number,v_actor,v_email,v_currency,v_subtotal,v_shipping_fee,v_total,
    'awaiting_payment','unpaid',p_payment_method,coalesce(p_shipping_snapshot,'{}'::jsonb),p_buyer_note,
    v_fee_bps,v_fee,v_expires
  ) returning id into v_order_id;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.seller_store_products p
      where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id
        and p.status='published' and p.published_data is not null
      for update;
    v_price := (v_product.published_data->>'price')::numeric;
    insert into public.seller_store_order_items(
      order_id,store_id,product_id,product_snapshot,quantity,unit_price,line_total
    ) values (
      v_order_id,p_store_id,v_product.id,v_product.published_data,v_qty,v_price,v_price*v_qty
    );
    if v_product.published_data ? 'inventory' and v_product.published_data->'inventory' <> 'null'::jsonb then
      insert into public.seller_store_inventory_reservations(
        store_id,product_id,order_id,quantity,expires_at
      ) values(p_store_id,v_product.id,v_order_id,v_qty,v_expires);
    end if;
  end loop;
  return pg_catalog.jsonb_build_object(
    'success',true,'order_id',v_order_id,'order_number',v_order_number,
    'currency',v_currency,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,'total',v_total,
    'platform_fee_bps',v_fee_bps,'platform_fee_amount',v_fee,
    'reservation_expires_at',v_expires
  );
end;
$;

create or replace function public.adjust_seller_store_stock(p_store_id uuid,p_product_id uuid,p_quantity_delta integer,p_unit_cost numeric,p_low_stock_threshold integer default 5,p_reason text default null,p_sku text default null,p_barcode text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_product public.seller_store_products%rowtype;v_stock public.seller_store_inventory%rowtype;v_new integer;v_type text;v_average_cost numeric(12,2);v_movement_cost numeric(12,2);
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_quantity_delta is null or p_quantity_delta=0 or p_quantity_delta not between -1000000000 and 1000000000 or p_unit_cost is null or p_unit_cost<0 or p_unit_cost>999999999 or p_low_stock_threshold is null or p_low_stock_threshold<0 or (p_reason is not null and char_length(p_reason)>300) then raise exception 'Stock adjustment details are invalid' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active and m.role in ('owner','manager')) then raise exception 'Stock manager access required' using errcode='42501';end if;
 select * into v_product from public.seller_store_products p where p.id=p_product_id and p.store_id=p_store_id and p.status<>'archived' for update;
 if not found then raise exception 'Product not found' using errcode='P0002';end if;
 select * into v_stock from public.seller_store_inventory i where i.store_id=p_store_id and i.product_id=p_product_id for update;
 if found then v_new:=v_stock.quantity_on_hand+p_quantity_delta;else v_new:=p_quantity_delta;end if;
 if v_new<0 then raise exception 'Insufficient stock for this adjustment' using errcode='22023';end if;
 if v_new < coalesce((select sum(r.quantity) from public.seller_store_inventory_reservations r where r.store_id=p_store_id and r.product_id=p_product_id and r.status='reserved' and r.expires_at>now()),0) then raise exception 'Stock cannot be reduced below quantities reserved for online orders' using errcode='22023';end if;
 if v_stock.id is null then v_average_cost:=p_unit_cost;v_movement_cost:=p_unit_cost;
 elsif p_quantity_delta>0 and v_new>0 then v_average_cost:=round(((v_stock.quantity_on_hand*v_stock.unit_cost)+(p_quantity_delta*p_unit_cost))/v_new,2);v_movement_cost:=p_unit_cost;
 else v_average_cost:=v_stock.unit_cost;v_movement_cost:=v_stock.unit_cost;end if;
 insert into public.seller_store_inventory(store_id,product_id,sku,barcode,quantity_on_hand,unit_cost,low_stock_threshold,updated_at)
 values(p_store_id,p_product_id,nullif(btrim(p_sku),''),nullif(btrim(p_barcode),''),v_new,v_average_cost,p_low_stock_threshold,now())
 on conflict(store_id,product_id) do update set sku=excluded.sku,barcode=excluded.barcode,quantity_on_hand=excluded.quantity_on_hand,unit_cost=excluded.unit_cost,low_stock_threshold=excluded.low_stock_threshold,updated_at=now();
 v_type:=case when v_stock.id is null then 'opening_stock' when p_quantity_delta>0 then 'stock_in' else 'stock_out' end;
 insert into public.seller_store_stock_movements(store_id,product_id,movement_type,quantity_delta,unit_cost,reason,created_by)
 values(p_store_id,p_product_id,v_type,p_quantity_delta,v_movement_cost,nullif(btrim(p_reason),''),v_actor);
 return jsonb_build_object('success',true,'quantity_on_hand',v_new);
end; $$;

create or replace function public.create_seller_store_expense(p_store_id uuid,p_category text,p_description text,p_amount numeric,p_currency text,p_expense_date date default current_date,p_reference text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_id uuid;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_category not in ('rent','utilities','salaries','marketing','packaging','shipping','supplies','software','maintenance','tax','other') or char_length(btrim(coalesce(p_description,''))) not between 2 and 240 or p_amount is null or p_amount<=0 or p_amount>999999999.99 or p_currency not in ('PKR','USD') or p_expense_date is null or (p_reference is not null and char_length(p_reference)>120) then raise exception 'Expense details are invalid' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active and m.role in ('owner','manager')) then raise exception 'Expense manager access required' using errcode='42501';end if;
 insert into public.seller_store_expenses(store_id,category,description,amount,currency,expense_date,reference,created_by)
 values(p_store_id,p_category,btrim(p_description),p_amount,p_currency,p_expense_date,nullif(btrim(p_reference),''),v_actor) returning id into v_id;
 return jsonb_build_object('success',true,'expense_id',v_id);
end; $$;

create or replace function public.create_seller_store_pos_sale(p_store_id uuid,p_items jsonb,p_payment_method text,p_discount numeric default 0,p_tax numeric default 0,p_customer jsonb default '{}'::jsonb,p_note text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_item jsonb;v_product public.seller_store_products%rowtype;v_stock public.seller_store_inventory%rowtype;v_qty integer;v_price numeric(12,2);v_cost numeric(12,2);v_subtotal numeric(12,2):=0;v_currency text;v_sale_id uuid;v_sale_number text;v_customer_id uuid;v_total numeric(12,2);
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active and m.role in ('owner','manager')) then raise exception 'POS access required' using errcode='42501';end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 50 or p_payment_method not in ('cash','card','bank_transfer','wallet','other') or coalesce(p_discount,0)<0 or coalesce(p_tax,0)<0 or (p_note is not null and char_length(p_note)>500) then raise exception 'POS sale details are invalid' using errcode='22023';end if;
 if p_customer is not null and jsonb_typeof(p_customer)<>'object' then raise exception 'Customer details are invalid' using errcode='22023';end if;
 if (select count(*) from jsonb_array_elements(p_items) as item(value))<>(select count(distinct value->>'product_id') from jsonb_array_elements(p_items) as item(value)) then raise exception 'Each product can appear only once per POS sale; combine quantities' using errcode='22023';end if;
 if nullif(btrim(coalesce(p_customer->>'full_name','')),'') is not null then
  if char_length(btrim(p_customer->>'full_name')) not between 2 and 120 then raise exception 'Customer name is invalid' using errcode='22023';end if;
  select id into v_customer_id from public.seller_store_customers c where c.store_id=p_store_id and ((nullif(p_customer->>'phone','') is not null and c.phone=p_customer->>'phone') or (nullif(p_customer->>'email','') is not null and lower(c.email)=lower(p_customer->>'email'))) limit 1;
  if v_customer_id is null then insert into public.seller_store_customers(store_id,full_name,email,phone) values(p_store_id,btrim(p_customer->>'full_name'),nullif(btrim(p_customer->>'email'),''),nullif(btrim(p_customer->>'phone'),'')) returning id into v_customer_id;
  else update public.seller_store_customers set full_name=btrim(p_customer->>'full_name'),updated_at=now() where id=v_customer_id;end if;
 end if;
 for v_item in select value from jsonb_array_elements(p_items) loop
  if coalesce(v_item->>'product_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(v_item->>'quantity','') !~ '^[1-9][0-9]{0,3}$' then raise exception 'POS item is invalid' using errcode='22023';end if;
  v_qty:=(v_item->>'quantity')::integer;
  select * into v_product from public.seller_store_products p where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id and p.status='published' and p.published_data is not null for update;
  if not found then raise exception 'A selected product is unavailable' using errcode='P0002';end if;
  v_price:=(v_product.published_data->>'price')::numeric;
  if v_currency is null then v_currency:=upper(v_product.published_data->>'currency');elsif v_currency<>upper(v_product.published_data->>'currency') then raise exception 'A POS sale must use one currency' using errcode='22023';end if;
  select * into v_stock from public.seller_store_inventory i where i.store_id=p_store_id and i.product_id=v_product.id for update;
  if not found then raise exception 'Add stock and cost details before selling this product' using errcode='55000';end if;
  if v_stock.quantity_on_hand<v_qty then raise exception 'Insufficient stock for %',v_product.published_data->>'title' using errcode='22023';end if;
  v_subtotal:=v_subtotal+(v_price*v_qty);
 end loop;
 if p_discount>v_subtotal or p_tax>999999999 then raise exception 'Discount or tax exceeds allowed amount' using errcode='22023';end if;
 v_total:=v_subtotal-coalesce(p_discount,0)+coalesce(p_tax,0);
 if v_total<=0 then raise exception 'Sale total must be positive' using errcode='22023';end if;
 v_sale_number:='POS-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
 insert into public.seller_store_pos_sales(store_id,sale_number,customer_id,currency,subtotal,discount_total,tax_total,total,payment_method,note,created_by)
 values(p_store_id,v_sale_number,v_customer_id,v_currency,v_subtotal,coalesce(p_discount,0),coalesce(p_tax,0),v_total,p_payment_method,nullif(btrim(p_note),''),v_actor) returning id into v_sale_id;
 for v_item in select value from jsonb_array_elements(p_items) loop
  v_qty:=(v_item->>'quantity')::integer;
  select * into v_product from public.seller_store_products p where p.id=(v_item->>'product_id')::uuid and p.store_id=p_store_id for update;
  select * into v_stock from public.seller_store_inventory i where i.store_id=p_store_id and i.product_id=v_product.id for update;
  v_price:=(v_product.published_data->>'price')::numeric;v_cost:=v_stock.unit_cost;
  insert into public.seller_store_pos_sale_items(sale_id,store_id,product_id,product_snapshot,quantity,unit_price,unit_cost_snapshot,line_total)
  values(v_sale_id,p_store_id,v_product.id,v_product.published_data,v_qty,v_price,v_cost,v_price*v_qty);
  update public.seller_store_inventory set quantity_on_hand=quantity_on_hand-v_qty,updated_at=now() where id=v_stock.id;
  insert into public.seller_store_stock_movements(store_id,product_id,movement_type,quantity_delta,unit_cost,reason,reference_id,created_by)
  values(p_store_id,v_product.id,'pos_sale',-v_qty,v_cost,'POS sale '||v_sale_number,v_sale_id,v_actor);
 end loop;
 return jsonb_build_object('success',true,'sale_id',v_sale_id,'sale_number',v_sale_number,'currency',v_currency,'subtotal',v_subtotal,'discount',coalesce(p_discount,0),'tax',coalesce(p_tax,0),'total',v_total);
end; $$;

create or replace function public.get_seller_business_summary(p_store_id uuid,p_from timestamptz default now()-interval '30 days',p_to timestamptz default now())
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_rows jsonb;v_daily jsonb;v_top_products jsonb;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_from is null or p_to is null or p_from>=p_to or p_to-p_from>interval '366 days' then raise exception 'Choose a valid reporting period up to 366 days' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active and m.role in ('owner','manager','analyst')) then raise exception 'Business reports access required' using errcode='42501';end if;
 with online_sales as (
  select o.id,o.currency,o.subtotal-o.discount_total revenue,coalesce(o.platform_fee_amount,0) platform_fees
  from public.seller_store_orders o where o.store_id=p_store_id and o.payment_status='verified' and o.status not in ('cancelled','refunded') and o.created_at>=p_from and o.created_at<p_to
 ), online as (
  select s.currency,sum(s.revenue) revenue,sum(coalesce(costs.cogs,0)) cogs,sum(coalesce(costs.unknown_cost_revenue,0)) unknown_cost_revenue,sum(s.platform_fees) platform_fees
  from online_sales s left join lateral (select sum(case when i.cost_snapshot_recorded then i.unit_cost_snapshot*i.quantity else 0 end) cogs,sum(case when not i.cost_snapshot_recorded then i.line_total else 0 end) unknown_cost_revenue from public.seller_store_order_items i where i.order_id=s.id) costs on true group by s.currency
 ), pos_sales as (
  select s.id,s.currency,s.subtotal-s.discount_total revenue from public.seller_store_pos_sales s where s.store_id=p_store_id and s.status='paid' and s.created_at>=p_from and s.created_at<p_to
 ), pos as (
  select s.currency,sum(s.revenue) revenue,sum(coalesce(costs.cogs,0)) cogs from pos_sales s left join lateral (select sum(i.unit_cost_snapshot*i.quantity) cogs from public.seller_store_pos_sale_items i where i.sale_id=s.id) costs on true group by s.currency
 ), expenses as (
  select e.currency,sum(e.amount) amount from public.seller_store_expenses e
  where e.store_id=p_store_id and e.expense_date>=p_from::date and e.expense_date<p_to::date group by e.currency
 ), currencies as (
  select currency from online union select currency from pos union select currency from expenses
 ), combined as (
  select c.currency,coalesce(o.revenue,0)+coalesce(p.revenue,0) revenue,
   coalesce(o.cogs,0)+coalesce(p.cogs,0) cogs,coalesce(o.unknown_cost_revenue,0) unknown_cost_revenue,
   coalesce(e.amount,0) expenses,coalesce(o.platform_fees,0) platform_fees
  from currencies c left join online o using(currency) left join pos p using(currency) left join expenses e using(currency)
 )
 select coalesce(jsonb_agg(jsonb_build_object('currency',currency,'revenue',revenue,'cost_of_goods',cogs,'gross_profit',revenue-cogs,'expenses',expenses,'platform_fees',platform_fees,'net_profit',revenue-cogs-expenses-platform_fees,'unknown_cost_revenue',unknown_cost_revenue,'profit_complete',unknown_cost_revenue=0)),'[]'::jsonb)
 into v_rows from combined;
 select coalesce(jsonb_agg(jsonb_build_object('day',day,'currency',currency,'revenue',revenue) order by day desc),'[]'::jsonb)
 into v_daily from (
  select day,currency,sum(revenue) revenue from (
   select o.created_at::date day,o.currency,o.subtotal-o.discount_total revenue
   from public.seller_store_orders o where o.store_id=p_store_id and o.payment_status='verified' and o.status not in ('cancelled','refunded') and o.created_at>=p_from and o.created_at<p_to
   union all
   select s.created_at::date day,s.currency,s.subtotal-s.discount_total revenue
   from public.seller_store_pos_sales s where s.store_id=p_store_id and s.status='paid' and s.created_at>=p_from and s.created_at<p_to
  ) daily_rows group by day,currency
 ) daily_totals;
 select coalesce(jsonb_agg(jsonb_build_object('title',title,'currency',currency,'quantity',quantity,'revenue',revenue) order by quantity desc),'[]'::jsonb)
 into v_top_products from (
  select title,currency,sum(quantity)::integer quantity,sum(revenue) revenue from (
   select coalesce(i.product_snapshot->>'title','Product') title,o.currency,i.quantity,i.line_total revenue
   from public.seller_store_order_items i join public.seller_store_orders o on o.id=i.order_id
   where o.store_id=p_store_id and o.payment_status='verified' and o.status not in ('cancelled','refunded') and o.created_at>=p_from and o.created_at<p_to
   union all
   select coalesce(i.product_snapshot->>'title','Product') title,s.currency,i.quantity,i.line_total revenue
   from public.seller_store_pos_sale_items i join public.seller_store_pos_sales s on s.id=i.sale_id
   where s.store_id=p_store_id and s.status='paid' and s.created_at>=p_from and s.created_at<p_to
  ) product_rows group by title,currency order by sum(quantity) desc limit 10
 ) best_sellers;
 return jsonb_build_object('store_id',p_store_id,'from',p_from,'to',p_to,'currencies',v_rows,'daily_sales',v_daily,'top_products',v_top_products);
end; $$;

revoke all on function public.adjust_seller_store_stock(uuid,uuid,integer,numeric,integer,text,text,text) from public,anon;
revoke all on function public.create_seller_store_expense(uuid,text,text,numeric,text,date,text) from public,anon;
revoke all on function public.create_seller_store_pos_sale(uuid,jsonb,text,numeric,numeric,jsonb,text) from public,anon;
revoke all on function public.get_seller_business_summary(uuid,timestamptz,timestamptz) from public,anon;
grant execute on function public.adjust_seller_store_stock(uuid,uuid,integer,numeric,integer,text,text,text) to authenticated;
grant execute on function public.create_seller_store_expense(uuid,text,text,numeric,text,date,text) to authenticated;
grant execute on function public.create_seller_store_pos_sale(uuid,jsonb,text,numeric,numeric,jsonb,text) to authenticated;
grant execute on function public.get_seller_business_summary(uuid,timestamptz,timestamptz) to authenticated;

comment on table public.seller_store_inventory is 'Store-scoped stock counts, barcode/SKU and purchase cost for seller business management.';
comment on table public.seller_store_expenses is 'Seller-entered operating expenses used in net profit reports.';
comment on table public.seller_store_pos_sales is 'Offline point-of-sale transactions, separate from online storefront orders.';
comment on table public.seller_store_order_status_events is 'Append-only buyer/seller order status timeline.';
