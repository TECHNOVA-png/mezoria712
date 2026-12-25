-- Seller commerce foundation: isolated orders, inventory reservations and immutable ledger.
-- STAGED ONLY. Do not apply to production without explicit approval.
-- Checkout/payment capture is intentionally not enabled by this migration.

create table if not exists public.seller_store_orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete restrict,
  order_number text not null unique,
  buyer_user_id uuid references auth.users(id) on delete set null,
  buyer_email text not null check (char_length(btrim(buyer_email)) between 3 and 254),
  currency text not null check (currency in ('PKR','USD')),
  subtotal numeric(12,2) not null check (subtotal > 0),
  shipping_total numeric(12,2) not null default 0 check (shipping_total >= 0),
  tax_total numeric(12,2) not null default 0 check (tax_total >= 0),
  discount_total numeric(12,2) not null default 0 check (discount_total >= 0),
  total numeric(12,2) not null check (total > 0),
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment','payment_review','paid','processing','shipped','completed','cancelled','refunded')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid','proof_submitted','under_review','verified','rejected','refunded')),
  payment_method text check (payment_method in ('manual_bank','manual_wallet','cash_on_delivery','other_manual')),
  shipping_snapshot jsonb not null default '{}'::jsonb check (octet_length(shipping_snapshot::text) <= 8192),
  buyer_note text check (buyer_note is null or char_length(buyer_note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (total = subtotal + shipping_total + tax_total - discount_total)
);
create index if not exists seller_store_orders_store_created_idx
  on public.seller_store_orders(store_id,created_at desc);
create index if not exists seller_store_orders_buyer_created_idx
  on public.seller_store_orders(buyer_user_id,created_at desc);

create table if not exists public.seller_store_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.seller_store_orders(id) on delete restrict,
  store_id uuid not null references public.seller_stores(id) on delete restrict,
  product_id uuid references public.seller_store_products(id) on delete set null,
  product_snapshot jsonb not null check (octet_length(product_snapshot::text) <= 16384),
  quantity integer not null check (quantity between 1 and 1000),
  unit_price numeric(12,2) not null check (unit_price > 0),
  line_total numeric(12,2) not null check (line_total = unit_price * quantity),
  created_at timestamptz not null default now()
);
create index if not exists seller_store_order_items_order_idx
  on public.seller_store_order_items(order_id);
create index if not exists seller_store_order_items_store_idx
  on public.seller_store_order_items(store_id,created_at desc);

create table if not exists public.seller_store_inventory_reservations (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete restrict,
  product_id uuid not null references public.seller_store_products(id) on delete restrict,
  order_id uuid not null references public.seller_store_orders(id) on delete restrict,
  quantity integer not null check (quantity between 1 and 1000),
  status text not null default 'reserved' check (status in ('reserved','committed','released','expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique(product_id,order_id),
  check ((status = 'reserved' and resolved_at is null) or status <> 'reserved')
);
create index if not exists seller_store_inventory_reservations_active_idx
  on public.seller_store_inventory_reservations(product_id,status,expires_at);

-- Admin-controlled platform fee. NULL means checkout must remain disabled until configured.
create table if not exists public.seller_store_commerce_settings (
  store_id uuid primary key references public.seller_stores(id) on delete cascade,
  platform_fee_bps integer check (platform_fee_bps between 0 and 3000),
  payout_minimum numeric(12,2) not null default 0 check (payout_minimum >= 0),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.seller_store_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete restrict,
  order_id uuid references public.seller_store_orders(id) on delete restrict,
  payout_request_id uuid,
  entry_type text not null check (entry_type in (
    'order_gross','platform_fee','seller_net','refund_debit','payout_reserve',
    'payout_release','payout_paid','adjustment_credit','adjustment_debit'
  )),
  amount numeric(12,2) not null check (amount <> 0),
  currency text not null check (currency in ('PKR','USD')),
  idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 160),
  metadata jsonb not null default '{}'::jsonb check (octet_length(metadata::text) <= 4096),
  created_at timestamptz not null default now()
);
create index if not exists seller_store_ledger_store_created_idx
  on public.seller_store_ledger_entries(store_id,created_at desc);
create index if not exists seller_store_ledger_order_idx
  on public.seller_store_ledger_entries(order_id) where order_id is not null;

create table if not exists public.seller_store_payout_requests (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.seller_stores(id) on delete restrict,
  requested_by uuid not null references auth.users(id) on delete restrict,
  amount numeric(12,2) not null check (amount > 0),
  currency text not null check (currency in ('PKR','USD')),
  destination_snapshot jsonb not null check (octet_length(destination_snapshot::text) <= 4096),
  status text not null default 'requested'
    check (status in ('requested','under_review','approved','rejected','processing','paid','cancelled')),
  review_note text check (review_note is null or char_length(review_note) <= 500),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists seller_store_payout_requests_store_created_idx
  on public.seller_store_payout_requests(store_id,created_at desc);

-- Enforce immutable financial history: corrections must be compensating entries.
create or replace function private.prevent_seller_ledger_mutation()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  raise exception 'Seller ledger entries are immutable; append a compensating entry'
    using errcode = '55000';
end;
$$;
drop trigger if exists seller_store_ledger_immutable on public.seller_store_ledger_entries;
create trigger seller_store_ledger_immutable
before update or delete on public.seller_store_ledger_entries
for each row execute function private.prevent_seller_ledger_mutation();

alter table public.seller_store_orders enable row level security;
alter table public.seller_store_order_items enable row level security;
alter table public.seller_store_inventory_reservations enable row level security;
alter table public.seller_store_commerce_settings enable row level security;
alter table public.seller_store_ledger_entries enable row level security;
alter table public.seller_store_payout_requests enable row level security;

revoke all on public.seller_store_orders,public.seller_store_order_items,
  public.seller_store_inventory_reservations,public.seller_store_commerce_settings,
  public.seller_store_ledger_entries,public.seller_store_payout_requests
  from public,anon,authenticated;
grant select on public.seller_store_orders,public.seller_store_order_items,
  public.seller_store_inventory_reservations,public.seller_store_ledger_entries,
  public.seller_store_payout_requests to authenticated;
grant all on public.seller_store_orders,public.seller_store_order_items,
  public.seller_store_inventory_reservations,public.seller_store_commerce_settings,
  public.seller_store_ledger_entries,public.seller_store_payout_requests to service_role;

drop policy if exists "Seller team reads store orders" on public.seller_store_orders;
create policy "Seller team reads store orders" on public.seller_store_orders
for select to authenticated using (
  (select private.is_admin()) or exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = seller_store_orders.store_id
      and m.user_id = (select auth.uid()) and m.is_active = true
      and m.role in ('owner','manager','support_readonly','analyst')
  )
);
drop policy if exists "Seller team reads order items" on public.seller_store_order_items;
create policy "Seller team reads order items" on public.seller_store_order_items
for select to authenticated using (
  (select private.is_admin()) or exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = seller_store_order_items.store_id
      and m.user_id = (select auth.uid()) and m.is_active = true
      and m.role in ('owner','manager','support_readonly','analyst')
  )
);
drop policy if exists "Seller managers read inventory reservations" on public.seller_store_inventory_reservations;
create policy "Seller managers read inventory reservations" on public.seller_store_inventory_reservations
for select to authenticated using (
  (select private.is_admin()) or exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = seller_store_inventory_reservations.store_id
      and m.user_id = (select auth.uid()) and m.is_active = true
      and m.role in ('owner','manager','catalog_editor')
  )
);
drop policy if exists "Admins read commerce settings" on public.seller_store_commerce_settings;
create policy "Admins read commerce settings" on public.seller_store_commerce_settings
for select to authenticated using ((select private.is_admin()));
drop policy if exists "Store finance team reads ledger" on public.seller_store_ledger_entries;
create policy "Store finance team reads ledger" on public.seller_store_ledger_entries
for select to authenticated using (
  (select private.is_admin()) or exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = seller_store_ledger_entries.store_id
      and m.user_id = (select auth.uid()) and m.is_active = true
      and m.role in ('owner','manager','analyst')
  )
);
drop policy if exists "Store owners read payout requests" on public.seller_store_payout_requests;
create policy "Store owners read payout requests" on public.seller_store_payout_requests
for select to authenticated using (
  (select private.is_admin()) or exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = seller_store_payout_requests.store_id
      and m.user_id = (select auth.uid()) and m.is_active = true
      and m.role = 'owner'
  )
);

revoke all on function private.prevent_seller_ledger_mutation() from public,anon,authenticated;
grant execute on function private.prevent_seller_ledger_mutation() to service_role;

comment on table public.seller_store_orders is 'Seller marketplace orders; isolated from first-party MÉZORIA customer orders.';
comment on table public.seller_store_order_items is 'Immutable-at-checkout product snapshots for seller marketplace orders.';
comment on table public.seller_store_inventory_reservations is 'Time-bounded seller inventory holds; transactional reservation RPC is a separate release.';
comment on table public.seller_store_commerce_settings is 'Admin-controlled seller platform fee settings; NULL fee blocks checkout until configured.';
comment on table public.seller_store_ledger_entries is 'Append-only seller financial ledger; corrections require compensating entries.';
comment on table public.seller_store_payout_requests is 'Seller withdrawal requests; review and disbursement workflows are not enabled by this schema foundation.';
