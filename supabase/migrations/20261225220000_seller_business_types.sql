-- Seller-specific business type profile for MÉZORIA operations.
-- STAGED ONLY; not applied to production.
alter table public.seller_stores add column if not exists business_type text not null default 'mixed_store';
alter table public.seller_stores add constraint seller_stores_business_type_check
 check(business_type in ('mixed_store','clothing_apparel','digital_products','services','education_courses','handmade_goods'));
create or replace function public.save_seller_store_business_type(p_store_id uuid,p_business_type text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_business_type not in ('mixed_store','clothing_apparel','digital_products','services','education_courses','handmade_goods') then raise exception 'Choose a supported business type' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active and m.role='owner') then raise exception 'Only the active store owner can change business type' using errcode='42501';end if;
 update public.seller_stores set business_type=p_business_type,updated_at=now() where id=p_store_id and status not in ('suspended','archived');
 if not found then raise exception 'Store unavailable' using errcode='P0002';end if;
 return jsonb_build_object('success',true,'business_type',p_business_type);
end; $$;
revoke all on function public.save_seller_store_business_type(uuid,text) from public,anon;
grant execute on function public.save_seller_store_business_type(uuid,text) to authenticated;
