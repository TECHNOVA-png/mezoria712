-- Versioned Academy certificate issuance.
-- Preserve every existing credential row/code; a revoked credential is never reactivated.
alter table public.course_certificates
  add column if not exists certificate_version integer not null default 1,
  add column if not exists reissued_from_certificate_id uuid;

alter table public.course_certificates
  drop constraint if exists course_certificates_enrollment_unique;

alter table public.course_certificates
  drop constraint if exists course_certificates_certificate_version_check;

alter table public.course_certificates
  add constraint course_certificates_certificate_version_check
  check (certificate_version > 0);

alter table public.course_certificates
  drop constraint if exists course_certificates_reissued_from_fkey;

alter table public.course_certificates
  add constraint course_certificates_reissued_from_fkey
  foreign key (reissued_from_certificate_id)
  references public.course_certificates(id)
  on delete restrict;

create unique index if not exists course_certificates_enrollment_version_unique
  on public.course_certificates(enrollment_id, certificate_version);

create unique index if not exists course_certificates_one_active_per_enrollment
  on public.course_certificates(enrollment_id)
  where status = 'issued';

create index if not exists course_certificates_reissue_parent_idx
  on public.course_certificates(reissued_from_certificate_id)
  where reissued_from_certificate_id is not null;

-- A credential's identity is immutable. Only status/revocation metadata may change.
create or replace function private.prevent_course_certificate_identity_mutation()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  if new.user_id is distinct from old.user_id
    or new.course_id is distinct from old.course_id
    or new.enrollment_id is distinct from old.enrollment_id
    or new.certificate_code is distinct from old.certificate_code
    or new.issued_at is distinct from old.issued_at
    or new.issued_by is distinct from old.issued_by
    or new.certificate_version is distinct from old.certificate_version
    or new.reissued_from_certificate_id is distinct from old.reissued_from_certificate_id then
    raise exception 'Certificate identity is immutable; issue a replacement credential instead';
  end if;
  return new;
end;
$function$;

drop trigger if exists course_certificates_identity_immutable on public.course_certificates;
create trigger course_certificates_identity_immutable
  before update on public.course_certificates
  for each row execute function private.prevent_course_certificate_identity_mutation();

revoke all on function private.prevent_course_certificate_identity_mutation() from public, anon, authenticated;

-- Keep the audit ledger append-only and distinguish replacement issuance from first issuance.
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
    v_event_type := case when new.reissued_from_certificate_id is null
      then 'certificate_issued' else 'certificate_reissued' end;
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
      'revoked_at', new.revoked_at,
      'certificate_version', new.certificate_version,
      'reissued_from_certificate_id', new.reissued_from_certificate_id
    ))
  );
  return new;
end;
$function$;

revoke all on function private.capture_course_certificate_event() from public, anon, authenticated;

create or replace function public.admin_review_course_certificate(p_request_id uuid, p_decision text)
returns jsonb
language plpgsql
set search_path = ''
as $function$
declare
  v_admin uuid := auth.uid();
  v_req public.course_certificate_requests%rowtype;
  v_cert public.course_certificates%rowtype;
  v_previous public.course_certificates%rowtype;
  v_version integer := 1;
begin
  if v_admin is null or not (select private.is_admin()) then
    raise exception 'Admin access required';
  end if;
  if p_decision is distinct from 'approved' and p_decision is distinct from 'rejected' then
    raise exception 'Invalid decision';
  end if;

  select * into v_req
  from public.course_certificate_requests
  where id = p_request_id
  for update;

  if not found then raise exception 'Certificate request not found'; end if;
  if v_req.status <> 'pending' then raise exception 'Only pending requests can be reviewed'; end if;

  if p_decision = 'rejected' then
    update public.course_certificate_requests
      set status='rejected', reviewed_at=now(), reviewed_by=v_admin
      where id=p_request_id;
    return jsonb_build_object('status','rejected','certificate_code',null);
  end if;

  -- Serialize all issuance attempts for this enrollment, including retries from parallel admins.
  perform 1 from public.enrollments e
    where e.id=v_req.enrollment_id
      and e.user_id=v_req.user_id
      and e.course_id=v_req.course_id
      and e.status='active'
    for update;
  if not found then raise exception 'Active enrolment is required'; end if;

  if exists (
    select 1 from public.lessons l
    where l.course_id=v_req.course_id
      and not exists (
        select 1 from public.lesson_progress p
        where p.user_id=v_req.user_id and p.lesson_id=l.id and p.is_completed
      )
  ) then raise exception 'All lessons must be completed first'; end if;

  if exists (
    select 1 from public.course_quizzes q
    where q.course_id=v_req.course_id and q.is_published and q.is_required
      and not exists (
        select 1 from public.course_quiz_attempts a
        where a.quiz_id=q.id and a.user_id=v_req.user_id and a.passed
      )
  ) then raise exception 'All required quizzes must be passed first'; end if;

  select * into v_previous
  from public.course_certificates
  where enrollment_id=v_req.enrollment_id
  order by certificate_version desc
  limit 1
  for update;

  if found then
    if v_previous.status='issued' then
      raise exception 'An active certificate already exists for this enrolment';
    end if;
    v_version := v_previous.certificate_version + 1;
  end if;

  insert into public.course_certificates(
    user_id, course_id, enrollment_id, certificate_code, issued_by, status,
    certificate_version, reissued_from_certificate_id
  ) values (
    v_req.user_id, v_req.course_id, v_req.enrollment_id,
    'MZ-CERT-' || left(upper(replace(gen_random_uuid()::text,'-','')),12),
    v_admin, 'issued', v_version,
    case when v_previous.id is null then null else v_previous.id end
  )
  returning * into v_cert;

  update public.course_certificate_requests
    set status='approved', reviewed_at=now(), reviewed_by=v_admin
    where id=p_request_id;

  return jsonb_build_object(
    'status','approved',
    'certificate_id',v_cert.id,
    'certificate_code',v_cert.certificate_code,
    'certificate_version',v_cert.certificate_version,
    'reissued_from_certificate_id',v_cert.reissued_from_certificate_id,
    'issued_at',v_cert.issued_at
  );
end;
$function$;

revoke all on function public.admin_review_course_certificate(uuid,text) from public, anon;
grant execute on function public.admin_review_course_certificate(uuid,text) to authenticated;
