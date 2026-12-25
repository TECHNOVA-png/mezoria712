-- Seller tenancy schema foundation (staged only; not applied to production).
-- Browser roles are read-only until audited transactional RPC workflows exist.
create schema if not exists private;

create table if not exists public.seller_stores (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 2 and 80),
  slug text not null check (slug = lower(slug) and slug ~ '^[a-z0-9]([a-z0-9-]{1,46}[a-z0-9])?$'),
  status text not null default 'draft' check (status in ('draft','in_review','published','suspended','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists seller_stores_slug_lower_uidx on public.seller_stores (lower(slug));
create index if not exists seller_stores_owner_created_idx on public.seller_stores (owner_user_id, created_at desc);

create table if not exists public.seller_store_memberships (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete restrict,
  role text not null check (role in ('owner','manager','catalog_editor','designer','analyst','support_readonly')),
  is_active boolean not null default true,
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  unique (store_id, user_id),
  check (role <> 'owner' or is_active = true)
);
create index if not exists seller_store_memberships_user_active_idx on public.seller_store_memberships (user_id, is_active, store_id);

create table if not exists public.seller_store_invitations (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete cascade,
  email text not null check (char_length(btrim(email)) between 3 and 254 and position('@' in email) > 1),
  role text not null check (role in ('manager','catalog_editor','designer','analyst','support_readonly')),
  token_hash text not null unique check (char_length(token_hash) between 32 and 256),
  status text not null default 'pending' check (status in ('pending','accepted','revoked','expired')),
  expires_at timestamptz not null,
  created_by uuid not null references auth.users(id) on delete restrict,
  accepted_by uuid references auth.users(id) on delete restrict,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  check (expires_at > created_at),
  check ((status = 'accepted' and accepted_by is not null and accepted_at is not null) or status <> 'accepted')
);
create index if not exists seller_store_invitations_store_status_idx on public.seller_store_invitations (store_id, status, created_at desc);
create unique index if not exists seller_store_one_pending_invite_email_uidx on public.seller_store_invitations (store_id, lower(email)) where status = 'pending';

create table if not exists public.seller_store_events (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in ('store_created','store_status_changed','member_invited','invitation_accepted','invitation_revoked','member_revoked','ownership_transferred','slug_changed')),
  target_user_id uuid references auth.users(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb check (octet_length(metadata::text) <= 8192),
  created_at timestamptz not null default now()
);
create index if not exists seller_store_events_store_created_idx on public.seller_store_events (store_id, created_at desc);

create or replace function private.is_active_seller_store_member(p_store_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = p_store_id
      and m.user_id = (select auth.uid())
      and m.is_active = true
  );
$$;
revoke all on function private.is_active_seller_store_member(uuid) from public, anon;
grant execute on function private.is_active_seller_store_member(uuid) to authenticated, service_role;

alter table public.seller_stores enable row level security;
alter table public.seller_store_memberships enable row level security;
alter table public.seller_store_invitations enable row level security;
alter table public.seller_store_events enable row level security;

drop policy if exists "Store members read their stores" on public.seller_stores;
create policy "Store members read their stores" on public.seller_stores for select to authenticated
using ((select private.is_admin()) or (select private.is_active_seller_store_member(id)));

drop policy if exists "Store members read store membership" on public.seller_store_memberships;
create policy "Store members read store membership" on public.seller_store_memberships for select to authenticated
using ((select private.is_admin()) or (select private.is_active_seller_store_member(store_id)));

drop policy if exists "Store members read store invitations" on public.seller_store_invitations;
create policy "Store members read store invitations" on public.seller_store_invitations for select to authenticated
using ((select private.is_admin()) or ((select private.is_active_seller_store_member(store_id)) and created_by = (select auth.uid())));

drop policy if exists "Admins read seller store events" on public.seller_store_events;
create policy "Admins read seller store events" on public.seller_store_events for select to authenticated
using ((select private.is_admin()));

revoke all on public.seller_stores, public.seller_store_memberships, public.seller_store_invitations, public.seller_store_events from public, anon, authenticated;
grant select on public.seller_stores, public.seller_store_memberships, public.seller_store_events to authenticated;
grant select (id, store_id, email, role, status, expires_at, created_by, accepted_by, accepted_at, created_at)
  on public.seller_store_invitations to authenticated;
grant all on public.seller_stores, public.seller_store_memberships, public.seller_store_invitations, public.seller_store_events to service_role;

comment on table public.seller_stores is 'Third-party seller storefront identity; separate from first-party MÉZORIA commerce.';
comment on table public.seller_store_memberships is 'Store-scoped staff membership; browser roles are read-only until reviewed RPCs exist.';
comment on table public.seller_store_invitations is 'Invitation metadata stores token hashes only, never raw invitation tokens.';
comment on table public.seller_store_events is 'Seller-store audit events; metadata must exclude secrets and payment credentials.';
