-- Safe archive and restore lifecycle for independent seller storefront pages.
create or replace function public.archive_seller_storefront_page(p_store_id uuid,p_page_id uuid,p_archive boolean default true)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_status text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_page_id is null or p_archive is null then
  raise exception 'Store, page and archive decision are required' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m join public.seller_stores s on s.id=m.store_id
  where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role in('owner','manager') and s.status not in('suspended','archived')) then
  raise exception 'Active owner or manager access is required to archive pages' using errcode='42501';end if;
 update public.seller_storefront_pages
 set status=case when p_archive then 'archived' else 'draft' end,
 published_at=null,updated_at=now()
 where id=p_page_id and store_id=p_store_id and (status<>'archived' or not p_archive)
 returning status into v_status;
 if not found then raise exception 'Store page not found or already archived' using errcode='P0002';end if;
 return jsonb_build_object('success',true,'page_id',p_page_id,'status',v_status);
end;$$;
revoke all on function public.archive_seller_storefront_page(uuid,uuid,boolean) from public,anon;
grant execute on function public.archive_seller_storefront_page(uuid,uuid,boolean) to authenticated;
