-- Active campaign details are public marketing terms; paused, archived and future campaigns remain private.
drop policy if exists "Affiliate partners can view active campaigns" on public.affiliate_campaigns;
create policy "Affiliate partners can view active campaigns"
  on public.affiliate_campaigns for select to anon, authenticated
  using (status = 'active' and starts_at <= now() and (ends_at is null or ends_at > now()));
grant select on public.affiliate_campaigns to anon, authenticated;
