-- Course Q&A: enrolled learners ask questions; admins/instructors can answer.
create table if not exists public.course_questions (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 question_title text not null check(char_length(btrim(question_title)) between 5 and 160),
 question_body text not null check(char_length(btrim(question_body)) between 10 and 4000),
 answer_body text check(answer_body is null or char_length(answer_body)<=4000),
 answered_by uuid references auth.users(id) on delete set null,
 answered_at timestamptz,
 status text not null default 'open' check(status in ('open','answered','closed')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check((status='answered' and answer_body is not null and answered_at is not null) or status<>'answered')
);
create index if not exists course_questions_course_status_date_idx on public.course_questions(course_id,status,created_at desc);
create index if not exists course_questions_user_date_idx on public.course_questions(user_id,created_at desc);
alter table public.course_questions enable row level security;
revoke all on public.course_questions from public,anon,authenticated;
grant select,insert,update on public.course_questions to authenticated;
drop policy if exists "Learners read own and answered course questions" on public.course_questions;
create policy "Learners read own and answered course questions" on public.course_questions for select to authenticated
 using(user_id=(select auth.uid()) or status='answered' or (select private.is_admin()));
drop policy if exists "Enrolled learners ask course questions" on public.course_questions;
create policy "Enrolled learners ask course questions" on public.course_questions for insert to authenticated
 with check(user_id=(select auth.uid()) and status='open' and answer_body is null and answered_by is null and answered_at is null
 and exists(select 1 from public.enrollments e where e.course_id=course_questions.course_id and e.user_id=(select auth.uid()) and e.status='active'));
drop policy if exists "Learners edit own unanswered questions" on public.course_questions;
create policy "Learners edit own unanswered questions" on public.course_questions for update to authenticated
 using(user_id=(select auth.uid()) and status='open' and answer_body is null)
 with check(user_id=(select auth.uid()) and status='open' and answer_body is null and answered_by is null and answered_at is null
 and exists(select 1 from public.enrollments e where e.course_id=course_questions.course_id and e.user_id=(select auth.uid()) and e.status='active'));
drop policy if exists "Admins manage course Q&A" on public.course_questions;
create policy "Admins manage course Q&A" on public.course_questions for all to authenticated
 using((select private.is_admin())) with check((select private.is_admin()));
comment on table public.course_questions is 'Course Q&A for enrolled learners with admin-managed answers and moderation.';
