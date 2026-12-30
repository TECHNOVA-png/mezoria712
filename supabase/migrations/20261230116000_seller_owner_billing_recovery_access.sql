-- Keep the store owner able to discover and pay an overdue subscription after operations are paused.
-- This is deliberately read-only access to the owner's own membership and store row.
drop policy if exists "Owners read paused billing memberships" on public.seller_store_memberships;
create policy "Owners read paused billing memberships"
  on public.seller_store_memberships for select to authenticated
  using (
    billing_paused = true
    and user_id = (select auth.uid())
    and exists (
      select 1
      from public.seller_store_subscriptions sub
      where sub.store_id = seller_store_memberships.store_id
        and sub.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Owners read billing-locked stores" on public.seller_stores;
create policy "Owners read billing-locked stores"
  on public.seller_stores for select to authenticated
  using (
    billing_locked = true
    and exists (
      select 1
      from public.seller_store_subscriptions sub
      where sub.store_id = seller_stores.id
        and sub.owner_user_id = (select auth.uid())
    )
  );
