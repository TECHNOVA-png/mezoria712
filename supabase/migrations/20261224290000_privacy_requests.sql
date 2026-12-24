-- Customer privacy/data-rights requests with owner-scoped access and admin-only handling.
create table if not exists public.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  request_type text not null check (request_type in ('access','correction','export','deletion','other')),
  details text not null check (char_length(btrim(details)) between 10 and 2000),
  status text not null default 'received' check (status in ('received','in_review','fulfilled','declined')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists privacy_requests_user_created_idx
  on public.privacy_requests (user_id, created_at desc);
create index if not exists privacy_requests_status_created_idx
  on public.privacy_requests (status, created_at desc);

alter table public.privacy_requests enable row level security;

drop policy if exists "Customers submit their own privacy requests" on public.privacy_requests;
create policy "Customers submit their own privacy requests"
  on public.privacy_requests for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Customers read their own privacy requests" on public.privacy_requests;
create policy "Customers read their own privacy requests"
  on public.privacy_requests for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Admins read privacy requests" on public.privacy_requests;
create policy "Admins read privacy requests"
  on public.privacy_requests for select to authenticated
  using ((select private.is_admin()));

drop policy if exists "Admins update privacy requests" on public.privacy_requests;
create policy "Admins update privacy requests"
  on public.privacy_requests for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

revoke all on public.privacy_requests from public, anon;
grant select on public.privacy_requests to authenticated;
revoke insert on public.privacy_requests from authenticated;
grant insert (user_id, request_type, details) on public.privacy_requests to authenticated;
grant update (status, admin_note, updated_at) on public.privacy_requests to authenticated;

comment on table public.privacy_requests is
  'Customer data-rights requests. Customers can create/read only their own requests; administrators handle status and notes.';
