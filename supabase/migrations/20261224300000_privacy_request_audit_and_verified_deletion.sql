-- Privacy request audit trail and verified deletion handling.
alter table public.privacy_requests
  add column if not exists identity_verified_at timestamptz,
  add column if not exists fulfilled_at timestamptz;

create table if not exists public.privacy_request_events (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.privacy_requests(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  actor_type text not null check (actor_type in ('customer','admin','system')),
  event_type text not null check (event_type in ('request_submitted','status_changed','identity_verified','admin_note_changed','request_fulfilled')),
  old_status text,
  new_status text,
  created_at timestamptz not null default now()
);

create index if not exists privacy_request_events_request_created_idx
  on public.privacy_request_events (request_id, created_at desc);

alter table public.privacy_request_events enable row level security;

drop policy if exists "Customers read own privacy request events" on public.privacy_request_events;
create policy "Customers read own privacy request events"
  on public.privacy_request_events for select to authenticated
  using (exists (
    select 1 from public.privacy_requests r
    where r.id = request_id and r.user_id = (select auth.uid())
  ));

drop policy if exists "Admins read privacy request events" on public.privacy_request_events;
create policy "Admins read privacy request events"
  on public.privacy_request_events for select to authenticated
  using ((select private.is_admin()));

revoke all on public.privacy_request_events from public, anon;
grant select on public.privacy_request_events to authenticated;
grant update (status, admin_note, updated_at, identity_verified_at, fulfilled_at)
  on public.privacy_requests to authenticated;

create or replace function public.prepare_privacy_request_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if new.status = 'fulfilled' and old.status is distinct from new.status then
    new.fulfilled_at := coalesce(new.fulfilled_at, now());
  end if;
  return new;
end;
$$;

revoke all on function public.prepare_privacy_request_update() from public, anon, authenticated;

create or replace function public.log_privacy_request_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor_type text;
begin
  if tg_op = 'INSERT' then
    v_actor_type := case when auth.uid() is null then 'system' else 'customer' end;
    insert into public.privacy_request_events(request_id, actor_id, actor_type, event_type, new_status)
    values (new.id, auth.uid(), v_actor_type, 'request_submitted', new.status);
    return new;
  end if;

  if old.status is distinct from new.status then
    v_actor_type := case when private.is_admin() then 'admin' when auth.uid() is null then 'system' else 'customer' end;
    insert into public.privacy_request_events(request_id, actor_id, actor_type, event_type, old_status, new_status)
    values (
      new.id, auth.uid(), v_actor_type,
      case when new.status = 'fulfilled' then 'request_fulfilled' else 'status_changed' end,
      old.status, new.status
    );
  end if;

  if old.identity_verified_at is null and new.identity_verified_at is not null then
    insert into public.privacy_request_events(request_id, actor_id, actor_type, event_type, old_status, new_status)
    values (new.id, auth.uid(), 'admin', 'identity_verified', old.status, new.status);
  end if;

  if old.admin_note is distinct from new.admin_note then
    insert into public.privacy_request_events(request_id, actor_id, actor_type, event_type, old_status, new_status)
    values (new.id, auth.uid(), 'admin', 'admin_note_changed', old.status, new.status);
  end if;

  return new;
end;
$$;

drop trigger if exists privacy_request_event_audit on public.privacy_requests;
drop trigger if exists privacy_request_prepare_update on public.privacy_requests;
create trigger privacy_request_prepare_update
  before update on public.privacy_requests
  for each row execute function public.prepare_privacy_request_update();

create trigger privacy_request_event_audit
  after insert or update on public.privacy_requests
  for each row execute function public.log_privacy_request_event();

revoke all on function public.log_privacy_request_event() from public, anon, authenticated;

create or replace function public.prevent_unverified_deletion_fulfilment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.request_type = 'deletion'
     and new.status = 'fulfilled'
     and new.identity_verified_at is null then
    raise exception 'Identity verification is required before fulfilling a deletion request';
  end if;
  if new.request_type = 'deletion'
     and new.status = 'fulfilled'
     and nullif(btrim(coalesce(new.admin_note, '')), '') is null then
    raise exception 'Record the completed deletion scope and any retained-data rationale before fulfilment';
  end if;
  return new;
end;
$$;

drop trigger if exists privacy_deletion_requires_verification on public.privacy_requests;
create trigger privacy_deletion_requires_verification
  before update of status on public.privacy_requests
  for each row execute function public.prevent_unverified_deletion_fulfilment();

revoke all on function public.prevent_unverified_deletion_fulfilment() from public, anon, authenticated;

comment on table public.privacy_request_events is
  'Append-only status and handling event history; excludes request details and administrator note contents.';
