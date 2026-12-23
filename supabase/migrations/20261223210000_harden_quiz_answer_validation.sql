-- Reject malformed or null selected quiz answers before grading.
-- The Edge Function authenticates the bearer token and calls this RPC with service_role.
create or replace function public.submit_course_quiz_for_user(
  p_user_id uuid,
  p_quiz_id uuid,
  p_answers jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user uuid := p_user_id;
  v_course uuid;
  v_passing integer;
  v_score integer := 0;
  v_total integer := 0;
  v_correct integer := 0;
  v_count integer := 0;
  v_percent numeric(5,2) := 0;
  v_passed boolean := false;
  v_id uuid;
  v_selected integer;
  v_selected_numeric numeric;
  v_right integer;
  v_points integer;
  v_options_count integer;
  v_explanation text;
  v_answer jsonb;
  v_attempt uuid;
  v_feedback jsonb := '[]'::jsonb;
begin
  if v_user is null then
    raise exception 'Sign in required';
  end if;

  if p_quiz_id is null then
    raise exception 'Quiz is unavailable';
  end if;

  if p_answers is null
    or jsonb_typeof(p_answers) is distinct from 'array' then
    raise exception 'Invalid quiz answers';
  end if;

  if jsonb_array_length(p_answers) < 1
    or jsonb_array_length(p_answers) > 100 then
    raise exception 'Invalid quiz answers';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_answers) as submitted(value)
    group by submitted.value->>'question_id'
    having count(*) > 1
  ) then
    raise exception 'Duplicate question answers are not allowed';
  end if;

  select q.course_id, q.passing_score
    into v_course, v_passing
  from public.course_quizzes q
  where q.id = p_quiz_id
    and q.is_published;

  if v_course is null then
    raise exception 'Quiz is unavailable';
  end if;

  if not exists (
    select 1
    from public.enrollments e
    where e.user_id = v_user
      and e.course_id = v_course
      and e.status = 'active'
  ) then
    raise exception 'Active course enrolment required';
  end if;

  for v_answer in
    select submitted.value
    from jsonb_array_elements(p_answers) as submitted(value)
  loop
    if jsonb_typeof(v_answer) is distinct from 'object'
      or jsonb_typeof(v_answer->'question_id') is distinct from 'string'
      or jsonb_typeof(v_answer->'selected_option') is distinct from 'number' then
      raise exception 'Each answer must include a question ID and numeric selected option';
    end if;

    begin
      v_id := (v_answer->>'question_id')::uuid;
      v_selected_numeric := (v_answer->>'selected_option')::numeric;
    exception when others then
      raise exception 'Invalid answer format';
    end;

    if v_selected_numeric <> trunc(v_selected_numeric)
      or v_selected_numeric < 0
      or v_selected_numeric > 7 then
      raise exception 'Selected option must be a whole-number option index';
    end if;
    v_selected := v_selected_numeric::integer;

    select q.points,
           k.correct_option,
           jsonb_array_length(q.options),
           k.explanation
      into v_points, v_right, v_options_count, v_explanation
    from public.course_quiz_questions q
    join public.course_quiz_answer_keys k on k.question_id = q.id
    where q.id = v_id
      and q.quiz_id = p_quiz_id;

    if not found then
      raise exception 'Invalid question in submission';
    end if;

    if v_selected < 0 or v_selected >= v_options_count then
      raise exception 'Invalid selected option';
    end if;

    v_total := v_total + v_points;
    v_count := v_count + 1;
    if v_selected = v_right then
      v_score := v_score + v_points;
      v_correct := v_correct + 1;
    end if;

    v_feedback := v_feedback || jsonb_build_array(jsonb_build_object(
      'question_id', v_id,
      'correct_option', v_right,
      'selected_option', v_selected,
      'is_correct', v_selected = v_right,
      'explanation', v_explanation
    ));
  end loop;

  if v_count <> (
    select count(*)
    from public.course_quiz_questions
    where quiz_id = p_quiz_id
  ) then
    raise exception 'Answer every quiz question before submitting';
  end if;

  if v_total = 0 then
    raise exception 'Quiz has no graded questions';
  end if;

  v_percent := round((v_score::numeric / v_total::numeric) * 100, 2);
  v_passed := v_percent >= v_passing;

  insert into public.course_quiz_attempts (
    quiz_id, user_id, score_points, total_points, score_percent, passed, answers
  )
  values (
    p_quiz_id, v_user, v_score, v_total, v_percent, v_passed, p_answers
  )
  returning id into v_attempt;

  return jsonb_build_object(
    'attempt_id', v_attempt,
    'score_percent', v_percent,
    'passed', v_passed,
    'correct_count', v_correct,
    'question_count', v_count,
    'passing_score', v_passing,
    'feedback', v_feedback
  );
end;
$function$;

-- The Edge Function validates the access token and supplies the matching user ID.
-- Browser roles must never call this SECURITY DEFINER RPC directly.
revoke all on function public.submit_course_quiz_for_user(uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.submit_course_quiz_for_user(uuid, uuid, jsonb)
  to service_role;

comment on function public.submit_course_quiz_for_user(uuid, uuid, jsonb) is
  'Server-only quiz grading. Rejects null, malformed, non-numeric, fractional and out-of-range selected options before recording an attempt.';
