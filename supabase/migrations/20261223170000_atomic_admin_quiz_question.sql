-- Create a quiz question and its private answer key atomically.
-- Invoker security keeps the caller's authenticated role and admin RLS policies in force.
create or replace function public.admin_create_course_quiz_question(
  p_quiz_id uuid,
  p_question_text text,
  p_options jsonb,
  p_correct_option integer,
  p_explanation text,
  p_points integer,
  p_sort_order integer
)
returns uuid
language plpgsql
set search_path = ''
as $function$
declare
  v_question_id uuid;
begin
  if auth.uid() is null or not (select private.is_admin()) then
    raise exception 'Admin access required';
  end if;

  if p_quiz_id is null then
    raise exception 'Quiz is required';
  end if;
  if p_question_text is null
    or length(trim(p_question_text)) < 3
    or length(trim(p_question_text)) > 2000 then
    raise exception 'Question text must be between 3 and 2000 characters';
  end if;
  if p_options is null or jsonb_typeof(p_options) is distinct from 'array' then
    raise exception 'Answer options must be a JSON array';
  end if;
  if jsonb_array_length(p_options) < 2 or jsonb_array_length(p_options) > 8 then
    raise exception 'Provide between 2 and 8 answer options';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_options) as option_item(value)
    where jsonb_typeof(option_item.value) is distinct from 'string'
      or length(trim(option_item.value #>> '{}')) = 0
  ) then
    raise exception 'Answer options must be non-empty text';
  end if;
  if p_correct_option is null
    or p_correct_option < 0
    or p_correct_option >= jsonb_array_length(p_options) then
    raise exception 'Correct option is outside the answer list';
  end if;
  if p_points is null or p_points < 1 or p_points > 100 then
    raise exception 'Question points must be between 1 and 100';
  end if;
  if p_sort_order is null or p_sort_order < 0 then
    raise exception 'Question order must be zero or greater';
  end if;
  if not exists (
    select 1 from public.course_quizzes q where q.id = p_quiz_id
  ) then
    raise exception 'Quiz not found';
  end if;

  insert into public.course_quiz_questions (
    quiz_id, question_text, options, points, sort_order
  )
  values (
    p_quiz_id, trim(p_question_text), p_options, p_points, p_sort_order
  )
  returning id into v_question_id;

  insert into public.course_quiz_answer_keys (
    question_id, correct_option, explanation
  )
  values (
    v_question_id, p_correct_option, nullif(trim(p_explanation), '')
  );

  return v_question_id;
end;
$function$;

revoke all on function public.admin_create_course_quiz_question(uuid, text, jsonb, integer, text, integer, integer)
  from public, anon;
grant execute on function public.admin_create_course_quiz_question(uuid, text, jsonb, integer, text, integer, integer)
  to authenticated;
