-- Persistent seller storefront drafts and explicit publication workflow.
-- Staged only; never apply to production without the owner's approval.
create table if not exists public.seller_storefront_configs (
  store_id uuid primary key references public.seller_stores(id) on delete cascade,
  draft_config jsonb not null,
  published_config jsonb,
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  check (octet_length(draft_config::text) <= 65536),
  check (published_config is null or octet_length(published_config::text) <= 65536)
);

alter table public.seller_storefront_configs enable row level security;
revoke all on public.seller_storefront_configs from public, anon, authenticated;
grant select on public.seller_storefront_configs to authenticated;
grant select (store_id,published_config,published_at) on public.seller_storefront_configs to anon;
grant all on public.seller_storefront_configs to service_role;

drop policy if exists "Store members read their storefront drafts" on public.seller_storefront_configs;
create policy "Store members read their storefront drafts"
on public.seller_storefront_configs for select to authenticated
using ((select private.is_admin()) or (select private.is_active_seller_store_member(store_id)));

drop policy if exists "Visitors read published storefront snapshots" on public.seller_storefront_configs;
create policy "Visitors read published storefront snapshots"
on public.seller_storefront_configs for select to anon, authenticated
using (
  published_config is not null
  and exists (
    select 1 from public.seller_stores s
    where s.id = store_id and s.status = 'published'
  )
);

alter table public.seller_store_events
  drop constraint if exists seller_store_events_event_type_check;
alter table public.seller_store_events
  add constraint seller_store_events_event_type_check
  check (event_type in (
    'store_created','store_status_changed','member_invited','invitation_accepted',
    'invitation_revoked','member_revoked','member_role_changed',
    'ownership_transferred','slug_changed','storefront_draft_saved','storefront_published'
  ));

create or replace function public.save_seller_storefront_draft(
  p_store_id uuid,
  p_config jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_owner uuid;
  v_status text;
  v_section jsonb;
  v_sections jsonb;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_store_id is null or p_config is null or pg_catalog.jsonb_typeof(p_config) <> 'object' then
    raise exception 'A store and valid storefront configuration are required' using errcode = '22023';
  end if;
  if octet_length(p_config::text) > 65536 then
    raise exception 'Storefront draft exceeds the 64 KB limit' using errcode = '22023';
  end if;
  v_sections := p_config -> 'sections';
  if pg_catalog.jsonb_typeof(v_sections) <> 'array'
     or pg_catalog.jsonb_array_length(v_sections) < 1
     or pg_catalog.jsonb_array_length(v_sections) > 40 then
    raise exception 'Add between 1 and 40 storefront sections' using errcode = '22023';
  end if;
  if coalesce(p_config ->> 'version','') <> '1'
     or pg_catalog.jsonb_typeof(p_config -> 'theme') <> 'object'
     or coalesce(p_config #>> '{theme,accent}','') !~ '^#[0-9A-Fa-f]{6}

  select s.owner_user_id, s.status into v_owner, v_status
  from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status in ('suspended','archived') then
    raise exception 'Store not found or unavailable' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor and m.is_active = true
      and m.role in ('owner','manager','designer')
  ) then
    raise exception 'Active owner, manager or designer access is required' using errcode = '42501';
  end if;

  insert into public.seller_storefront_configs(store_id,draft_config,updated_at)
  values(p_store_id,p_config,pg_catalog.now())
  on conflict (store_id) do update
    set draft_config = excluded.draft_config, updated_at = excluded.updated_at;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'storefront_draft_saved',
    pg_catalog.jsonb_build_object('section_count',pg_catalog.jsonb_array_length(v_sections)));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'saved_at',pg_catalog.now());
end;
$$;

create or replace function public.publish_seller_storefront(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_owner uuid;
  v_status text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_store_id is null then raise exception 'Store ID is required' using errcode = '22023'; end if;

  select s.owner_user_id,s.status into v_owner,v_status
  from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status <> 'published' then
    raise exception 'Store must be approved and published before its storefront can go live' using errcode = '55000';
  end if;
  if v_owner <> v_actor or not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor
      and m.role = 'owner' and m.is_active = true
  ) then
    raise exception 'Only the active canonical store owner can publish' using errcode = '42501';
  end if;
  update public.seller_storefront_configs
  set published_config = draft_config,published_at = pg_catalog.now(),updated_at = pg_catalog.now()
  where store_id = p_store_id;
  if not found then raise exception 'Save a storefront draft before publishing' using errcode = '55000'; end if;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'storefront_published',
    pg_catalog.jsonb_build_object('published_at',pg_catalog.now()));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'published_at',pg_catalog.now());
end;
$$;

revoke all on function public.save_seller_storefront_draft(uuid,jsonb) from public,anon;
revoke all on function public.publish_seller_storefront(uuid) from public,anon;
grant execute on function public.save_seller_storefront_draft(uuid,jsonb) to authenticated;
grant execute on function public.publish_seller_storefront(uuid) to authenticated;

comment on table public.seller_storefront_configs is 'Versioned seller storefront draft and last published JSON snapshot; public reads expose published snapshots only.';

     or coalesce(p_config #>> '{theme,background}','') !~ '^#[0-9A-Fa-f]{6}

  select s.owner_user_id, s.status into v_owner, v_status
  from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status in ('suspended','archived') then
    raise exception 'Store not found or unavailable' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor and m.is_active = true
      and m.role in ('owner','manager','designer')
  ) then
    raise exception 'Active owner, manager or designer access is required' using errcode = '42501';
  end if;

  insert into public.seller_storefront_configs(store_id,draft_config,updated_at)
  values(p_store_id,p_config,pg_catalog.now())
  on conflict (store_id) do update
    set draft_config = excluded.draft_config, updated_at = excluded.updated_at;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'storefront_draft_saved',
    pg_catalog.jsonb_build_object('section_count',pg_catalog.jsonb_array_length(v_sections)));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'saved_at',pg_catalog.now());
end;
$$;

create or replace function public.publish_seller_storefront(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_owner uuid;
  v_status text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_store_id is null then raise exception 'Store ID is required' using errcode = '22023'; end if;

  select s.owner_user_id,s.status into v_owner,v_status
  from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status <> 'published' then
    raise exception 'Store must be approved and published before its storefront can go live' using errcode = '55000';
  end if;
  if v_owner <> v_actor or not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor
      and m.role = 'owner' and m.is_active = true
  ) then
    raise exception 'Only the active canonical store owner can publish' using errcode = '42501';
  end if;
  update public.seller_storefront_configs
  set published_config = draft_config,published_at = pg_catalog.now(),updated_at = pg_catalog.now()
  where store_id = p_store_id;
  if not found then raise exception 'Save a storefront draft before publishing' using errcode = '55000'; end if;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'storefront_published',
    pg_catalog.jsonb_build_object('published_at',pg_catalog.now()));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'published_at',pg_catalog.now());
end;
$$;

revoke all on function public.save_seller_storefront_draft(uuid,jsonb) from public,anon;
revoke all on function public.publish_seller_storefront(uuid) from public,anon;
grant execute on function public.save_seller_storefront_draft(uuid,jsonb) to authenticated;
grant execute on function public.publish_seller_storefront(uuid) to authenticated;

comment on table public.seller_storefront_configs is 'Versioned seller storefront draft and last published JSON snapshot; public reads expose published snapshots only.';

     or coalesce(p_config #>> '{theme,text}','') !~ '^#[0-9A-Fa-f]{6}

  select s.owner_user_id, s.status into v_owner, v_status
  from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status in ('suspended','archived') then
    raise exception 'Store not found or unavailable' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor and m.is_active = true
      and m.role in ('owner','manager','designer')
  ) then
    raise exception 'Active owner, manager or designer access is required' using errcode = '42501';
  end if;

  insert into public.seller_storefront_configs(store_id,draft_config,updated_at)
  values(p_store_id,p_config,pg_catalog.now())
  on conflict (store_id) do update
    set draft_config = excluded.draft_config, updated_at = excluded.updated_at;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'storefront_draft_saved',
    pg_catalog.jsonb_build_object('section_count',pg_catalog.jsonb_array_length(v_sections)));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'saved_at',pg_catalog.now());
end;
$$;

create or replace function public.publish_seller_storefront(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_owner uuid;
  v_status text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_store_id is null then raise exception 'Store ID is required' using errcode = '22023'; end if;

  select s.owner_user_id,s.status into v_owner,v_status
  from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status <> 'published' then
    raise exception 'Store must be approved and published before its storefront can go live' using errcode = '55000';
  end if;
  if v_owner <> v_actor or not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor
      and m.role = 'owner' and m.is_active = true
  ) then
    raise exception 'Only the active canonical store owner can publish' using errcode = '42501';
  end if;
  update public.seller_storefront_configs
  set published_config = draft_config,published_at = pg_catalog.now(),updated_at = pg_catalog.now()
  where store_id = p_store_id;
  if not found then raise exception 'Save a storefront draft before publishing' using errcode = '55000'; end if;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'storefront_published',
    pg_catalog.jsonb_build_object('published_at',pg_catalog.now()));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'published_at',pg_catalog.now());
end;
$$;

revoke all on function public.save_seller_storefront_draft(uuid,jsonb) from public,anon;
revoke all on function public.publish_seller_storefront(uuid) from public,anon;
grant execute on function public.save_seller_storefront_draft(uuid,jsonb) to authenticated;
grant execute on function public.publish_seller_storefront(uuid) to authenticated;

comment on table public.seller_storefront_configs is 'Versioned seller storefront draft and last published JSON snapshot; public reads expose published snapshots only.';
 then
    raise exception 'Storefront version and theme colours are invalid' using errcode = '22023';
  end if;
  if (select pg_catalog.count(distinct value ->> 'id') from pg_catalog.jsonb_array_elements(v_sections) as section_rows(value))
       <> pg_catalog.jsonb_array_length(v_sections) then
    raise exception 'Every storefront section must have a unique ID' using errcode = '22023';
  end if;
  for v_section in select value from pg_catalog.jsonb_array_elements(v_sections)
  loop
    if pg_catalog.jsonb_typeof(v_section) <> 'object'
       or coalesce(v_section ->> 'kind','') not in ('hero','text','products','banner')
       or coalesce(v_section ->> 'id','') !~ '^[a-zA-Z0-9_-]{1,80}

  select s.owner_user_id, s.status into v_owner, v_status
  from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status in ('suspended','archived') then
    raise exception 'Store not found or unavailable' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor and m.is_active = true
      and m.role in ('owner','manager','designer')
  ) then
    raise exception 'Active owner, manager or designer access is required' using errcode = '42501';
  end if;

  insert into public.seller_storefront_configs(store_id,draft_config,updated_at)
  values(p_store_id,p_config,pg_catalog.now())
  on conflict (store_id) do update
    set draft_config = excluded.draft_config, updated_at = excluded.updated_at;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'storefront_draft_saved',
    pg_catalog.jsonb_build_object('section_count',pg_catalog.jsonb_array_length(v_sections)));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'saved_at',pg_catalog.now());
end;
$$;

create or replace function public.publish_seller_storefront(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_owner uuid;
  v_status text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_store_id is null then raise exception 'Store ID is required' using errcode = '22023'; end if;

  select s.owner_user_id,s.status into v_owner,v_status
  from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status <> 'published' then
    raise exception 'Store must be approved and published before its storefront can go live' using errcode = '55000';
  end if;
  if v_owner <> v_actor or not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor
      and m.role = 'owner' and m.is_active = true
  ) then
    raise exception 'Only the active canonical store owner can publish' using errcode = '42501';
  end if;
  update public.seller_storefront_configs
  set published_config = draft_config,published_at = pg_catalog.now(),updated_at = pg_catalog.now()
  where store_id = p_store_id;
  if not found then raise exception 'Save a storefront draft before publishing' using errcode = '55000'; end if;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'storefront_published',
    pg_catalog.jsonb_build_object('published_at',pg_catalog.now()));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'published_at',pg_catalog.now());
end;
$$;

revoke all on function public.save_seller_storefront_draft(uuid,jsonb) from public,anon;
revoke all on function public.publish_seller_storefront(uuid) from public,anon;
grant execute on function public.save_seller_storefront_draft(uuid,jsonb) to authenticated;
grant execute on function public.publish_seller_storefront(uuid) to authenticated;

comment on table public.seller_storefront_configs is 'Versioned seller storefront draft and last published JSON snapshot; public reads expose published snapshots only.';

       or pg_catalog.char_length(pg_catalog.btrim(coalesce(v_section ->> 'title',''))) < 1
       or pg_catalog.char_length(coalesce(v_section ->> 'title','')) > 100
       or pg_catalog.char_length(coalesce(v_section ->> 'body','')) > 500
       or (v_section ? 'imageUrl' and pg_catalog.jsonb_typeof(v_section -> 'imageUrl') <> 'string')
       or (coalesce(v_section ->> 'imageUrl','') <> '' and
           (coalesce(v_section ->> 'imageUrl','') !~ '^https://[^/[:space:]]+([/?#][^[:space:]]*)?

  select s.owner_user_id, s.status into v_owner, v_status
  from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status in ('suspended','archived') then
    raise exception 'Store not found or unavailable' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor and m.is_active = true
      and m.role in ('owner','manager','designer')
  ) then
    raise exception 'Active owner, manager or designer access is required' using errcode = '42501';
  end if;

  insert into public.seller_storefront_configs(store_id,draft_config,updated_at)
  values(p_store_id,p_config,pg_catalog.now())
  on conflict (store_id) do update
    set draft_config = excluded.draft_config, updated_at = excluded.updated_at;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'storefront_draft_saved',
    pg_catalog.jsonb_build_object('section_count',pg_catalog.jsonb_array_length(v_sections)));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'saved_at',pg_catalog.now());
end;
$$;

create or replace function public.publish_seller_storefront(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_owner uuid;
  v_status text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_store_id is null then raise exception 'Store ID is required' using errcode = '22023'; end if;

  select s.owner_user_id,s.status into v_owner,v_status
  from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status <> 'published' then
    raise exception 'Store must be approved and published before its storefront can go live' using errcode = '55000';
  end if;
  if v_owner <> v_actor or not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor
      and m.role = 'owner' and m.is_active = true
  ) then
    raise exception 'Only the active canonical store owner can publish' using errcode = '42501';
  end if;
  update public.seller_storefront_configs
  set published_config = draft_config,published_at = pg_catalog.now(),updated_at = pg_catalog.now()
  where store_id = p_store_id;
  if not found then raise exception 'Save a storefront draft before publishing' using errcode = '55000'; end if;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'storefront_published',
    pg_catalog.jsonb_build_object('published_at',pg_catalog.now()));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'published_at',pg_catalog.now());
end;
$$;

revoke all on function public.save_seller_storefront_draft(uuid,jsonb) from public,anon;
revoke all on function public.publish_seller_storefront(uuid) from public,anon;
grant execute on function public.save_seller_storefront_draft(uuid,jsonb) to authenticated;
grant execute on function public.publish_seller_storefront(uuid) to authenticated;

comment on table public.seller_storefront_configs is 'Versioned seller storefront draft and last published JSON snapshot; public reads expose published snapshots only.';

            or pg_catalog.substring(v_section ->> 'imageUrl' from '^https://[^/]*@') is not null)) then
      raise exception 'A storefront section has invalid fields, image URL or text limits' using errcode = '22023';
    end if;
  end loop;

  select s.owner_user_id, s.status into v_owner, v_status
  from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status in ('suspended','archived') then
    raise exception 'Store not found or unavailable' using errcode = 'P0002';
  end if;
  if not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor and m.is_active = true
      and m.role in ('owner','manager','designer')
  ) then
    raise exception 'Active owner, manager or designer access is required' using errcode = '42501';
  end if;

  insert into public.seller_storefront_configs(store_id,draft_config,updated_at)
  values(p_store_id,p_config,pg_catalog.now())
  on conflict (store_id) do update
    set draft_config = excluded.draft_config, updated_at = excluded.updated_at;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'storefront_draft_saved',
    pg_catalog.jsonb_build_object('section_count',pg_catalog.jsonb_array_length(v_sections)));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'saved_at',pg_catalog.now());
end;
$$;

create or replace function public.publish_seller_storefront(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_owner uuid;
  v_status text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_store_id is null then raise exception 'Store ID is required' using errcode = '22023'; end if;

  select s.owner_user_id,s.status into v_owner,v_status
  from public.seller_stores s where s.id = p_store_id for update;
  if not found or v_status <> 'published' then
    raise exception 'Store must be approved and published before its storefront can go live' using errcode = '55000';
  end if;
  if v_owner <> v_actor or not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor
      and m.role = 'owner' and m.is_active = true
  ) then
    raise exception 'Only the active canonical store owner can publish' using errcode = '42501';
  end if;
  update public.seller_storefront_configs
  set published_config = draft_config,published_at = pg_catalog.now(),updated_at = pg_catalog.now()
  where store_id = p_store_id;
  if not found then raise exception 'Save a storefront draft before publishing' using errcode = '55000'; end if;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'storefront_published',
    pg_catalog.jsonb_build_object('published_at',pg_catalog.now()));
  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'published_at',pg_catalog.now());
end;
$$;

revoke all on function public.save_seller_storefront_draft(uuid,jsonb) from public,anon;
revoke all on function public.publish_seller_storefront(uuid) from public,anon;
grant execute on function public.save_seller_storefront_draft(uuid,jsonb) to authenticated;
grant execute on function public.publish_seller_storefront(uuid) to authenticated;

comment on table public.seller_storefront_configs is 'Versioned seller storefront draft and last published JSON snapshot; public reads expose published snapshots only.';
