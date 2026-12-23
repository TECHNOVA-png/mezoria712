-- Harden the existing server-graded Academy quiz workflow.
-- Attempts currently contain no rows, so score integrity constraints are safe to add.
alter table public.course_quiz_attempts
  add constraint course_quiz_attempts_score_bounds_check
  check (
    total_points > 0
    and score_points >= 0
    and score_points <= total_points
    and score_percent >= 0
    and score_percent <= 100
  );

-- Existing indexes course_quiz_attempts_user_idx and
-- course_quiz_questions_quiz_idx already cover these lookup prefixes.
-- Avoid creating duplicate indexes under new names.

-- The Edge Function validates the Supabase access token and derives p_user_id
-- from auth.getUser(). Do not let browser roles call this SECURITY DEFINER RPC
-- directly with an arbitrary user ID.
revoke all on function public.submit_course_quiz_for_user(uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.submit_course_quiz_for_user(uuid, uuid, jsonb)
  to service_role;

-- Keep existing table grants and admin RLS policy intact; the answer-key table
-- already has an admin-only policy, and the Edge Function uses service_role.
