-- Course-scoped instructor permissions. Assignments never grant global admin access.
create or replace function private.is_course_instructor(p_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.course_instructors ci
    where ci.course_id = p_course_id
      and ci.instructor_user_id = (select auth.uid())
      and ci.status = 'active'
  );
$function$;

revoke all on function private.is_course_instructor(uuid) from public, anon;
grant execute on function private.is_course_instructor(uuid) to authenticated;

-- Assignments: instructors can manage learning work only for courses assigned to them.
drop policy if exists "Assigned instructors manage course assignments" on public.course_assignments;
create policy "Assigned instructors manage course assignments"
on public.course_assignments for all to authenticated
using ((select private.is_course_instructor(course_id)))
with check (
  (select private.is_course_instructor(course_id))
  and created_by = (select auth.uid())
);

-- Instructors may inspect submissions for their own courses and grade them.
drop policy if exists "Assigned instructors read course submissions" on public.course_assignment_submissions;
create policy "Assigned instructors read course submissions"
on public.course_assignment_submissions for select to authenticated
using (
  exists (
    select 1 from public.course_assignments a
    where a.id = course_assignment_submissions.assignment_id
      and (select private.is_course_instructor(a.course_id))
  )
);

drop policy if exists "Assigned instructors grade course submissions" on public.course_assignment_submissions;
create policy "Assigned instructors grade course submissions"
on public.course_assignment_submissions for update to authenticated
using (
  exists (
    select 1 from public.course_assignments a
    where a.id = course_assignment_submissions.assignment_id
      and (select private.is_course_instructor(a.course_id))
  )
)
with check (
  exists (
    select 1 from public.course_assignments a
    where a.id = course_assignment_submissions.assignment_id
      and (select private.is_course_instructor(a.course_id))
      and (points_awarded is null or points_awarded <= a.max_points)
  )
  and (status <> 'graded' or (
    points_awarded is not null
    and graded_by = (select auth.uid())
    and graded_at is not null
  ))
);

-- Prevent instructors from changing learner identity, submitted work, or version history while grading.
create or replace function private.guard_instructor_submission_grading()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_course_id uuid;
begin
  if (select private.is_admin()) then
    return new;
  end if;

  select a.course_id into v_course_id
  from public.course_assignments a
  where a.id = old.assignment_id;

  if v_course_id is null or not (select private.is_course_instructor(v_course_id)) then
    raise exception 'Not authorised to grade this course submission' using errcode = '42501';
  end if;

  if new.id is distinct from old.id
    or new.assignment_id is distinct from old.assignment_id
    or new.user_id is distinct from old.user_id
    or new.response_text is distinct from old.response_text
    or new.attachment_url is distinct from old.attachment_url
    or new.is_late is distinct from old.is_late
    or new.submitted_at is distinct from old.submitted_at
    or new.version is distinct from old.version then
    raise exception 'Instructors may grade but cannot alter submitted learner work or its identity' using errcode = '42501';
  end if;

  if new.graded_by is distinct from (select auth.uid()) then
    raise exception 'The grading instructor must be the authenticated user' using errcode = '42501';
  end if;
  return new;
end;
$function$;

drop trigger if exists guard_instructor_submission_grading on public.course_assignment_submissions;
create trigger guard_instructor_submission_grading
before update on public.course_assignment_submissions
for each row execute function private.guard_instructor_submission_grading();

-- Class scheduling is scoped to assigned courses.
drop policy if exists "Assigned instructors manage class sessions" on public.course_class_sessions;
create policy "Assigned instructors manage class sessions"
on public.course_class_sessions for all to authenticated
using ((select private.is_course_instructor(course_id)))
with check (
  (select private.is_course_instructor(course_id))
  and created_by = (select auth.uid())
);

-- Attendance access is scoped to assigned course sessions and active learners.
drop policy if exists "Assigned instructors manage course attendance" on public.course_class_attendance;
create policy "Assigned instructors manage course attendance"
on public.course_class_attendance for all to authenticated
using (
  exists (
    select 1 from public.course_class_sessions s
    where s.id = course_class_attendance.session_id
      and (select private.is_course_instructor(s.course_id))
  )
)
with check (
  exists (
    select 1 from public.course_class_sessions s
    join public.enrollments e on e.course_id = s.course_id
    where s.id = course_class_attendance.session_id
      and (select private.is_course_instructor(s.course_id))
      and e.user_id = course_class_attendance.user_id
      and e.status = 'active'
  )
);

-- Q&A answers go through a narrow RPC; instructors cannot rewrite learner questions.
create or replace function public.answer_course_question(
  p_question_id uuid,
  p_answer_body text,
  p_status text default 'answered'
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_course_id uuid;
  v_question public.course_questions%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_question_id is null
    or p_answer_body is null
    or char_length(btrim(p_answer_body)) not between 10 and 4000
    or p_status not in ('answered','closed') then
    raise exception 'A valid answer and answered/closed status are required' using errcode = '22023';
  end if;

  select q.course_id into v_course_id
  from public.course_questions q
  where q.id = p_question_id;
  if v_course_id is null then
    raise exception 'Question not found' using errcode = 'P0002';
  end if;
  if not (select private.is_admin()) and not (select private.is_course_instructor(v_course_id)) then
    raise exception 'Not authorised to answer this course question' using errcode = '42501';
  end if;

  update public.course_questions
  set answer_body = btrim(p_answer_body),
      answered_by = (select auth.uid()),
      answered_at = now(),
      status = p_status,
      updated_at = now()
  where id = p_question_id
  returning * into v_question;

  return jsonb_build_object(
    'question_id', v_question.id,
    'status', v_question.status,
    'answered_at', v_question.answered_at
  );
end;
$function$;

revoke all on function public.answer_course_question(uuid,text,text) from public, anon, authenticated;
grant execute on function public.answer_course_question(uuid,text,text) to authenticated;

comment on function private.is_course_instructor(uuid) is 'Returns true only for an active instructor assignment in the supplied course; never grants global admin access.';
comment on function public.answer_course_question(uuid,text,text) is 'Narrow instructor/admin Q&A response action; preserves learner-authored question fields.';
