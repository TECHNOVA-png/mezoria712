-- Attendance records for scheduled Academy class sessions.
create table if not exists public.course_class_attendance (
 id uuid primary key default gen_random_uuid(),
 session_id uuid not null references public.course_class_sessions(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 status text not null default 'present' check(status in ('present','absent','late','excused')),
 note text check(note is null or char_length(note)<=1000),
 marked_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
 marked_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(session_id,user_id)
);
create index if not exists course_class_attendance_user_recent_idx
 on public.course_class_attendance(user_id,marked_at desc);
create index if not exists course_class_attendance_session_status_idx
 on public.course_class_attendance(session_id,status);
alter table public.course_class_attendance enable row level security;
revoke all on public.course_class_attendance from public,anon,authenticated;
grant select,insert,update,delete on public.course_class_attendance to authenticated;
drop policy if exists "Admins manage class attendance" on public.course_class_attendance;
create policy "Admins manage class attendance" on public.course_class_attendance
 for all to authenticated using((select private.is_admin()))
 with check(
  (select private.is_admin())
  and exists(
   select 1 from public.course_class_sessions s
   join public.enrollments e on e.course_id=s.course_id
   where s.id=course_class_attendance.session_id
    and e.user_id=course_class_attendance.user_id and e.status='active'
  )
 );
drop policy if exists "Learners read own class attendance" on public.course_class_attendance;
create policy "Learners read own class attendance" on public.course_class_attendance
 for select to authenticated using(user_id=(select auth.uid()));
comment on table public.course_class_attendance is 'Admin-marked attendance; learners can read only their own records.';
