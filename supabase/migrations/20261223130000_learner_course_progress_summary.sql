-- Learner-facing course completion summary.
-- SECURITY INVOKER keeps the underlying table RLS policies in force.
create or replace view public.learner_course_progress
with (security_invoker = true)
as
select
  e.id as enrollment_id,
  e.user_id,
  e.course_id,
  e.status as enrollment_status,
  e.enrolled_at,
  c.title as course_title,
  coalesce(lp.completed_lessons, 0)::integer as completed_lessons,
  coalesce(lt.total_lessons, 0)::integer as total_lessons,
  case
    when coalesce(lt.total_lessons, 0) = 0 then 0
    else round(100.0 * coalesce(lp.completed_lessons, 0) / lt.total_lessons)::integer
  end as lesson_progress_percent,
  coalesce(qt.required_quizzes, 0)::integer as required_quizzes,
  coalesce(qp.passed_required_quizzes, 0)::integer as passed_required_quizzes,
  (coalesce(lt.total_lessons, 0) > 0
    and coalesce(lp.completed_lessons, 0) >= lt.total_lessons
    and coalesce(qp.passed_required_quizzes, 0) >= coalesce(qt.required_quizzes, 0)
  ) as completion_eligible,
  cert.certificate_code,
  cert.certificate_status,
  req.latest_request_status,
  req.latest_requested_at
from public.enrollments e
join public.courses c on c.id = e.course_id
left join lateral (
  select count(*)::integer as total_lessons
  from public.lessons l
  where l.course_id = e.course_id
) lt on true
left join lateral (
  select count(*) filter (where p.is_completed)::integer as completed_lessons
  from public.lesson_progress p
  where p.user_id = e.user_id and p.course_id = e.course_id
) lp on true
left join lateral (
  select count(*)::integer as required_quizzes
  from public.course_quizzes q
  where q.course_id = e.course_id and q.is_published and q.is_required
) qt on true
left join lateral (
  select count(distinct q.id)::integer as passed_required_quizzes
  from public.course_quizzes q
  where q.course_id = e.course_id
    and q.is_published and q.is_required
    and exists (
      select 1 from public.course_quiz_attempts a
      where a.quiz_id = q.id and a.user_id = e.user_id and a.passed
    )
) qp on true
left join lateral (
  select cc.certificate_code, cc.status as certificate_status
  from public.course_certificates cc
  where cc.enrollment_id = e.id
  order by cc.issued_at desc
  limit 1
) cert on true
left join lateral (
  select cr.status as latest_request_status, cr.requested_at as latest_requested_at
  from public.course_certificate_requests cr
  where cr.enrollment_id = e.id
  order by cr.requested_at desc
  limit 1
) req on true
where e.user_id = (select auth.uid()) or (select private.is_admin());

comment on view public.learner_course_progress is
  'RLS-respecting per-enrollment lesson, required quiz, and certificate summary for learner dashboards.';

grant select on public.learner_course_progress to authenticated;

create index if not exists lesson_progress_user_course_completion_idx
  on public.lesson_progress (user_id, course_id, is_completed);

create index if not exists course_certificate_requests_enrollment_recent_idx
  on public.course_certificate_requests (enrollment_id, requested_at desc);

