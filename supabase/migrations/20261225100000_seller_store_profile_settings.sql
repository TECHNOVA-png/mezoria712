-- Owner-controlled seller store profile and slug settings. Staged only; not applied to production.
create or replace function public.update_seller_store_profile(
  p_store_id uuid,
  p_name text,
  p_slug text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_owner_user_id uuid;
  v_old_slug text;
  v_name text := btrim(coalesce(p_name,''));
  v_slug text := lower(btrim(coalesce(p_slug,'')));
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_store_id is null then
    raise exception 'Store ID is required' using errcode = '22023';
  end if;
  if char_length(v_name) not between 2 and 80 then
    raise exception 'Store name must contain 2 to 80 characters' using errcode = '22023';
  end if;
  if char_length(v_slug) not between 3 and 48
     or v_slug !~ '^[a-z0-9]([a-z0-9-]{1,46}[a-z0-9])?$' then
    raise exception 'Store URL must be 3 to 48 characters using lowercase letters, numbers and hyphens' using errcode = '22023';
  end if;

  select s.owner_user_id, s.slug into v_owner_user_id, v_old_slug
  from public.seller_stores s
  where s.id = p_store_id and s.status not in ('suspended','archived')
  for update;
  if not found then
    raise exception 'Store not found or unavailable' using errcode = 'P0002';
  end if;
  if v_owner_user_id <> v_actor or not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor
      and m.role = 'owner' and m.is_active = true
  ) then
    raise exception 'Only the active store owner can update store settings' using errcode = '42501';
  end if;

  update public.seller_stores
  set name = v_name, slug = v_slug, updated_at = pg_catalog.now()
  where id = p_store_id;

  if v_old_slug <> v_slug then
    insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
    values(p_store_id,v_actor,'slug_changed',
      pg_catalog.jsonb_build_object('from_slug',v_old_slug,'to_slug',v_slug));
  end if;
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'name',v_name,'slug',v_slug);
exception when unique_violation then
  raise exception 'This store URL is already in use' using errcode = '23505';
end;
$$;

revoke all on function public.update_seller_store_profile(uuid,text,text) from public,anon;
grant execute on function public.update_seller_store_profile(uuid,text,text) to authenticated;
