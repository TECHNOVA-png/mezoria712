-- Remove direct learner writes to lesson progress. All writes go through the
-- SECURITY DEFINER save_lesson_progress RPC, which checks auth.uid() and enrollment.
drop policy if exists students_insert_own_enrolled_lesson_progress on public.lesson_progress;
drop policy if exists students_update_own_enrolled_lesson_progress on public.lesson_progress;

revoke insert, update on table public.lesson_progress from anon, authenticated;
grant select on table public.lesson_progress to authenticated;

comment on table public.lesson_progress is
  'Learner progress is read under RLS and written through public.save_lesson_progress, which enforces active enrollment and monotonic completion.';
