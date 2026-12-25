-- Seller custom-domain verification and controlled activation.
-- STAGED ONLY. Host routing and SSL provisioning remain separate deployment steps.

create table if not exists public.seller_store_domains (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete cascade,
  domain text not null check (
    domain = lower(domain)
    and char_length(domain) between 4 and 253
    and domain !~ '[^a-z0-9.-]'
    and domain !~ '^[0-9.]+
    and domain ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'
  ),
  verification_token text not null check (verification_token ~ '^[a-f0-9]{48}$'),
  status text not null default 'pending_verification'
    check (status in ('pending_verification','verified','active','failed','removed')),
  is_primary boolean not null default false,
  created_by uuid not null references auth.users(id) on delete restrict,
  verified_at timestamptz,
  activated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status in ('verified','active') and verified_at is not null) or status not in ('verified','active')),
  check ((status = 'active' and activated_at is not null) or status <> 'active'),
  check (not is_primary or status = 'active')
);
create unique index if not exists seller_store_domains_domain_reserved_uidx
  on public.seller_store_domains(domain) where status<>'removed';
create index if not exists seller_store_domains_store_status_idx
  on public.seller_store_domains(store_id,status,created_at desc);
create unique index if not exists seller_store_domains_one_primary_idx
  on public.seller_store_domains(store_id) where is_primary and status='active';

alter table public.seller_store_domains enable row level security;
revoke all on public.seller_store_domains from public,anon,authenticated;
grant select (id,store_id,domain,status,is_primary,created_by,verified_at,activated_at,created_at,updated_at) on public.seller_store_domains to authenticated;
grant all on public.seller_store_domains to service_role;
drop policy if exists "Store members read their custom domains" on public.seller_store_domains;
create policy "Store members read their custom domains"
on public.seller_store_domains for select to authenticated
using ((select private.is_admin()) or (select private.is_active_seller_store_member(store_id)));

alter table public.seller_store_events
  drop constraint if exists seller_store_events_event_type_check;
alter table public.seller_store_events
  add constraint seller_store_events_event_type_check
  check (event_type in (
    'store_created','store_status_changed','member_invited','invitation_accepted',
    'invitation_revoked','member_revoked','member_role_changed','ownership_transferred',
    'slug_changed','storefront_draft_saved','storefront_published',
    'custom_domain_requested','custom_domain_verified','custom_domain_activated','custom_domain_removed'
  ));

create or replace function public.request_seller_store_domain(p_store_id uuid,p_domain text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_domain text := lower(pg_catalog.rtrim(pg_catalog.btrim(coalesce(p_domain,'')),'.'));
  v_status text;
  v_token text;
  v_id uuid;
  v_count integer;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_store_id is null or v_domain !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'
     or pg_catalog.char_length(v_domain)>253
     or v_domain='mezoria.com' or v_domain like '%.mezoria.com'
     or v_domain='localhost' then
    raise exception 'Enter a valid domain you control. MÉZORIA platform domains cannot be connected.' using errcode='22023';
  end if;
  select s.status into v_status from public.seller_stores s where s.id=p_store_id for update;
  if not found or v_status<>'published' then
    raise exception 'Only an approved, published store can connect a custom domain' using errcode='55000';
  end if;
  if not exists(select 1 from public.seller_store_memberships m
    where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role in ('owner','manager')) then
    raise exception 'Active store owner or manager access is required' using errcode='42501';
  end if;
  select count(*) into v_count from public.seller_store_domains d
    where d.store_id=p_store_id and d.status in ('pending_verification','verified','active');
  if v_count>=5 then raise exception 'A store can have up to five custom domains' using errcode='54000'; end if;
  v_token:=pg_catalog.substr(pg_catalog.replace(gen_random_uuid()::text,'-','')||pg_catalog.replace(gen_random_uuid()::text,'-',''),1,48);
  insert into public.seller_store_domains(store_id,domain,verification_token,created_by)
    values(p_store_id,v_domain,v_token,v_actor) returning id into v_id;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
    values(p_store_id,v_actor,'custom_domain_requested',pg_catalog.jsonb_build_object('domain',v_domain));
  return pg_catalog.jsonb_build_object(
    'id',v_id,'domain',v_domain,'status','pending_verification',
    'record_name','_mezoria-verification.'||v_domain,
    'record_value','mezoria-verification='||v_token
  );
end;
$$;

create or replace function public.remove_seller_store_domain(p_domain_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid:=auth.uid();
  v_store uuid;
  v_domain text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
  select d.store_id,d.domain into v_store,v_domain
    from public.seller_store_domains d where d.id=p_domain_id and d.status<>'removed' for update;
  if not found then raise exception 'Domain record not found' using errcode='P0002'; end if;
  if not exists(select 1 from public.seller_store_memberships m
    where m.store_id=v_store and m.user_id=v_actor and m.is_active=true and m.role='owner') then
    raise exception 'Only the active store owner can remove a custom domain' using errcode='42501';
  end if;
  update public.seller_store_domains set status='removed',is_primary=false,updated_at=pg_catalog.now() where id=p_domain_id;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
    values(v_store,v_actor,'custom_domain_removed',pg_catalog.jsonb_build_object('domain',v_domain));
  return pg_catalog.jsonb_build_object('success',true,'domain',v_domain);
end;
$$;

create or replace function public.activate_seller_store_domain(p_domain_id uuid,p_make_primary boolean default false)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_store uuid; v_domain text;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  select store_id,domain into v_store,v_domain from public.seller_store_domains
    where id=p_domain_id and status='verified' for update;
  if not found then raise exception 'Only a DNS-verified domain can be activated' using errcode='55000'; end if;
  if p_make_primary then
    update public.seller_store_domains set is_primary=false,updated_at=pg_catalog.now()
      where store_id=v_store and status='active';
  end if;
  update public.seller_store_domains set status='active',is_primary=p_make_primary,
    activated_at=pg_catalog.now(),updated_at=pg_catalog.now() where id=p_domain_id;
  insert into public.seller_store_events(store_id,event_type,metadata)
    values(v_store,'custom_domain_activated',pg_catalog.jsonb_build_object('domain',v_domain,'primary',p_make_primary));
  return pg_catalog.jsonb_build_object('success',true,'domain',v_domain,'primary',p_make_primary);
end;
$$;

revoke all on function public.request_seller_store_domain(uuid,text) from public,anon;
revoke all on function public.remove_seller_store_domain(uuid) from public,anon;
revoke all on function public.activate_seller_store_domain(uuid,boolean) from public,anon,authenticated;
grant execute on function public.request_seller_store_domain(uuid,text) to authenticated;
grant execute on function public.remove_seller_store_domain(uuid) to authenticated;
grant execute on function public.activate_seller_store_domain(uuid,boolean) to service_role;

comment on table public.seller_store_domains is
  'Custom-domain claims and DNS verification. Active routing requires separate host and SSL provisioning.';

    and domain ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'
  ),
  verification_token text not null check (verification_token ~ '^[a-f0-9]{48}$'),
  status text not null default 'pending_verification'
    check (status in ('pending_verification','verified','active','failed','removed')),
  is_primary boolean not null default false,
  created_by uuid not null references auth.users(id) on delete restrict,
  verified_at timestamptz,
  activated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(domain),
  check ((status in ('verified','active') and verified_at is not null) or status not in ('verified','active')),
  check ((status = 'active' and activated_at is not null) or status <> 'active'),
  check (not is_primary or status = 'active')
);
create index if not exists seller_store_domains_store_status_idx
  on public.seller_store_domains(store_id,status,created_at desc);
create unique index if not exists seller_store_domains_one_primary_idx
  on public.seller_store_domains(store_id) where is_primary and status='active';

alter table public.seller_store_domains enable row level security;
revoke all on public.seller_store_domains from public,anon,authenticated;
grant select (id,store_id,domain,status,is_primary,created_by,verified_at,activated_at,created_at,updated_at) on public.seller_store_domains to authenticated;
grant all on public.seller_store_domains to service_role;
drop policy if exists "Store members read their custom domains" on public.seller_store_domains;
create policy "Store members read their custom domains"
on public.seller_store_domains for select to authenticated
using ((select private.is_admin()) or (select private.is_active_seller_store_member(store_id)));

alter table public.seller_store_events
  drop constraint if exists seller_store_events_event_type_check;
alter table public.seller_store_events
  add constraint seller_store_events_event_type_check
  check (event_type in (
    'store_created','store_status_changed','member_invited','invitation_accepted',
    'invitation_revoked','member_revoked','member_role_changed','ownership_transferred',
    'slug_changed','storefront_draft_saved','storefront_published',
    'custom_domain_requested','custom_domain_verified','custom_domain_activated','custom_domain_removed'
  ));

create or replace function public.request_seller_store_domain(p_store_id uuid,p_domain text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_domain text := lower(pg_catalog.rtrim(pg_catalog.btrim(coalesce(p_domain,'')),'.'));
  v_status text;
  v_token text;
  v_id uuid;
  v_count integer;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_store_id is null or v_domain !~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$'
     or pg_catalog.char_length(v_domain)>253
     or v_domain='mezoria.com' or v_domain like '%.mezoria.com'
     or v_domain='localhost' then
    raise exception 'Enter a valid domain you control. MÉZORIA platform domains cannot be connected.' using errcode='22023';
  end if;
  select s.status into v_status from public.seller_stores s where s.id=p_store_id for update;
  if not found or v_status<>'published' then
    raise exception 'Only an approved, published store can connect a custom domain' using errcode='55000';
  end if;
  if not exists(select 1 from public.seller_store_memberships m
    where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role in ('owner','manager')) then
    raise exception 'Active store owner or manager access is required' using errcode='42501';
  end if;
  select count(*) into v_count from public.seller_store_domains d
    where d.store_id=p_store_id and d.status in ('pending_verification','verified','active');
  if v_count>=5 then raise exception 'A store can have up to five custom domains' using errcode='54000'; end if;
  v_token:=pg_catalog.substr(pg_catalog.replace(gen_random_uuid()::text,'-','')||pg_catalog.replace(gen_random_uuid()::text,'-',''),1,48);
  insert into public.seller_store_domains(store_id,domain,verification_token,created_by)
    values(p_store_id,v_domain,v_token,v_actor) returning id into v_id;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
    values(p_store_id,v_actor,'custom_domain_requested',pg_catalog.jsonb_build_object('domain',v_domain));
  return pg_catalog.jsonb_build_object(
    'id',v_id,'domain',v_domain,'status','pending_verification',
    'record_name','_mezoria-verification.'||v_domain,
    'record_value','mezoria-verification='||v_token
  );
end;
$$;

create or replace function public.remove_seller_store_domain(p_domain_id uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid:=auth.uid();
  v_store uuid;
  v_domain text;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
  select d.store_id,d.domain into v_store,v_domain
    from public.seller_store_domains d where d.id=p_domain_id and d.status<>'removed' for update;
  if not found then raise exception 'Domain record not found' using errcode='P0002'; end if;
  if not exists(select 1 from public.seller_store_memberships m
    where m.store_id=v_store and m.user_id=v_actor and m.is_active=true and m.role='owner') then
    raise exception 'Only the active store owner can remove a custom domain' using errcode='42501';
  end if;
  update public.seller_store_domains set status='removed',is_primary=false,updated_at=pg_catalog.now() where id=p_domain_id;
  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
    values(v_store,v_actor,'custom_domain_removed',pg_catalog.jsonb_build_object('domain',v_domain));
  return pg_catalog.jsonb_build_object('success',true,'domain',v_domain);
end;
$$;

create or replace function public.activate_seller_store_domain(p_domain_id uuid,p_make_primary boolean default false)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare v_store uuid; v_domain text;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  select store_id,domain into v_store,v_domain from public.seller_store_domains
    where id=p_domain_id and status='verified' for update;
  if not found then raise exception 'Only a DNS-verified domain can be activated' using errcode='55000'; end if;
  if p_make_primary then
    update public.seller_store_domains set is_primary=false,updated_at=pg_catalog.now()
      where store_id=v_store and status='active';
  end if;
  update public.seller_store_domains set status='active',is_primary=p_make_primary,
    activated_at=pg_catalog.now(),updated_at=pg_catalog.now() where id=p_domain_id;
  insert into public.seller_store_events(store_id,event_type,metadata)
    values(v_store,'custom_domain_activated',pg_catalog.jsonb_build_object('domain',v_domain,'primary',p_make_primary));
  return pg_catalog.jsonb_build_object('success',true,'domain',v_domain,'primary',p_make_primary);
end;
$$;

revoke all on function public.request_seller_store_domain(uuid,text) from public,anon;
revoke all on function public.remove_seller_store_domain(uuid) from public,anon;
revoke all on function public.activate_seller_store_domain(uuid,boolean) from public,anon,authenticated;
grant execute on function public.request_seller_store_domain(uuid,text) to authenticated;
grant execute on function public.remove_seller_store_domain(uuid) to authenticated;
grant execute on function public.activate_seller_store_domain(uuid,boolean) to service_role;

comment on table public.seller_store_domains is
  'Custom-domain claims and DNS verification. Active routing requires separate host and SSL provisioning.';
