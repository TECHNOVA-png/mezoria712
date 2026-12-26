alter table public.affiliates
  add column if not exists primary_platform text;

alter table public.affiliates
  drop constraint if exists affiliates_primary_platform_check;

alter table public.affiliates
  add constraint affiliates_primary_platform_check
  check (primary_platform is null or primary_platform in ('Instagram','TikTok','YouTube','Pinterest','Facebook'));
