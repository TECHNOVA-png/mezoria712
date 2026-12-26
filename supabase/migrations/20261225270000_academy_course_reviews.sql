-- Learner course feedback with a moderation queue.
create table if not exists public.course_reviews (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 rating smallint not null check(rating between 1 and 5),
 review_text text not null check(char_length(btrim(review_text)) between 10 and 2000),
 status text not null default 'pending' check(status in ('pending','published','rejected')),
 admin_note text check(admin_note is null or char_length(admin_note)<=1000),
 moderated_by uuid references auth.users(id) on delete set null,
 moderated_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(course_id,user_id),
 check((status='pending' and moderated_at is null) or status<>'pending')
);
create index if not exists course_reviews_course_status_date_idx
 on public.course_reviews(course_id,status,created_at desc);
create index if not exists course_reviews_user_date_idx
 on public.course_reviews(user_id,created_at desc);
alter table public.course_reviews enable row level security;
revoke all on public.course_reviews from public,anon,authenticated;
grant select on public.course_reviews to anon,authenticated;
grant insert,update on public.course_reviews to authenticated;
drop policy if exists "Public read published course reviews" on public.course_reviews;
create policy "Public read published course reviews" on public.course_reviews
 for select to anon,authenticated using(status='published');
drop policy if exists "Learners read own course reviews" on public.course_reviews;
create policy "Learners read own course reviews" on public.course_reviews
 for select to authenticated using(user_id=(select auth.uid()));
drop policy if exists "Enrolled learners submit course reviews" on public.course_reviews;
create policy "Enrolled learners submit course reviews" on public.course_reviews
 for insert to authenticated with check(
  user_id=(select auth.uid()) and status='pending' and moderated_by is null and moderated_at is null
  and exists(select 1 from public.enrollments e where e.course_id=course_reviews.course_id and e.user_id=(select auth.uid()) and e.status='active')
 );
drop policy if exists "Learners edit pending course reviews" on public.course_reviews;
create policy "Learners edit pending course reviews" on public.course_reviews
 for update to authenticated using(user_id=(select auth.uid()) and status in ('pending','rejected'))
 with check(user_id=(select auth.uid()) and status='pending' and moderated_by is null and moderated_at is null
  and exists(select 1 from public.enrollments e where e.course_id=course_reviews.course_id and e.user_id=(select auth.uid()) and e.status='active'));
drop policy if exists "Admins moderate course reviews" on public.course_reviews;
create policy "Admins moderate course reviews" on public.course_reviews
 for all to authenticated using((select private.is_admin()))
 with check((select private.is_admin()));
comment on table public.course_reviews is 'One moderated learner review per course; only admins can publish or reject feedback.';
