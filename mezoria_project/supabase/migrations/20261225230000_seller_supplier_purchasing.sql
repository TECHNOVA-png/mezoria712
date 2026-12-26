-- MÉZORIA seller supplier and purchasing ledger. Staged migration; not applied to production.
create table if not exists public.seller_store_suppliers (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 name text not null check(char_length(btrim(name)) between 2 and 160),
 phone text check(phone is null or char_length(phone)<=40),
 email text check(email is null or char_length(email)<=254),
 notes text check(notes is null or char_length(notes)<=1000),
 created_at timestamptz not null default now(),
 unique(store_id,id)
);
create index if not exists seller_store_suppliers_store_name_idx on public.seller_store_suppliers(store_id,lower(name));
create table if not exists public.seller_store_purchases (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 supplier_id uuid not null references public.seller_store_suppliers(id) on delete restrict,
 purchase_number text not null unique,
 currency text not null check(currency in ('PKR','USD')),
 subtotal numeric(12,2) not null check(subtotal>0),
 paid_amount numeric(12,2) not null default 0 check(paid_amount>=0 and paid_amount<=subtotal),
 purchase_date date not null default current_date,
 reference text check(reference is null or char_length(reference)<=120),
 notes text check(notes is null or char_length(notes)<=1000),
 created_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now()
);
create index if not exists seller_store_purchases_store_date_idx on public.seller_store_purchases(store_id,purchase_date desc);
create table if not exists public.seller_store_purchase_items (
 id uuid primary key default gen_random_uuid(),
 purchase_id uuid not null references public.seller_store_purchases(id) on delete restrict,
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 product_id uuid not null references public.seller_store_products(id) on delete restrict,
 quantity integer not null check(quantity between 1 and 1000000),
 unit_cost numeric(12,2) not null check(unit_cost>=0),
 line_total numeric(12,2) generated always as (quantity*unit_cost) stored,
 created_at timestamptz not null default now()
);
create index if not exists seller_store_purchase_items_purchase_idx on public.seller_store_purchase_items(purchase_id);
alter table public.seller_store_suppliers enable row level security;
alter table public.seller_store_purchases enable row level security;
alter table public.seller_store_purchase_items enable row level security;
revoke all on public.seller_store_suppliers,public.seller_store_purchases,public.seller_store_purchase_items from public,anon,authenticated;
grant select on public.seller_store_suppliers,public.seller_store_purchases,public.seller_store_purchase_items to authenticated;
grant all on public.seller_store_suppliers,public.seller_store_purchases,public.seller_store_purchase_items to service_role;
create policy "Store members read suppliers" on public.seller_store_suppliers for select to authenticated using(private.is_active_seller_store_member(store_id));
create policy "Store members read purchases" on public.seller_store_purchases for select to authenticated using(private.is_active_seller_store_member(store_id));
create policy "Store members read purchase items" on public.seller_store_purchase_items for select to authenticated using(private.is_active_seller_store_member(store_id));

create or replace function public.receive_seller_store_purchase(
 p_store_id uuid,p_supplier_name text,p_supplier_phone text,p_supplier_email text,
 p_currency text,p_items jsonb,p_paid_amount numeric default 0,p_purchase_date date default current_date,
 p_reference text default null,p_notes text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid();v_role text;v_supplier uuid;v_purchase uuid;v_number text;
 v_item jsonb;v_product uuid;v_qty integer;v_cost numeric(12,2);v_old_qty integer;v_old_cost numeric(12,2);
 v_subtotal numeric(12,2):=0;v_currency text;v_title text;v_count integer:=0;
begin
 if v_user is null then raise exception 'Sign in required';end if;
 if char_length(btrim(coalesce(p_supplier_name,''))) not between 2 and 160 then raise exception 'Enter a valid supplier name';end if;
 if p_currency not in ('PKR','USD') or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 100 then raise exception 'Invalid purchase details';end if;
 select m.role into v_role from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_user and m.is_active for update;
 if coalesce(v_role,'') not in ('owner','manager') then raise exception 'Only store owners and managers can receive purchases';end if;
 select s.id into v_supplier from public.seller_store_suppliers s where s.store_id=p_store_id and lower(s.name)=lower(btrim(p_supplier_name)) and coalesce(s.phone,'')=coalesce(nullif(btrim(p_supplier_phone),''),'') limit 1;
 if v_supplier is null then
  insert into public.seller_store_suppliers(store_id,name,phone,email) values(p_store_id,btrim(p_supplier_name),nullif(btrim(p_supplier_phone),''),nullif(lower(btrim(p_supplier_email)),'')) returning id into v_supplier;
 end if;
 for v_item in select value from jsonb_array_elements(p_items) loop
  v_product:=(v_item->>'product_id')::uuid;v_qty:=(v_item->>'quantity')::integer;v_cost:=(v_item->>'unit_cost')::numeric;
  if v_qty not between 1 and 1000000 or v_cost<0 or v_cost>9999999999 then raise exception 'Invalid purchase item quantity or cost';end if;
  select p.published_data->>'currency',p.published_data->>'title' into v_currency,v_title from public.seller_store_products p where p.id=v_product and p.store_id=p_store_id and p.status='published' for update;
  if not found or coalesce(v_currency,'PKR')<>p_currency then raise exception 'Product not found or currency does not match purchase';end if;
  v_subtotal:=v_subtotal+(v_qty*v_cost);v_count:=v_count+1;
 end loop;
 if v_subtotal<=0 or p_paid_amount<0 or p_paid_amount>v_subtotal then raise exception 'Paid amount must be between zero and purchase total';end if;
 v_number:='PUR-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10));
 insert into public.seller_store_purchases(store_id,supplier_id,purchase_number,currency,subtotal,paid_amount,purchase_date,reference,notes,created_by)
 values(p_store_id,v_supplier,v_number,p_currency,v_subtotal,p_paid_amount,coalesce(p_purchase_date,current_date),nullif(btrim(p_reference),''),nullif(btrim(p_notes),''),v_user) returning id into v_purchase;
 for v_item in select value from jsonb_array_elements(p_items) loop
  v_product:=(v_item->>'product_id')::uuid;v_qty:=(v_item->>'quantity')::integer;v_cost:=(v_item->>'unit_cost')::numeric;
  select quantity_on_hand,unit_cost into v_old_qty,v_old_cost from public.seller_store_inventory where store_id=p_store_id and product_id=v_product for update;
  if not found then
   insert into public.seller_store_inventory(store_id,product_id,quantity_on_hand,unit_cost) values(p_store_id,v_product,v_qty,v_cost);
  else
   update public.seller_store_inventory set quantity_on_hand=v_old_qty+v_qty,
    unit_cost=case when v_old_qty+v_qty=0 then v_cost else round(((v_old_qty*v_old_cost)+(v_qty*v_cost))/(v_old_qty+v_qty),2) end,updated_at=now()
   where store_id=p_store_id and product_id=v_product;
  end if;
  insert into public.seller_store_purchase_items(purchase_id,store_id,product_id,quantity,unit_cost) values(v_purchase,p_store_id,v_product,v_qty,v_cost);
  insert into public.seller_store_stock_movements(store_id,product_id,movement_type,quantity_delta,unit_cost,reason,reference_id,created_by)
  values(p_store_id,v_product,'stock_in',v_qty,v_cost,'Supplier purchase '||v_number,v_purchase,v_user);
 end loop;
 return jsonb_build_object('success',true,'purchase_id',v_purchase,'purchase_number',v_number,'subtotal',v_subtotal,'paid_amount',p_paid_amount,'balance_due',v_subtotal-p_paid_amount,'items_count',v_count);
end; $$;
revoke all on function public.receive_seller_store_purchase(uuid,text,text,text,text,jsonb,numeric,date,text,text) from public,anon;
grant execute on function public.receive_seller_store_purchase(uuid,text,text,text,text,jsonb,numeric,date,text,text) to authenticated;
