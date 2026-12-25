-- Instructor quiz analytics expose aggregate outcomes only, scoped to active course assignments.
create or replace function public.get_instructor_quiz_analytics()
returns table (
  course_id uuid,
  course_title text,
  quiz_id uuid,
  quiz_title text,
  is_published boolean,
  is_required boolean,
  attempt_count bigint,
  passed_attempts bigint,
  average_score numeric,
  latest_attempt_at timestamptz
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
    q.id,
    q.title,
    q.is_published,
    q.is_required,
    count(a.id),
    count(a.id) filter (where a.passed),
    coalesce(round(avg(a.score_percent)::numeric, 1), 0::numeric),
    max(a.submitted_at)
  from public.course_quizzes q
  join public.courses c on c.id = q.course_id
  left join public.course_quiz_attempts a on a.quiz_id = q.id
  where (select private.is_course_instructor(c.id))
  group by c.id, c.title, q.id, q.title, q.is_published, q.is_required
  order by c.title, q.title;
end;
$function$;

revoke all on function public.get_instructor_quiz_analytics() from public, anon;
grant execute on function public.get_instructor_quiz_analytics() to authenticated;

comment on function public.get_instructor_quiz_analytics() is
  'Returns per-quiz aggregate attempt outcomes only for courses actively assigned to the authenticated instructor; no learner IDs, responses or answer keys.';
