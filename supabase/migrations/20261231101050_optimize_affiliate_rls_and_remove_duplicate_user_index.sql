-- Preserve existing access rules while evaluating auth.uid() once per statement.
alter policy "Affiliate admins create campaigns"
  on public.affiliate_campaigns
  with check (
    (select private.is_admin())
    and (created_by is null or created_by = (select auth.uid()))
  );

alter policy "Affiliates read own commission events"
  on public.affiliate_commission_events
  using (
    exists (
      select 1
      from public.affiliates a
      where a.id = affiliate_commission_events.affiliate_id
        and a.user_id = (select auth.uid())
    )
    or (select private.is_admin())
  );

alter policy "Partners read own payout commission reservations"
  on public.affiliate_payout_commissions
  using (
    exists (
      select 1
      from public.affiliates a
      where a.id = affiliate_payout_commissions.affiliate_id
        and a.user_id = (select auth.uid())
    )
    or (select private.is_admin())
  );

-- The constraint-backed affiliates_user_id_key remains the uniqueness guarantee.
-- This second identical unique index has no constraint dependency.
drop index if exists public.affiliates_user_id_unique_idx;
