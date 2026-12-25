-- Course announcements: admin-authored, enrolled-learner visible, no email delivery.
create table if not exists public.course_announcements (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 title text not null check(char_length(btrim(title)) between 3 and 160),
 body text not null check(char_length(btrim(body)) between 10 and 8000),
 status text not null default 'draft' check(status in ('draft','published','archived')),
 created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 published_at timestamptz
);
create index if not exists course_announcements_course_status_date_idx
 on public.course_announcements(course_id,status,published_at desc);
alter table public.course_announcements enable row level security;
revoke all on public.course_announcements from public,anon,authenticated;
grant select,insert,update,delete on public.course_announcements to authenticated;
drop policy if exists "Admins manage course announcements" on public.course_announcements;
create policy "Admins manage course announcements" on public.course_announcements
 for all to authenticated using((select private.is_admin()))
 with check((select private.is_admin()));
drop policy if exists "Enrolled learners read course announcements" on public.course_announcements;
create policy "Enrolled learners read course announcements" on public.course_announcements
 for select to authenticated using(
  status='published' and exists(
   select 1 from public.enrollments e
   where e.course_id=course_announcements.course_id
    and e.user_id=(select auth.uid()) and e.status='active'
  )
);
comment on table public.course_announcements is 'Admin-published course updates visible only to actively enrolled learners.';
