-- Append-only audit history for Academy certificate lifecycle.
-- Safe to apply forward: existing certificate/request rows are preserved.
alter table public.course_certificates
  add column if not exists revoked_at timestamptz,
  add column if not exists revoked_by uuid references auth.users(id) on delete set null;

create table if not exists public.course_certificate_events (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('certificate','request')),
  entity_id uuid not null,
  user_id uuid not null,
  course_id uuid not null,
  event_type text not null check (event_type in (
    'request_submitted','request_reviewed','request_reopened','certificate_issued',
    'certificate_reissued','certificate_updated','certificate_revoked'
  )),
  actor_id uuid,
  old_status text,
  new_status text,
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
);

create index if not exists course_certificate_events_entity_time_idx
  on public.course_certificate_events(entity_type, entity_id, occurred_at desc);
create index if not exists course_certificate_events_user_time_idx
  on public.course_certificate_events(user_id, occurred_at desc);


create or replace function private.prevent_course_certificate_event_mutation()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  raise exception 'Certificate lifecycle events are immutable';
end;
$function$;

drop trigger if exists course_certificate_events_immutable on public.course_certificate_events;
create trigger course_certificate_events_immutable
  before update or delete on public.course_certificate_events
  for each row execute function private.prevent_course_certificate_event_mutation();

revoke all on function private.prevent_course_certificate_event_mutation() from public, anon, authenticated;

alter table public.course_certificate_events enable row level security;
revoke all on public.course_certificate_events from public, anon, authenticated;
grant select on public.course_certificate_events to authenticated;
drop policy if exists course_certificate_events_admin_read on public.course_certificate_events;
create policy course_certificate_events_admin_read
  on public.course_certificate_events for select to authenticated
  using ((select private.is_admin()));

create or replace function private.capture_course_certificate_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_event_type text;
  v_entity_type text;
  v_actor uuid := auth.uid();
begin
  if tg_table_name = 'course_certificate_requests' then
    v_entity_type := 'request';
    if tg_op = 'INSERT' then
      v_event_type := 'request_submitted';
    else
      if old.status is not distinct from new.status
        and old.admin_note is not distinct from new.admin_note then
        return new;
      end if;
      v_event_type := case when old.status='rejected' and new.status='pending'
        then 'request_reopened' else 'request_reviewed' end;
    end if;

    insert into public.course_certificate_events(
      entity_type, entity_id, user_id, course_id, event_type,
      actor_id, old_status, new_status, metadata
    ) values (
      v_entity_type, new.id, new.user_id, new.course_id, v_event_type,
      v_actor, case when tg_op='INSERT' then null else old.status end,
      new.status,
      jsonb_strip_nulls(jsonb_build_object(
        'reviewed_at', new.reviewed_at,
        'admin_note', case when new.admin_note is distinct from coalesce(old.admin_note,'') then new.admin_note else null end
      ))
    );
    return new;
  end if;

  v_entity_type := 'certificate';
  if tg_op = 'INSERT' then
    v_event_type := 'certificate_issued';
  elsif old.status is distinct from new.status or old.issued_at is distinct from new.issued_at
      or old.certificate_code is distinct from new.certificate_code then
    v_event_type := case
      when new.status='revoked' and old.status<>'revoked' then 'certificate_revoked'
      when new.status='issued' and new.issued_at is distinct from old.issued_at then 'certificate_reissued'
      else 'certificate_updated' end;
  else
    return new;
  end if;

  insert into public.course_certificate_events(
    entity_type, entity_id, user_id, course_id, event_type,
    actor_id, old_status, new_status, metadata
  ) values (
    v_entity_type, new.id, new.user_id, new.course_id, v_event_type,
    v_actor, case when tg_op='INSERT' then null else old.status end,
    new.status,
    jsonb_strip_nulls(jsonb_build_object(
      'certificate_code', new.certificate_code,
      'issued_at', new.issued_at,
      'revoked_at', new.revoked_at
    ))
  );
  return new;
end;
$function$;

drop trigger if exists course_certificate_requests_audit on public.course_certificate_requests;
create trigger course_certificate_requests_audit
  after insert or update on public.course_certificate_requests
  for each row execute function private.capture_course_certificate_event();

drop trigger if exists course_certificates_audit on public.course_certificates;
create trigger course_certificates_audit
  after insert or update on public.course_certificates
  for each row execute function private.capture_course_certificate_event();

create or replace function private.set_course_certificate_revocation_metadata()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.status is distinct from old.status then
    if new.status='revoked' then
      new.revoked_at := now();
      new.revoked_by := auth.uid();
    elsif new.status='issued' then
      new.revoked_at := null;
      new.revoked_by := null;
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists course_certificates_revocation_metadata on public.course_certificates;
create trigger course_certificates_revocation_metadata
  before update of status on public.course_certificates
  for each row execute function private.set_course_certificate_revocation_metadata();

revoke all on function private.capture_course_certificate_event() from public, anon, authenticated;
revoke all on function private.set_course_certificate_revocation_metadata() from public, anon, authenticated;
