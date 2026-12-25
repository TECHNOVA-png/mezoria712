-- Academy assignments with learner-scoped submissions and admin-only grading.
-- Staged migration: review and apply through the normal release process; never auto-applied.
create table if not exists public.course_assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 160),
  instructions text not null check (char_length(btrim(instructions)) between 10 and 10000),
  due_at timestamptz,
  max_points integer not null default 100 check (max_points between 1 and 1000),
  status text not null default 'draft' check (status in ('draft','published','closed')),
  created_by uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);
create index if not exists course_assignments_course_status_due_idx
  on public.course_assignments(course_id,status,due_at);

create table if not exists public.course_assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.course_assignments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  response_text text not null check (char_length(btrim(response_text)) between 1 and 10000),
  attachment_url text check (attachment_url is null or (char_length(attachment_url) <= 2048 and attachment_url ~ '^https://')),
  status text not null default 'submitted' check (status in ('submitted','graded','returned')),
  is_late boolean not null default false,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  points_awarded integer check (points_awarded is null or points_awarded >= 0),
  feedback text check (feedback is null or char_length(feedback) <= 5000),
  graded_by uuid references auth.users(id) on delete set null,
  graded_at timestamptz,
  version integer not null default 1 check (version > 0),
  unique(assignment_id,user_id)
);
create index if not exists course_assignment_submissions_user_recent_idx
  on public.course_assignment_submissions(user_id,submitted_at desc);
create index if not exists course_assignment_submissions_assignment_status_idx
  on public.course_assignment_submissions(assignment_id,status,submitted_at desc);

alter table public.course_assignments enable row level security;
alter table public.course_assignment_submissions enable row level security;
revoke all on public.course_assignments,public.course_assignment_submissions from anon,authenticated;
grant select,insert,update,delete on public.course_assignments to authenticated;
grant select,update on public.course_assignment_submissions to authenticated;

drop policy if exists "Admins manage course assignments" on public.course_assignments;
create policy "Admins manage course assignments" on public.course_assignments
for all to authenticated using ((select private.is_admin()))
with check ((select private.is_admin()));

drop policy if exists "Enrolled learners read published assignments" on public.course_assignments;
create policy "Enrolled learners read published assignments" on public.course_assignments
for select to authenticated using (
  status in ('published','closed') and exists (
    select 1 from public.enrollments e
    where e.course_id = course_assignments.course_id
      and e.user_id = (select auth.uid()) and e.status = 'active'
  )
);

drop policy if exists "Learners read own assignment submissions" on public.course_assignment_submissions;
create policy "Learners read own assignment submissions" on public.course_assignment_submissions
for select to authenticated using (user_id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists "Admins grade assignment submissions" on public.course_assignment_submissions;
create policy "Admins grade assignment submissions" on public.course_assignment_submissions
for update to authenticated using ((select private.is_admin()))
with check (
  (select private.is_admin())
  and (points_awarded is null or exists (
    select 1 from public.course_assignments a
    where a.id = assignment_id and points_awarded <= a.max_points
  ))
  and (status <> 'graded' or (points_awarded is not null and graded_by = (select auth.uid()) and graded_at is not null))
);

create or replace function public.submit_course_assignment(
  p_assignment_id uuid,
  p_response_text text,
  p_attachment_url text default null
) returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_assignment public.course_assignments%rowtype;
  v_submission public.course_assignment_submissions%rowtype;
begin
  if v_user is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_assignment_id is null or p_response_text is null or char_length(btrim(p_response_text)) not between 1 and 10000 then
    raise exception 'A response of 1 to 10,000 characters is required' using errcode='22023';
  end if;
  if p_attachment_url is not null and (char_length(p_attachment_url)>2048 or p_attachment_url !~ '^https://') then
    raise exception 'Attachment link must be a valid HTTPS URL' using errcode='22023';
  end if;
  select * into v_assignment from public.course_assignments
  where id=p_assignment_id and status='published';
  if not found then raise exception 'Assignment is not available' using errcode='P0002'; end if;
  if not exists(select 1 from public.enrollments e where e.course_id=v_assignment.course_id and e.user_id=v_user and e.status='active') then
    raise exception 'Active course enrolment required' using errcode='42501';
  end if;
  insert into public.course_assignment_submissions(
    assignment_id,user_id,response_text,attachment_url,is_late,submitted_at,updated_at,version
  ) values(
    v_assignment.id,v_user,btrim(p_response_text),nullif(btrim(p_attachment_url),''),
    v_assignment.due_at is not null and now()>v_assignment.due_at,now(),now(),1
  )
  on conflict(assignment_id,user_id) do update set
    response_text=excluded.response_text,
    attachment_url=excluded.attachment_url,
    is_late=excluded.is_late,
    status='submitted',
    submitted_at=now(),
    updated_at=now(),
    points_awarded=null,
    feedback=null,
    graded_by=null,
    graded_at=null,
    version=public.course_assignment_submissions.version+1
  where public.course_assignment_submissions.status <> 'graded'
  returning * into v_submission;
  if v_submission.id is null then raise exception 'A graded submission cannot be replaced' using errcode='55000'; end if;
  return jsonb_build_object('submission_id',v_submission.id,'status',v_submission.status,'is_late',v_submission.is_late,'version',v_submission.version,'submitted_at',v_submission.submitted_at);
end;
$function$;

revoke all on function public.submit_course_assignment(uuid,text,text) from public,anon,authenticated;
grant execute on function public.submit_course_assignment(uuid,text,text) to authenticated;

comment on table public.course_assignments is 'Admin-authored assignments for published course learners.';
comment on table public.course_assignment_submissions is 'One versioned submission per learner and assignment; only admins can grade.';
