-- Merge the two public site-settings SELECT policies without changing their
-- effective allowlist: public brand, homepage and currency settings; admins
-- retain access to all settings. This avoids redundant permissive-policy ORs.

drop policy if exists "Public read brand and homepage settings" on public.site_settings;
drop policy if exists "Public read currency settings" on public.site_settings;

create policy "Public read approved site settings"
on public.site_settings
for select
to anon, authenticated
using (
  key = any (array['brand_settings','homepage_settings','currency_settings']::text[])
  or (select private.is_admin())
);
