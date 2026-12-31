-- Keep the single admin ALL policy for both public media buckets.
-- The four policies below duplicate the same private.is_admin() condition and
-- only add redundant permissive paths for the same admin operations.
drop policy if exists "admins manage site media" on storage.objects;
drop policy if exists "admins delete public media" on storage.objects;
drop policy if exists "admins update public media" on storage.objects;
drop policy if exists "admins upload public media" on storage.objects;
