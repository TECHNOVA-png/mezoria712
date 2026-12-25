-- Course-scoped instructor analytics. Returns aggregates only; no learner identifiers or answer keys.
create or replace function public.get_instructor_course_analytics()
returns table (
  course_id uuid,
  course_title text,
  active_learners bigint,
  published_quizzes bigint,
  quiz_attempts bigint,
  passed_attempts bigint,
  average_quiz_score numeric,
  assignment_submissions bigint,
  graded_submissions bigint,
  scheduled_sessions bigint,
  attendance_records bigint,
  present_or_late bigint,
  average_lesson_progress numeric
)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  return query
  select
    c.id,
    c.title,
    (select count(*) from public.enrollments e
      where e.course_id = c.id and e.status = 'active'),
    (select count(*) from public.course_quizzes q
      where q.course_id = c.id and q.is_published),
    (select count(*) from public.course_quizzes q
      join public.course_quiz_attempts a on a.quiz_id = q.id
      where q.course_id = c.id),
    (select count(*) from public.course_quizzes q
      join public.course_quiz_attempts a on a.quiz_id = q.id
      where q.course_id = c.id and a.passed),
    coalesce((select round(avg(a.score_percent)::numeric, 1)
      from public.course_quizzes q
      join public.course_quiz_attempts a on a.quiz_id = q.id
      where q.course_id = c.id), 0::numeric),
    (select count(*) from public.course_assignments a
      join public.course_assignment_submissions s on s.assignment_id = a.id
      where a.course_id = c.id),
    (select count(*) from public.course_assignments a
      join public.course_assignment_submissions s on s.assignment_id = a.id
      where a.course_id = c.id and s.status = 'graded'),
    (select count(*) from public.course_class_sessions s
      where s.course_id = c.id and s.status = 'scheduled'),
    (select count(*) from public.course_class_sessions s
      join public.course_class_attendance a on a.session_id = s.id
      where s.course_id = c.id),
    (select count(*) from public.course_class_sessions s
      join public.course_class_attendance a on a.session_id = s.id
      where s.course_id = c.id and a.status in ('present', 'late')),
    coalesce((
      select round(avg(
        case when lesson_totals.total_lessons = 0 then 0
          else 100.0 * coalesce(lesson_done.completed_lessons, 0) / lesson_totals.total_lessons
        end
      )::numeric, 1)
      from public.enrollments e
      cross join lateral (
        select count(*)::numeric as total_lessons
        from public.lessons l where l.course_id = e.course_id
      ) lesson_totals
      left join lateral (
        select count(*) filter (where lp.is_completed)::numeric as completed_lessons
        from public.lesson_progress lp
        where lp.course_id = e.course_id and lp.user_id = e.user_id
      ) lesson_done on true
      where e.course_id = c.id and e.status = 'active'
    ), 0::numeric)
  from public.courses c
  where (select private.is_course_instructor(c.id))
  order by c.title;
end;
$function$;

revoke all on function public.get_instructor_course_analytics() from public, anon;
grant execute on function public.get_instructor_course_analytics() to authenticated;

comment on function public.get_instructor_course_analytics() is
  'Returns aggregate learner, quiz, assignment, lesson-progress and attendance metrics only for the authenticated instructor active course assignments. Never returns learner identifiers, submitted answers or quiz answer keys.';
