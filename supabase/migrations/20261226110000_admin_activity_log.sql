-- Append-only admin audit trail for catalogue, inventory and order operations.
create table if not exists public.admin_activity_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  action text not null check (action in ('product_created','product_updated','inventory_adjusted','variant_inventory_adjusted','order_updated','payment_reviewed','refund_reviewed')),
  entity_type text not null check (entity_type in ('product','inventory','order','payment','refund')),
  entity_id uuid not null,
  summary text not null check (char_length(summary) between 1 and 240),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists admin_activity_log_created_at_idx
  on public.admin_activity_log (created_at desc);
create index if not exists admin_activity_log_entity_idx
  on public.admin_activity_log (entity_type, entity_id, created_at desc);

alter table public.admin_activity_log enable row level security;

drop policy if exists admin_activity_log_admin_read on public.admin_activity_log;
create policy admin_activity_log_admin_read
  on public.admin_activity_log for select
  to authenticated
  using (private.is_admin());

drop policy if exists admin_activity_log_admin_insert on public.admin_activity_log;
create policy admin_activity_log_admin_insert
  on public.admin_activity_log for insert
  to authenticated
  with check (private.is_admin() and actor_user_id = auth.uid());

revoke all on table public.admin_activity_log from anon;
grant select, insert on table public.admin_activity_log to authenticated;
