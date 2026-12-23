-- Private, learner-owned certificate PDF archive. All object writes and signed URLs
-- are issued by the authenticated archive-course-certificate Edge Function.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('course-certificates', 'course-certificates', false, 5242880, array['application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = array['application/pdf'];

create table if not exists public.course_certificate_archives (
  id uuid primary key default gen_random_uuid(),
  certificate_id uuid not null references public.course_certificates(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique,
  file_size_bytes bigint not null check (file_size_bytes between 1 and 5242880),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint course_certificate_archives_certificate_unique unique (certificate_id),
  constraint course_certificate_archives_user_path check (
    storage_path = user_id::text || '/' || certificate_id::text || '.pdf'
  )
);

create index if not exists course_certificate_archives_user_created_idx
  on public.course_certificate_archives (user_id, created_at desc);

alter table public.course_certificate_archives enable row level security;

revoke all on public.course_certificate_archives from public, anon, authenticated;
grant select on public.course_certificate_archives to authenticated;
grant all on public.course_certificate_archives to service_role;

drop policy if exists "Learners read their own certificate archives" on public.course_certificate_archives;
create policy "Learners read their own certificate archives"
  on public.course_certificate_archives
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Admins read certificate archives" on public.course_certificate_archives;
create policy "Admins read certificate archives"
  on public.course_certificate_archives
  for select
  to authenticated
  using ((select private.is_admin()));

-- Intentionally no browser policies on storage.objects for this bucket.
-- The service-role Edge Function validates certificate ownership and status
-- before upload/download URL signing; the bucket remains private.
