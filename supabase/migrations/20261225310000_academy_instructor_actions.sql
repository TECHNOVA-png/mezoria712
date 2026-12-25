-- Let active course instructors read Q&A only in their assigned courses.
-- Answers remain restricted to the narrow answer_course_question RPC.
drop policy if exists "Assigned instructors read assigned course questions" on public.course_questions;
create policy "Assigned instructors read assigned course questions"
on public.course_questions for select to authenticated
using ((select private.is_course_instructor(course_id)));

comment on policy "Assigned instructors read assigned course questions" on public.course_questions
is 'Active instructors can read discussion threads only for courses assigned to their account.';
