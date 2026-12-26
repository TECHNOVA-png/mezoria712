-- Seller-owned stock adjustment journal with atomic, auditable quantity changes.
create table if not exists public.seller_store_inventory_movements(
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 product_id uuid not null references public.seller_store_products(id) on delete restrict,
 actor_user_id uuid references auth.users(id) on delete set null,
 quantity_change integer not null check(quantity_change<>0 and quantity_change between -100000 and 100000),
 previous_quantity integer not null check(previous_quantity>=0),
 new_quantity integer not null check(new_quantity>=0),
 reason text not null check(reason in('restock','damage','stocktake','return','correction')),
 note text check(note is null or char_length(note)<=300),
 created_at timestamptz not null default now(),
 check(new_quantity=previous_quantity+quantity_change)
);
create index if not exists seller_store_inventory_movements_product_recent_idx
 on public.seller_store_inventory_movements(store_id,product_id,created_at desc);
alter table public.seller_store_inventory_movements enable row level security;
revoke all on public.seller_store_inventory_movements from public,anon,authenticated;
grant select on public.seller_store_inventory_movements to authenticated;
grant all on public.seller_store_inventory_movements to service_role;
create policy "Authorized store team reads stock movement history"
 on public.seller_store_inventory_movements for select to authenticated
 using((select private.is_admin()) or exists(
  select 1 from public.seller_store_memberships m where m.store_id=seller_store_inventory_movements.store_id
   and m.user_id=(select auth.uid()) and m.is_active=true
   and m.role in('owner','manager','catalog_editor','analyst')
 ));
create or replace function private.prevent_seller_inventory_movement_mutation()
returns trigger language plpgsql security definer set search_path='' as $$
begin raise exception 'Inventory movement history is immutable' using errcode='55000';end;$$;
create trigger seller_store_inventory_movement_immutable
 before update or delete on public.seller_store_inventory_movements
 for each row execute function private.prevent_seller_inventory_movement_mutation();

create or replace function public.adjust_seller_store_product_inventory(
 p_store_id uuid,p_product_id uuid,p_delta integer,p_reason text,p_note text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid:=auth.uid();v_product public.seller_store_products%rowtype;
 v_previous integer;v_next integer;v_movement uuid;v_data jsonb;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_product_id is null or p_delta is null or p_delta=0
  or p_delta not between -100000 and 100000 or p_reason is null or p_reason not in('restock','damage','stocktake','return','correction')
  or (p_note is not null and char_length(p_note)>300) then
  raise exception 'Enter a valid stock adjustment, reason and note' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id
  and m.user_id=v_actor and m.is_active=true and m.role in('owner','manager','catalog_editor')) then
  raise exception 'Active catalogue editor access is required' using errcode='42501';end if;
 select * into v_product from public.seller_store_products
  where id=p_product_id and store_id=p_store_id and status<>'archived' for update;
 if not found then raise exception 'Store product not found' using errcode='P0002';end if;
 if coalesce(v_product.draft_data->>'product_type','')<>'physical' then
  raise exception 'Stock adjustments are available for physical products only' using errcode='22023';end if;
 if coalesce(v_product.draft_data->>'inventory','') !~ '^(0|[1-9][0-9]{0,8})$' then
  raise exception 'Set a tracked inventory quantity in the product draft first' using errcode='55000';end if;
 v_previous:=(v_product.draft_data->>'inventory')::integer;
 v_next:=v_previous+p_delta;
 if v_next<0 then raise exception 'Stock cannot become negative' using errcode='23514';end if;
 v_data:=jsonb_set(v_product.draft_data,'{inventory}',to_jsonb(v_next),true);
 update public.seller_store_products set draft_data=v_data,
  published_data=case when status='published' and published_data is not null
   then jsonb_set(published_data,'{inventory}',to_jsonb(v_next),true) else published_data end,
  updated_at=now()
 where id=p_product_id;
 insert into public.seller_store_inventory_movements(store_id,product_id,actor_user_id,
  quantity_change,previous_quantity,new_quantity,reason,note)
 values(p_store_id,p_product_id,v_actor,p_delta,v_previous,v_next,p_reason,nullif(btrim(coalesce(p_note,'')),''))
 returning id into v_movement;
 return jsonb_build_object('success',true,'movement_id',v_movement,
  'previous_quantity',v_previous,'new_quantity',v_next);
end;$$;
revoke all on function public.adjust_seller_store_product_inventory(uuid,uuid,integer,text,text) from public,anon;
grant execute on function public.adjust_seller_store_product_inventory(uuid,uuid,integer,text,text) to authenticated;
revoke all on function private.prevent_seller_inventory_movement_mutation() from public,anon,authenticated;
grant execute on function private.prevent_seller_inventory_movement_mutation() to service_role;
comment on table public.seller_store_inventory_movements is 'Immutable stock adjustment journal for seller physical products; quantity changes update draft and live stock only.';
