-- Scheduled Academy classes with admin-managed lifecycle and enrolled-learner visibility.
create table if not exists public.course_class_sessions (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 title text not null check(char_length(btrim(title)) between 3 and 160),
 description text not null default '' check(char_length(description)<=5000),
 starts_at timestamptz not null,
 ends_at timestamptz not null,
 meeting_url text check(meeting_url is null or (char_length(meeting_url)<=2048 and meeting_url ~ '^https://')),
 status text not null default 'scheduled' check(status in ('scheduled','cancelled','completed')),
 created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(ends_at>starts_at),
 check(ends_at-starts_at<=interval '12 hours')
);
create index if not exists course_class_sessions_course_start_idx
 on public.course_class_sessions(course_id,starts_at,status);
create index if not exists course_class_sessions_start_status_idx
 on public.course_class_sessions(starts_at,status);
alter table public.course_class_sessions enable row level security;
revoke all on public.course_class_sessions from public,anon,authenticated;
grant select,insert,update,delete on public.course_class_sessions to authenticated;
drop policy if exists "Admins manage class sessions" on public.course_class_sessions;
create policy "Admins manage class sessions" on public.course_class_sessions
 for all to authenticated using((select private.is_admin()))
 with check((select private.is_admin()));
drop policy if exists "Enrolled learners read class sessions" on public.course_class_sessions;
create policy "Enrolled learners read class sessions" on public.course_class_sessions
 for select to authenticated using(
  exists(select 1 from public.enrollments e
   where e.course_id=course_class_sessions.course_id
    and e.user_id=(select auth.uid()) and e.status='active')
 );
comment on table public.course_class_sessions is 'Admin-scheduled Academy class sessions; only actively enrolled learners can view session details.';
