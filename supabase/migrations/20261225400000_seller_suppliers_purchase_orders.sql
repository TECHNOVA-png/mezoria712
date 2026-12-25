-- Supplier directory and purchase orders with atomic receiving into seller inventory.
create table if not exists public.seller_store_suppliers(
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 name text not null check(char_length(btrim(name)) between 2 and 120),
 contact_name text check(contact_name is null or char_length(contact_name)<=120),
 email text check(email is null or char_length(email)<=254),
 phone text check(phone is null or char_length(phone)<=40),
 notes text check(notes is null or char_length(notes)<=1000),
 status text not null default 'active' check(status in('active','archived')),
 created_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(store_id,id)
);
create index if not exists seller_store_suppliers_active_idx on public.seller_store_suppliers(store_id,status,name);
alter table public.seller_store_suppliers enable row level security;
revoke all on public.seller_store_suppliers from public,anon,authenticated;
grant select on public.seller_store_suppliers to authenticated;
grant all on public.seller_store_suppliers to service_role;
create policy "Store team reads suppliers" on public.seller_store_suppliers for select to authenticated using(
 (select private.is_admin()) or exists(select 1 from public.seller_store_memberships m where m.store_id=seller_store_suppliers.store_id
 and m.user_id=(select auth.uid()) and m.is_active=true and m.role in('owner','manager','catalog_editor','analyst')));

create table if not exists public.seller_store_purchase_orders(
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 supplier_id uuid not null references public.seller_store_suppliers(id) on delete restrict,
 order_number text not null check(char_length(btrim(order_number)) between 2 and 40),
 status text not null default 'draft' check(status in('draft','ordered','partially_received','received','cancelled')),
 expected_at date,
 notes text check(notes is null or char_length(notes)<=1000),
 created_by uuid references auth.users(id) on delete set null,
 ordered_at timestamptz,
 received_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(store_id,order_number),
 unique(store_id,id)
);
create index if not exists seller_store_purchase_orders_recent_idx on public.seller_store_purchase_orders(store_id,created_at desc);
alter table public.seller_store_purchase_orders enable row level security;
revoke all on public.seller_store_purchase_orders from public,anon,authenticated;
grant select on public.seller_store_purchase_orders to authenticated;
grant all on public.seller_store_purchase_orders to service_role;
create policy "Store team reads purchase orders" on public.seller_store_purchase_orders for select to authenticated using(
 (select private.is_admin()) or exists(select 1 from public.seller_store_memberships m where m.store_id=seller_store_purchase_orders.store_id
 and m.user_id=(select auth.uid()) and m.is_active=true and m.role in('owner','manager','catalog_editor','analyst')));

create table if not exists public.seller_store_purchase_order_items(
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 purchase_order_id uuid not null references public.seller_store_purchase_orders(id) on delete cascade,
 product_id uuid not null references public.seller_store_products(id) on delete restrict,
 variant_id uuid references public.seller_store_product_variants(id) on delete restrict,
 quantity_ordered integer not null check(quantity_ordered between 1 and 1000000),
 quantity_received integer not null default 0 check(quantity_received between 0 and 1000000),
 unit_cost numeric(12,2) check(unit_cost is null or unit_cost>=0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(quantity_received<=quantity_ordered),
 unique(purchase_order_id,product_id,variant_id)
);
create index if not exists seller_store_purchase_order_items_order_idx on public.seller_store_purchase_order_items(store_id,purchase_order_id);
alter table public.seller_store_purchase_order_items enable row level security;
revoke all on public.seller_store_purchase_order_items from public,anon,authenticated;
grant select on public.seller_store_purchase_order_items to authenticated;
grant all on public.seller_store_purchase_order_items to service_role;
create policy "Store team reads purchase order items" on public.seller_store_purchase_order_items for select to authenticated using(
 (select private.is_admin()) or exists(select 1 from public.seller_store_memberships m where m.store_id=seller_store_purchase_order_items.store_id
 and m.user_id=(select auth.uid()) and m.is_active=true and m.role in('owner','manager','catalog_editor','analyst')));

create or replace function public.save_seller_store_supplier(
 p_store_id uuid,p_supplier_id uuid,p_name text,p_contact_name text,p_email text,p_phone text,p_notes text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_id uuid;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_name is null or char_length(btrim(p_name)) not between 2 and 120
  or (p_contact_name is not null and char_length(p_contact_name)>120)
  or (p_email is not null and (char_length(p_email)>254 or p_email!~*'^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'))
  or (p_phone is not null and char_length(p_phone)>40) or (p_notes is not null and char_length(p_notes)>1000) then
  raise exception 'Enter valid supplier details' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor
  and m.is_active=true and m.role in('owner','manager','catalog_editor')) then
  raise exception 'Active catalogue editor access is required' using errcode='42501';end if;
 if p_supplier_id is null then
  insert into public.seller_store_suppliers(store_id,name,contact_name,email,phone,notes,created_by)
  values(p_store_id,btrim(p_name),nullif(btrim(coalesce(p_contact_name,'')),''),nullif(btrim(coalesce(p_email,'')),''),nullif(btrim(coalesce(p_phone,'')),''),nullif(btrim(coalesce(p_notes,'')),''),v_actor)
  returning id into v_id;
 else
  update public.seller_store_suppliers set name=btrim(p_name),contact_name=nullif(btrim(coalesce(p_contact_name,'')),''),
   email=nullif(btrim(coalesce(p_email,'')),''),phone=nullif(btrim(coalesce(p_phone,'')),''),notes=nullif(btrim(coalesce(p_notes,'')),''),
   updated_at=now() where id=p_supplier_id and store_id=p_store_id and status='active' returning id into v_id;
  if v_id is null then raise exception 'Supplier not found or archived' using errcode='P0002';end if;
 end if;
 return jsonb_build_object('success',true,'supplier_id',v_id);
end;$$;

create or replace function public.create_seller_store_purchase_order(
 p_store_id uuid,p_supplier_id uuid,p_order_number text,p_expected_at date,p_notes text,p_items jsonb
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_order uuid;v_item jsonb;v_product uuid;v_variant uuid;v_qty integer;v_cost numeric;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_supplier_id is null or p_order_number is null or char_length(btrim(p_order_number)) not between 2 and 40
  or p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 100
  or (p_notes is not null and char_length(p_notes)>1000) then raise exception 'Enter valid purchase order details and 1–100 lines' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role in('owner','manager','catalog_editor'))
  or not exists(select 1 from public.seller_store_suppliers s where s.id=p_supplier_id and s.store_id=p_store_id and s.status='active') then
  raise exception 'Active store catalogue access and supplier are required' using errcode='42501';end if;
 insert into public.seller_store_purchase_orders(store_id,supplier_id,order_number,expected_at,notes,created_by)
 values(p_store_id,p_supplier_id,btrim(p_order_number),p_expected_at,nullif(btrim(coalesce(p_notes,'')),''),v_actor) returning id into v_order;
 for v_item in select value from jsonb_array_elements(p_items) loop
  v_product:=(v_item->>'product_id')::uuid;
  v_variant:=nullif(v_item->>'variant_id','')::uuid;
  v_qty:=(v_item->>'quantity')::integer;
  v_cost:=nullif(v_item->>'unit_cost','')::numeric;
  if v_qty not between 1 and 1000000 or (v_cost is not null and v_cost<0) or not exists(
   select 1 from public.seller_store_products p where p.id=v_product and p.store_id=p_store_id and p.status<>'archived' and p.draft_data->>'product_type'='physical') then
   raise exception 'Invalid physical product, quantity or unit cost' using errcode='22023';end if;
  if v_variant is not null and not exists(select 1 from public.seller_store_product_variants v where v.id=v_variant and v.product_id=v_product and v.store_id=p_store_id and v.status<>'archived') then
   raise exception 'Purchase order SKU does not belong to the selected product' using errcode='22023';end if;
  insert into public.seller_store_purchase_order_items(store_id,purchase_order_id,product_id,variant_id,quantity_ordered,unit_cost)
  values(p_store_id,v_order,v_product,v_variant,v_qty,v_cost);
 end loop;
 return jsonb_build_object('success',true,'purchase_order_id',v_order);
end;$$;

create or replace function public.set_seller_store_purchase_order_status(p_store_id uuid,p_order_id uuid,p_status text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_status not in('ordered','cancelled') then raise exception 'Only ordered or cancelled transitions are allowed here' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=auth.uid()
  and m.is_active=true and m.role in('owner','manager')) then raise exception 'Owner or manager access is required' using errcode='42501';end if;
 update public.seller_store_purchase_orders set status=p_status,ordered_at=case when p_status='ordered' then now() else ordered_at end,updated_at=now()
 where id=p_order_id and store_id=p_store_id and status='draft';
 if not found then raise exception 'Purchase order is not an editable draft' using errcode='55000';end if;
 return jsonb_build_object('success',true,'status',p_status);
end;$$;

create or replace function public.receive_seller_store_purchase_order_item(
 p_store_id uuid,p_order_id uuid,p_item_id uuid,p_quantity integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_item public.seller_store_purchase_order_items%rowtype;v_order public.seller_store_purchase_orders%rowtype;
 v_previous integer;v_next integer;v_remaining integer;v_status text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_order_id is null or p_item_id is null or p_quantity is null or p_quantity not between 1 and 1000000 then
  raise exception 'Enter a valid received quantity' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor
  and m.is_active=true and m.role in('owner','manager','catalog_editor')) then raise exception 'Catalogue editor access is required' using errcode='42501';end if;
 select * into v_order from public.seller_store_purchase_orders where id=p_order_id and store_id=p_store_id for update;
 if not found or v_order.status not in('ordered','partially_received') then raise exception 'Purchase order is not open for receiving' using errcode='55000';end if;
 select * into v_item from public.seller_store_purchase_order_items where id=p_item_id and purchase_order_id=p_order_id and store_id=p_store_id for update;
 if not found or p_quantity>v_item.quantity_ordered-v_item.quantity_received then raise exception 'Received quantity exceeds outstanding quantity' using errcode='22023';end if;
 if v_item.variant_id is not null then
  select inventory into v_previous from public.seller_store_product_variants where id=v_item.variant_id and store_id=p_store_id and product_id=v_item.product_id and status<>'archived' for update;
  if not found then raise exception 'SKU variant not found' using errcode='P0002';end if;
  v_next:=v_previous+p_quantity;
  update public.seller_store_product_variants set inventory=v_next,updated_at=now() where id=v_item.variant_id;
  insert into public.seller_store_variant_inventory_movements(store_id,product_id,variant_id,actor_user_id,quantity_change,previous_quantity,new_quantity,reason,note)
  values(p_store_id,v_item.product_id,v_item.variant_id,v_actor,p_quantity,v_previous,v_next,'restock','Purchase order '||v_order.order_number);
 else
  select (draft_data->>'inventory')::integer into v_previous from public.seller_store_products where id=v_item.product_id and store_id=p_store_id and status<>'archived' for update;
  if not found or v_previous is null then raise exception 'Tracked product inventory is required' using errcode='22023';end if;
  v_next:=v_previous+p_quantity;
  update public.seller_store_products set draft_data=jsonb_set(draft_data,'{inventory}',to_jsonb(v_next),true),
   published_data=case when published_data is null then null else jsonb_set(published_data,'{inventory}',to_jsonb(v_next),true) end,updated_at=now()
  where id=v_item.product_id and store_id=p_store_id;
  insert into public.seller_store_inventory_movements(store_id,product_id,actor_user_id,quantity_change,previous_quantity,new_quantity,reason,note)
  values(p_store_id,v_item.product_id,v_actor,p_quantity,v_previous,v_next,'restock','Purchase order '||v_order.order_number);
 end if;
 update public.seller_store_purchase_order_items set quantity_received=quantity_received+p_quantity,updated_at=now() where id=p_item_id;
 select sum(quantity_ordered-quantity_received) into v_remaining from public.seller_store_purchase_order_items where purchase_order_id=p_order_id;
 v_status:=case when coalesce(v_remaining,0)=0 then 'received' else 'partially_received' end;
 update public.seller_store_purchase_orders set status=v_status,received_at=case when v_status='received' then now() else null end,updated_at=now()
 where id=p_order_id;
 return jsonb_build_object('success',true,'received',p_quantity,'new_stock',v_next,'order_status',v_status);
end;$$;

revoke all on function public.save_seller_store_supplier(uuid,uuid,text,text,text,text,text) from public,anon;
revoke all on function public.create_seller_store_purchase_order(uuid,uuid,text,date,text,jsonb) from public,anon;
revoke all on function public.set_seller_store_purchase_order_status(uuid,uuid,text) from public,anon;
revoke all on function public.receive_seller_store_purchase_order_item(uuid,uuid,uuid,integer) from public,anon;
grant execute on function public.save_seller_store_supplier(uuid,uuid,text,text,text,text,text) to authenticated;
grant execute on function public.create_seller_store_purchase_order(uuid,uuid,text,date,text,jsonb) to authenticated;
grant execute on function public.set_seller_store_purchase_order_status(uuid,uuid,text) to authenticated;
grant execute on function public.receive_seller_store_purchase_order_item(uuid,uuid,uuid,integer) to authenticated;
