-- Private account-level cart snapshot. The checkout Edge Function remains authoritative
-- for product status, variant availability, prices, country eligibility and stock.
create table if not exists public.customer_carts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  items jsonb not null default '[]'::jsonb
    check (case when jsonb_typeof(items) = 'array' then jsonb_array_length(items) <= 100 else false end),
  updated_at timestamptz not null default now()
);

alter table public.customer_carts enable row level security;

drop policy if exists customer_carts_owner_select on public.customer_carts;
create policy customer_carts_owner_select
  on public.customer_carts for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists customer_carts_owner_insert on public.customer_carts;
create policy customer_carts_owner_insert
  on public.customer_carts for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists customer_carts_owner_update on public.customer_carts;
create policy customer_carts_owner_update
  on public.customer_carts for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

revoke all on table public.customer_carts from anon;
grant select, insert, update on table public.customer_carts to authenticated;

-- Enable account-cart change events when the standard Supabase Realtime publication exists.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'customer_carts'
     ) then
    alter publication supabase_realtime add table public.customer_carts;
  end if;
end
$$;
