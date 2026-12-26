-- Private per-customer product favourites for MÉZORIA.
create table if not exists public.user_product_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);

alter table public.user_product_favorites enable row level security;

drop policy if exists user_product_favorites_owner_select on public.user_product_favorites;
create policy user_product_favorites_owner_select
  on public.user_product_favorites for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists user_product_favorites_owner_insert on public.user_product_favorites;
create policy user_product_favorites_owner_insert
  on public.user_product_favorites for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists user_product_favorites_owner_delete on public.user_product_favorites;
create policy user_product_favorites_owner_delete
  on public.user_product_favorites for delete
  to authenticated
  using (auth.uid() = user_id);

revoke all on table public.user_product_favorites from anon;
grant select, insert, delete on table public.user_product_favorites to authenticated;
