-- Keep platform payment destinations private while exposing only non-secret public settings.
-- Edge Functions continue to read payment_settings with the service role; seller owners need it for subscription billing.
drop policy if exists "public read public site settings" on public.site_settings;

create policy "Public read brand and homepage settings"
  on public.site_settings for select to anon,authenticated
  using (
    key = any (array['brand_settings','homepage_settings']::text[])
    or (select private.is_admin())
  );

create policy "Seller owners and admins read platform payment settings"
  on public.site_settings for select to authenticated
  using (
    key = 'payment_settings'
    and (
      (select private.is_admin())
      or exists (
        select 1
        from public.seller_store_subscriptions sub
        where sub.owner_user_id = (select auth.uid())
      )
    )
  );
