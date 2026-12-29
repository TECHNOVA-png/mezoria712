-- Trigger-only seller helpers must never be callable through RPC.
-- PostgreSQL checks trigger-function EXECUTE when the trigger is created; revoking
-- direct execution does not disable the existing trigger.
revoke all on function private.apply_seller_inventory_reservation() from public, anon, authenticated;
revoke all on function private.capture_seller_order_item_cost() from public, anon, authenticated;
revoke all on function private.capture_seller_order_status_event() from public, anon, authenticated;
revoke all on function private.capture_seller_storefront_version() from public, anon, authenticated;
revoke all on function private.enforce_seller_store_sku_uniqueness() from public, anon, authenticated;
