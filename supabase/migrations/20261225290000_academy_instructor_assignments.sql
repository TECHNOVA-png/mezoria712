-- Explicit course-to-instructor assignments; does not grant global admin privileges.
create table if not exists public.course_instructors (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 instructor_user_id uuid not null references auth.users(id) on delete restrict,
 assigned_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
 status text not null default 'active' check(status in ('active','revoked')),
 assigned_at timestamptz not null default now(),
 revoked_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(course_id,instructor_user_id),
 check((status='active' and revoked_at is null) or (status='revoked' and revoked_at is not null))
);
create index if not exists course_instructors_user_status_idx on public.course_instructors(instructor_user_id,status,assigned_at desc);
create index if not exists course_instructors_course_status_idx on public.course_instructors(course_id,status);
alter table public.course_instructors enable row level security;
revoke all on public.course_instructors from public,anon,authenticated;
grant select,insert,update on public.course_instructors to authenticated;
drop policy if exists "Admins manage course instructors" on public.course_instructors;
create policy "Admins manage course instructors" on public.course_instructors for all to authenticated
 using((select private.is_admin())) with check((select private.is_admin()));
drop policy if exists "Instructors read own course assignments" on public.course_instructors;
create policy "Instructors read own course assignments" on public.course_instructors for select to authenticated
 using(instructor_user_id=(select auth.uid()));
comment on table public.course_instructors is 'Admin-managed instructor/course assignment registry. Assignment alone does not grant admin privileges or permission to modify course content.';
