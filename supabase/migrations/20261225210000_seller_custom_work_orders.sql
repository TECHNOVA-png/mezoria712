-- Custom apparel and made-to-order work orders with measurements and balance tracking.
-- STAGED ONLY; not applied to production.
create table if not exists public.seller_store_work_orders (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 work_order_number text not null unique,
 customer_id uuid references public.seller_store_customers(id) on delete set null,
 customer_name text not null check(char_length(btrim(customer_name)) between 2 and 120),
 customer_phone text not null check(char_length(btrim(customer_phone)) between 6 and 40),
 garment_type text not null check(char_length(btrim(garment_type)) between 2 and 120),
 due_date date,
 currency text not null check(currency in ('PKR','USD')),
 total_amount numeric(12,2) not null check(total_amount>0),
 amount_paid numeric(12,2) not null default 0 check(amount_paid>=0 and amount_paid<=total_amount),
 balance_due numeric(12,2) generated always as (total_amount-amount_paid) stored,
 measurements jsonb not null default '{}'::jsonb check(octet_length(measurements::text)<=8192),
 status text not null default 'pending' check(status in ('pending','in_progress','ready','completed','cancelled')),
 notes text check(notes is null or char_length(notes)<=1000),
 created_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists seller_store_work_orders_store_status_idx on public.seller_store_work_orders(store_id,status,due_date);
create index if not exists seller_store_work_orders_customer_idx on public.seller_store_work_orders(customer_id,created_at desc);
create table if not exists public.seller_store_work_order_payments (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 work_order_id uuid not null references public.seller_store_work_orders(id) on delete restrict,
 amount numeric(12,2) not null check(amount>0),
 currency text not null check(currency in ('PKR','USD')),
 payment_method text not null check(payment_method in ('cash','bank_transfer','wallet','other')),
 reference text check(reference is null or char_length(reference)<=120),
 received_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now()
);
create index if not exists seller_store_work_order_payments_order_idx on public.seller_store_work_order_payments(work_order_id,created_at);
alter table public.seller_store_work_orders enable row level security;
alter table public.seller_store_work_order_payments enable row level security;
revoke all on public.seller_store_work_orders,public.seller_store_work_order_payments from public,anon,authenticated;
grant select on public.seller_store_work_orders,public.seller_store_work_order_payments to authenticated;
grant all on public.seller_store_work_orders,public.seller_store_work_order_payments to service_role;
create policy "Store members read custom work orders" on public.seller_store_work_orders for select to authenticated using(private.is_active_seller_store_member(store_id));
create policy "Store members read custom work order payments" on public.seller_store_work_order_payments for select to authenticated using(private.is_active_seller_store_member(store_id));

create or replace function public.create_seller_store_work_order(
 p_store_id uuid,p_customer_name text,p_customer_phone text,p_garment_type text,
 p_currency text,p_total_amount numeric,p_advance_amount numeric default 0,
 p_due_date date default null,p_measurements jsonb default '{}'::jsonb,p_notes text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_customer_id uuid;v_order_id uuid;v_number text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active and m.role in ('owner','manager')) then raise exception 'Custom order manager access required' using errcode='42501';end if;
 if char_length(btrim(coalesce(p_customer_name,''))) not between 2 and 120 or char_length(btrim(coalesce(p_customer_phone,''))) not between 6 and 40
  or char_length(btrim(coalesce(p_garment_type,''))) not between 2 and 120 or p_currency is null or p_currency not in ('PKR','USD')
  or p_total_amount is null or p_total_amount<=0 or p_total_amount>999999999.99 or coalesce(p_advance_amount,0)<0 or coalesce(p_advance_amount,0)>p_total_amount
  or (p_due_date is not null and p_due_date<current_date) or jsonb_typeof(coalesce(p_measurements,'{}'::jsonb))<>'object'
  or octet_length(coalesce(p_measurements,'{}'::jsonb)::text)>8192 or (p_notes is not null and char_length(p_notes)>1000) then
  raise exception 'Custom order details are invalid' using errcode='22023';
 end if;
 select id into v_customer_id from public.seller_store_customers c where c.store_id=p_store_id and c.phone=btrim(p_customer_phone) limit 1;
 if v_customer_id is null then
  insert into public.seller_store_customers(store_id,full_name,phone) values(p_store_id,btrim(p_customer_name),btrim(p_customer_phone)) returning id into v_customer_id;
 else update public.seller_store_customers set full_name=btrim(p_customer_name),updated_at=now() where id=v_customer_id;end if;
 v_number:='WO-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,12));
 insert into public.seller_store_work_orders(store_id,work_order_number,customer_id,customer_name,customer_phone,garment_type,due_date,currency,total_amount,amount_paid,measurements,notes,created_by)
 values(p_store_id,v_number,v_customer_id,btrim(p_customer_name),btrim(p_customer_phone),btrim(p_garment_type),p_due_date,p_currency,p_total_amount,coalesce(p_advance_amount,0),coalesce(p_measurements,'{}'::jsonb),nullif(btrim(coalesce(p_notes,'')),''),v_actor)
 returning id into v_order_id;
 if coalesce(p_advance_amount,0)>0 then
  insert into public.seller_store_work_order_payments(store_id,work_order_id,amount,currency,payment_method,reference,received_by)
  values(p_store_id,v_order_id,p_advance_amount,p_currency,'cash','Advance payment',v_actor);
 end if;
 return jsonb_build_object('success',true,'work_order_id',v_order_id,'work_order_number',v_number,'balance_due',p_total_amount-coalesce(p_advance_amount,0));
end; $$;

create or replace function public.update_seller_store_work_order(
 p_work_order_id uuid,p_new_status text,p_payment_amount numeric default 0,
 p_payment_method text default 'cash',p_payment_reference text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_order public.seller_store_work_orders%rowtype;v_balance numeric(12,2);v_status text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_new_status is null or p_new_status not in ('pending','in_progress','ready','completed','cancelled') or coalesce(p_payment_amount,0)<0 or (p_payment_reference is not null and char_length(p_payment_reference)>120) then raise exception 'Work order update is invalid' using errcode='22023';end if;
 select * into v_order from public.seller_store_work_orders where id=p_work_order_id for update;
 if not found then raise exception 'Work order not found' using errcode='P0002';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=v_order.store_id and m.user_id=v_actor and m.is_active and m.role in ('owner','manager')) then raise exception 'Custom order manager access required' using errcode='42501';end if;
 if v_order.status in ('completed','cancelled') then raise exception 'This work order is already closed' using errcode='55000';end if;
 if p_payment_amount>0 then
  if p_payment_method is null or p_payment_method not in ('cash','bank_transfer','wallet','other') then raise exception 'Payment method is invalid' using errcode='22023';end if;
  if p_payment_amount>v_order.balance_due then raise exception 'Payment exceeds the outstanding balance' using errcode='22023';end if;
  insert into public.seller_store_work_order_payments(store_id,work_order_id,amount,currency,payment_method,reference,received_by)
  values(v_order.store_id,v_order.id,p_payment_amount,v_order.currency,p_payment_method,nullif(btrim(coalesce(p_payment_reference,'')),''),v_actor);
  update public.seller_store_work_orders set amount_paid=amount_paid+p_payment_amount,updated_at=now() where id=v_order.id returning * into v_order;
 end if;
 if p_new_status='cancelled' and v_order.amount_paid>0 then raise exception 'A work order with collected money needs a refund before cancellation' using errcode='55000';end if;
 if p_new_status='pending' and v_order.status<>'pending' then raise exception 'A work order cannot return to pending' using errcode='55000';end if;
 if p_new_status='in_progress' and v_order.status<>'pending' then raise exception 'Only pending work orders can be started' using errcode='55000';end if;
 if p_new_status='ready' and v_order.status<>'in_progress' then raise exception 'Only in-progress work orders can be marked ready' using errcode='55000';end if;
 if p_new_status='completed' and (v_order.status<>'ready' or v_order.balance_due>0) then raise exception 'Collect the full balance before completing a ready work order' using errcode='55000';end if;
 update public.seller_store_work_orders set status=p_new_status,updated_at=now() where id=v_order.id;
 select balance_due into v_balance from public.seller_store_work_orders where id=v_order.id;
 return jsonb_build_object('success',true,'work_order_id',v_order.id,'status',p_new_status,'balance_due',v_balance);
end; $$;

revoke all on function public.create_seller_store_work_order(uuid,text,text,text,text,numeric,numeric,date,jsonb,text) from public,anon;
revoke all on function public.update_seller_store_work_order(uuid,text,numeric,text,text) from public,anon;
grant execute on function public.create_seller_store_work_order(uuid,text,text,text,text,numeric,numeric,date,jsonb,text) to authenticated;
grant execute on function public.update_seller_store_work_order(uuid,text,numeric,text,text) to authenticated;
