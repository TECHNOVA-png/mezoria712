-- Keep subscription billing accessible to the store owner while storefront operations are locked.
-- The subscription row is the ownership anchor; ordinary seller_stores reads are intentionally hidden when billing_locked.

drop policy if exists "Store owners and admins read seller subscription invoices" on public.seller_store_subscription_invoices;
create policy "Store owners and admins read seller subscription invoices"
  on public.seller_store_subscription_invoices for select to authenticated
  using (
    exists (
      select 1 from public.seller_store_subscriptions sub
      where sub.id = seller_store_subscription_invoices.subscription_id
        and (sub.owner_user_id = (select auth.uid()) or (select private.is_admin()))
    )
  );

drop policy if exists "Store owners and admins read seller subscription proofs" on public.seller_store_subscription_payment_proofs;
create policy "Store owners and admins read seller subscription proofs"
  on public.seller_store_subscription_payment_proofs for select to authenticated
  using (
    exists (
      select 1
      from public.seller_store_subscriptions sub
      where sub.store_id = seller_store_subscription_payment_proofs.store_id
        and (sub.owner_user_id = (select auth.uid()) or (select private.is_admin()))
    )
  );

drop policy if exists "Store owners and admins read seller subscription events" on public.seller_store_subscription_events;
create policy "Store owners and admins read seller subscription events"
  on public.seller_store_subscription_events for select to authenticated
  using (
    exists (
      select 1 from public.seller_store_subscriptions sub
      where sub.id = seller_store_subscription_events.subscription_id
        and (sub.owner_user_id = (select auth.uid()) or (select private.is_admin()))
    )
  );

drop policy if exists "Seller subscription owners upload invoice proofs" on storage.objects;
create policy "Seller subscription owners upload invoice proofs"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'seller-subscription-proofs'
    and name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]{1,180}$'
    and exists (
      select 1
      from public.seller_store_subscription_invoices i
      join public.seller_store_subscriptions sub on sub.id = i.subscription_id
      where i.id::text = split_part(name,'/',2)
        and i.store_id::text = split_part(name,'/',1)
        and sub.owner_user_id = (select auth.uid())
        and i.status in ('open','rejected')
    )
  );

drop policy if exists "Seller subscription owners read their invoice proofs" on storage.objects;
create policy "Seller subscription owners read their invoice proofs"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'seller-subscription-proofs'
    and exists (
      select 1
      from public.seller_store_subscription_invoices i
      join public.seller_store_subscriptions sub on sub.id = i.subscription_id
      where i.id::text = split_part(objects.name,'/',2)
        and i.store_id::text = split_part(objects.name,'/',1)
        and sub.owner_user_id = (select auth.uid())
    )
  );
