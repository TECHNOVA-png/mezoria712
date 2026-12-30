-- Permit a store owner to be paused only by the subscription lifecycle while preserving the normal active-owner invariant.
alter table public.seller_store_memberships
  drop constraint if exists seller_store_memberships_check;

alter table public.seller_store_memberships
  add constraint seller_store_memberships_check
  check ((role <> 'owner'::text) or (is_active = true) or (billing_paused = true));
