-- Versioned seller storefront drafts with owner/team rollback.
-- Staged only; do not apply to production without explicit approval.
create table if not exists public.seller_storefront_versions (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete cascade,
  version_number bigint not null check (version_number > 0),
  snapshot jsonb not null check (pg_catalog.jsonb_typeof(snapshot) = 'object'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (store_id, version_number),
  check (octet_length(snapshot::text) <= 65536)
);

create index if not exists seller_storefront_versions_store_created_idx
  on public.seller_storefront_versions(store_id, version_number desc);

alter table public.seller_storefront_versions enable row level security;
revoke all on public.seller_storefront_versions from public, anon, authenticated;
grant select on public.seller_storefront_versions to authenticated;
grant all on public.seller_storefront_versions to service_role;

drop policy if exists "Store members read storefront versions" on public.seller_storefront_versions;
create policy "Store members read storefront versions"
on public.seller_storefront_versions for select to authenticated
using (
  (select private.is_admin())
  or (select private.is_active_seller_store_member(store_id))
);

create or replace function private.capture_seller_storefront_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version bigint;
  v_actor uuid := auth.uid();
begin
  if tg_op = 'UPDATE' and new.draft_config is not distinct from old.draft_config then
    return new;
  end if;

  select coalesce(max(version_number),0)+1 into v_version
  from public.seller_storefront_versions
  where store_id = new.store_id;

  insert into public.seller_storefront_versions(store_id,version_number,snapshot,created_by)
  values(new.store_id,v_version,new.draft_config,v_actor);

  delete from public.seller_storefront_versions
  where store_id = new.store_id
    and id in (
      select id from public.seller_storefront_versions
      where store_id = new.store_id
      order by version_number desc
      offset 50
    );

  return new;
end;
$$;

drop trigger if exists seller_storefront_version_capture on public.seller_storefront_configs;
create trigger seller_storefront_version_capture
after insert or update of draft_config on public.seller_storefront_configs
for each row execute function private.capture_seller_storefront_version();

create or replace function public.restore_seller_storefront_version(
  p_store_id uuid,
  p_version_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_snapshot jsonb;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_store_id is null or p_version_id is null then
    raise exception 'Store and version are required' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id and m.user_id = v_actor
      and m.is_active = true and m.role in ('owner','manager','designer')
  ) then
    raise exception 'Active storefront editor access is required' using errcode = '42501';
  end if;

  select snapshot into v_snapshot
  from public.seller_storefront_versions
  where id = p_version_id and store_id = p_store_id;

  if v_snapshot is null then raise exception 'Storefront version not found' using errcode = 'P0002'; end if;

  update public.seller_storefront_configs
  set draft_config = v_snapshot, updated_at = pg_catalog.now()
  where store_id = p_store_id;

  if not found then raise exception 'Save a storefront draft before restoring history' using errcode = 'P0002'; end if;

  insert into public.seller_store_events(store_id,actor_user_id,event_type,metadata)
  values(p_store_id,v_actor,'storefront_version_restored',
    pg_catalog.jsonb_build_object('source_version_id',p_version_id));

  return pg_catalog.jsonb_build_object('success',true,'store_id',p_store_id,'restored_version_id',p_version_id);
end;
$$;

revoke all on function public.restore_seller_storefront_version(uuid,uuid) from public,anon;
grant execute on function public.restore_seller_storefront_version(uuid,uuid) to authenticated;

alter table public.seller_store_events
  drop constraint if exists seller_store_events_event_type_check;
alter table public.seller_store_events
  add constraint seller_store_events_event_type_check
  check (event_type in (
    'store_created','store_status_changed','member_invited','invitation_accepted',
    'invitation_revoked','member_revoked','member_role_changed','ownership_transferred',
    'slug_changed','storefront_draft_saved','storefront_published','storefront_version_restored',
    'product_draft_saved','product_published'
  ));

comment on table public.seller_storefront_versions is
  'Immutable snapshots of seller storefront drafts; last 50 versions per store are retained.';
