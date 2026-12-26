-- Preserve trustworthy attendance attribution for instructor and admin writes.
create or replace function private.guard_course_attendance_attribution()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (select private.is_admin()) then
    if tg_op = 'UPDATE' and (
      new.session_id is distinct from old.session_id
      or new.user_id is distinct from old.user_id
      or new.marked_at is distinct from old.marked_at
    ) then
      raise exception 'Attendance identity and original mark time are immutable' using errcode = '42501';
    end if;
    return new;
  end if;

  if not (select private.is_course_instructor((
    select s.course_id from public.course_class_sessions s where s.id = new.session_id
  ))) then
    raise exception 'Only an assigned course instructor may mark attendance' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if new.marked_by is distinct from (select auth.uid()) then
      raise exception 'Attendance must be attributed to the signed-in instructor' using errcode = '42501';
    end if;
  else
    if new.session_id is distinct from old.session_id
      or new.user_id is distinct from old.user_id
      or new.marked_by is distinct from old.marked_by
      or new.marked_at is distinct from old.marked_at then
      raise exception 'Instructors may update status and note, not attendance identity or attribution' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists guard_course_attendance_attribution on public.course_class_attendance;
create trigger guard_course_attendance_attribution
before insert or update on public.course_class_attendance
for each row execute function private.guard_course_attendance_attribution();

revoke all on function private.guard_course_attendance_attribution() from public, anon, authenticated;

comment on function private.guard_course_attendance_attribution() is
  'Prevents instructor spoofing or rewriting attendance identity, original timestamp and marking attribution.';
