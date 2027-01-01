-- Restrict direct invocation of trigger-only SECURITY DEFINER functions.
-- PostgreSQL trigger execution does not require client roles to retain EXECUTE.
revoke execute on function public.support_touch_ticket() from public, anon, authenticated;
revoke execute on function public.touch_support_ticket_on_message() from public, anon, authenticated;
revoke execute on function private.guard_billing_paused_seller_membership() from public, anon, authenticated;
revoke execute on function private.initialize_seller_store_subscription() from public, anon, authenticated;
revoke execute on function private.start_seller_store_trial_after_approval() from public, anon, authenticated;

-- Keep the three intentionally public, read-only storefront RPCs callable only
-- by the two client roles that need them, rather than inheriting PUBLIC access.
revoke execute on function public.get_public_checkout_payment_methods() from public;
grant execute on function public.get_public_checkout_payment_methods() to anon, authenticated;
revoke execute on function public.get_public_product_variant_stock(uuid[]) from public;
grant execute on function public.get_public_product_variant_stock(uuid[]) to anon, authenticated;
revoke execute on function public.get_seller_store_variant_stock(uuid, uuid[]) from public;
grant execute on function public.get_seller_store_variant_stock(uuid, uuid[]) to anon, authenticated;
