-- Exchange-rate metadata is non-secret and required by public checkout and seller billing.
-- Keep all other private site settings protected by the existing key-scoped RLS policy.
drop policy if exists "Public read currency settings" on public.site_settings;
create policy "Public read currency settings"
  on public.site_settings for select to anon,authenticated
  using (key = 'currency_settings');
