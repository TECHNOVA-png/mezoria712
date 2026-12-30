-- Keep authenticated identity checks init-plan friendly and align the product image bucket with the admin upload limit.
alter policy "admin_activity_log_admin_insert"
  on public.admin_activity_log
  with check (private.is_admin() and actor_user_id = (select auth.uid()));

alter policy "customer_carts_owner_insert"
  on public.customer_carts
  with check ((select auth.uid()) = user_id);

alter policy "customer_carts_owner_select"
  on public.customer_carts
  using ((select auth.uid()) = user_id);

alter policy "customer_carts_owner_update"
  on public.customer_carts
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter policy "Creators and admins read theme licence records"
  on public.marketplace_theme_licence_records
  using ((creator_user_id = (select auth.uid())) or (select private.is_admin() as is_admin));

alter policy "Reviewers read their own reviews"
  on public.marketplace_theme_reviews
  using (reviewer_user_id = (select auth.uid()));

alter policy "Creators and admins read theme submissions"
  on public.marketplace_theme_submissions
  using ((creator_user_id = (select auth.uid())) or (select private.is_admin() as is_admin));

alter policy "Creators read their own theme versions"
  on public.marketplace_theme_versions
  using (exists (
    select 1 from public.marketplace_themes t
    where t.id = marketplace_theme_versions.theme_id
      and t.publisher_user_id = (select auth.uid())
  ));

alter policy "Creators read their own draft themes"
  on public.marketplace_themes
  using (publisher_user_id = (select auth.uid()));

alter policy "Recipients mark their seller notifications read"
  on public.seller_store_notifications
  using (recipient_user_id = (select auth.uid()))
  with check (recipient_user_id = (select auth.uid()));

alter policy "Recipients read their seller notifications"
  on public.seller_store_notifications
  using (recipient_user_id = (select auth.uid()));

alter policy "Buyers and store members read order status timeline"
  on public.seller_store_order_status_events
  using (
    exists (
      select 1 from public.seller_store_orders o
      where o.id = seller_store_order_status_events.order_id
        and o.buyer_user_id = (select auth.uid())
    )
    or private.is_active_seller_store_member(store_id)
  );

alter policy "Buyer store members and admins read dispute activity"
  on public.seller_store_return_dispute_events
  using (
    exists (
      select 1 from public.seller_store_return_disputes d
      where d.id = seller_store_return_dispute_events.dispute_id
        and (
          d.buyer_user_id = (select auth.uid())
          or private.is_active_seller_store_member(d.store_id)
          or coalesce((select private.is_admin() as is_admin), false)
        )
    )
  );

alter policy "Buyer store members and admins read return disputes"
  on public.seller_store_return_disputes
  using (
    buyer_user_id = (select auth.uid())
    or private.is_active_seller_store_member(store_id)
    or coalesce((select private.is_admin() as is_admin), false)
  );

alter policy "Buyer and active store members read return activity"
  on public.seller_store_return_events
  using (
    exists (
      select 1 from public.seller_store_return_requests r
      where r.id = seller_store_return_events.return_request_id
        and (
          r.buyer_user_id = (select auth.uid())
          or private.is_active_seller_store_member(r.store_id)
        )
    )
  );

alter policy "Buyer and active store staff read return requests"
  on public.seller_store_return_requests
  using (
    buyer_user_id = (select auth.uid())
    or private.is_active_seller_store_member(store_id)
  );

alter policy "user_product_favorites_owner_delete"
  on public.user_product_favorites
  using ((select auth.uid()) = user_id);

alter policy "user_product_favorites_owner_insert"
  on public.user_product_favorites
  with check ((select auth.uid()) = user_id);

alter policy "user_product_favorites_owner_select"
  on public.user_product_favorites
  using ((select auth.uid()) = user_id);

update storage.buckets
set file_size_limit = 8388608
where id = 'product-images';
