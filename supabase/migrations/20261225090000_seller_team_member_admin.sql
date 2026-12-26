-- Owner-controlled seller team administration. Staged only; not applied to production.
-- Ownership is immutable through these RPCs; no browser table writes are granted.
alter table public.seller_store_events
  drop constraint if exists seller_store_events_event_type_check;
alter table public.seller_store_events
  add constraint seller_store_events_event_type_check
  check (event_type in (
    'store_created','store_status_changed','member_invited','invitation_accepted',
    'invitation_revoked','member_revoked','member_role_changed',
    'ownership_transferred','slug_changed'
  ));

create or replace function public.change_seller_store_member_role(
  p_store_id uuid,
  p_member_user_id uuid,
  p_new_role text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_owner_user_id uuid;
  v_old_role text;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_store_id is null or p_member_user_id is null
     or p_new_role is null
     or p_new_role not in ('manager','catalog_editor','designer','analyst','support_readonly') then
    raise exception 'Valid store, member and non-owner role are required' using errcode = '22023';
  end if;

  select s.owner_user_id into v_owner_user_id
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
    raise exception 'Only the active store owner can change member roles' using errcode = '42501';
  end if;
  if p_member_user_id = v_actor or p_member_user_id = v_owner_user_id then
    raise exception 'The owner role cannot be changed here' using errcode = '42501';
  end if;

  select m.role into v_old_role
  from public.seller_store_memberships m
  where m.store_id = p_store_id and m.user_id = p_member_user_id
    and m.is_active = true
  for update;
  if not found then
    raise exception 'Active store member not found' using errcode = 'P0002';
  end if;
  if v_old_role = p_new_role then
    return pg_catalog.jsonb_build_object('success',true,'unchanged',true,'role',v_old_role);
  end if;

  update public.seller_store_memberships
  set role = p_new_role
  where store_id = p_store_id and user_id = p_member_user_id and is_active = true;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,target_user_id,metadata)
  values(p_store_id,v_actor,'member_role_changed',p_member_user_id,
    pg_catalog.jsonb_build_object('from_role',v_old_role,'to_role',p_new_role));
  return pg_catalog.jsonb_build_object('success',true,'user_id',p_member_user_id,'role',p_new_role);
end;
$$;

create or replace function public.remove_seller_store_member(
  p_store_id uuid,
  p_member_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_owner_user_id uuid;
  v_old_role text;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_store_id is null or p_member_user_id is null then
    raise exception 'Store and member are required' using errcode = '22023';
  end if;

  select s.owner_user_id into v_owner_user_id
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
    raise exception 'Only the active store owner can remove members' using errcode = '42501';
  end if;
  if p_member_user_id = v_actor or p_member_user_id = v_owner_user_id then
    raise exception 'The store owner cannot be removed' using errcode = '42501';
  end if;

  select m.role into v_old_role
  from public.seller_store_memberships m
  where m.store_id = p_store_id and m.user_id = p_member_user_id
    and m.is_active = true
  for update;
  if not found then
    raise exception 'Active store member not found' using errcode = 'P0002';
  end if;

  update public.seller_store_memberships
  set is_active = false
  where store_id = p_store_id and user_id = p_member_user_id and is_active = true;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,target_user_id,metadata)
  values(p_store_id,v_actor,'member_revoked',p_member_user_id,
    pg_catalog.jsonb_build_object('role',v_old_role));
  return pg_catalog.jsonb_build_object('success',true,'user_id',p_member_user_id,'status','removed');
end;
$$;

revoke all on function public.change_seller_store_member_role(uuid,uuid,text) from public,anon;
revoke all on function public.remove_seller_store_member(uuid,uuid) from public,anon;
grant execute on function public.change_seller_store_member_role(uuid,uuid,text) to authenticated;
grant execute on function public.remove_seller_store_member(uuid,uuid) to authenticated;
