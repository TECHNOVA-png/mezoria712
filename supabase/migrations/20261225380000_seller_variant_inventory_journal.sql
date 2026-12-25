-- Immutable stock journal and atomic quantity adjustments for seller SKUs.
create table if not exists public.seller_store_variant_inventory_movements(
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 product_id uuid not null references public.seller_store_products(id) on delete restrict,
 variant_id uuid not null references public.seller_store_product_variants(id) on delete restrict,
 actor_user_id uuid references auth.users(id) on delete set null,
 quantity_change integer not null check(quantity_change<>0 and quantity_change between -100000 and 100000),
 previous_quantity integer not null check(previous_quantity>=0),
 new_quantity integer not null check(new_quantity>=0),
 reason text not null check(reason in('restock','damage','stocktake','return','correction')),
 note text check(note is null or char_length(note)<=300),
 created_at timestamptz not null default now(),
 check(new_quantity=previous_quantity+quantity_change)
);
create index if not exists seller_variant_inventory_movements_recent_idx
 on public.seller_store_variant_inventory_movements(store_id,variant_id,created_at desc);
alter table public.seller_store_variant_inventory_movements enable row level security;
revoke all on public.seller_store_variant_inventory_movements from public,anon,authenticated;
grant select on public.seller_store_variant_inventory_movements to authenticated;
grant all on public.seller_store_variant_inventory_movements to service_role;
create policy "Authorized store team reads variant stock history"
 on public.seller_store_variant_inventory_movements for select to authenticated using(
  (select private.is_admin()) or exists(select 1 from public.seller_store_memberships m
   where m.store_id=seller_store_variant_inventory_movements.store_id and m.user_id=(select auth.uid())
    and m.is_active=true and m.role in('owner','manager','catalog_editor','analyst')));
create or replace function private.prevent_seller_variant_inventory_mutation()
returns trigger language plpgsql security definer set search_path='' as $$
begin raise exception 'Variant inventory history is immutable' using errcode='55000';end;$$;
create trigger seller_variant_inventory_movement_immutable
 before update or delete on public.seller_store_variant_inventory_movements
 for each row execute function private.prevent_seller_variant_inventory_mutation();

create or replace function public.adjust_seller_store_variant_inventory(
 p_store_id uuid,p_product_id uuid,p_variant_id uuid,p_delta integer,p_reason text,p_note text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_previous integer;v_next integer;v_movement uuid;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_product_id is null or p_variant_id is null or p_delta is null or p_delta=0
  or p_delta not between -100000 and 100000 or p_reason is null
  or p_reason not in('restock','damage','stocktake','return','correction')
  or (p_note is not null and char_length(p_note)>300) then
  raise exception 'Enter a valid SKU stock adjustment, reason and note' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor
  and m.is_active=true and m.role in('owner','manager','catalog_editor')) then
  raise exception 'Active catalogue editor access is required' using errcode='42501';end if;
 select v.inventory into v_previous from public.seller_store_product_variants v
  join public.seller_store_products p on p.id=v.product_id and p.store_id=v.store_id
 where v.id=p_variant_id and v.store_id=p_store_id and v.product_id=p_product_id
  and v.status<>'archived' and p.status<>'archived' for update of v;
 if not found then raise exception 'SKU variant not found' using errcode='P0002';end if;
 v_next:=v_previous+p_delta;
 if v_next<0 then raise exception 'Variant stock cannot become negative' using errcode='23514';end if;
 update public.seller_store_product_variants set inventory=v_next,updated_at=now()
 where id=p_variant_id and store_id=p_store_id;
 insert into public.seller_store_variant_inventory_movements(store_id,product_id,variant_id,actor_user_id,
  quantity_change,previous_quantity,new_quantity,reason,note)
 values(p_store_id,p_product_id,p_variant_id,v_actor,p_delta,v_previous,v_next,p_reason,
  nullif(btrim(coalesce(p_note,'')),''))
 returning id into v_movement;
 return jsonb_build_object('success',true,'movement_id',v_movement,
  'previous_quantity',v_previous,'new_quantity',v_next);
end;$$;
revoke all on function public.adjust_seller_store_variant_inventory(uuid,uuid,uuid,integer,text,text) from public,anon;
grant execute on function public.adjust_seller_store_variant_inventory(uuid,uuid,uuid,integer,text,text) to authenticated;
revoke all on function private.prevent_seller_variant_inventory_mutation() from public,anon,authenticated;
grant execute on function private.prevent_seller_variant_inventory_mutation() to service_role;
