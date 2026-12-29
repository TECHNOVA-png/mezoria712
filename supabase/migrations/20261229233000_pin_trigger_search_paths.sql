-- Pin SECURITY DEFINER trigger and scheduler functions to an empty search_path.
-- All application relations and auth helpers in these functions are schema-qualified;
-- PostgreSQL built-ins remain available through implicit pg_catalog lookup.
alter function public.deduct_inventory_on_paid_order() set search_path = '';
alter function public.expire_memberships(timestamptz) set search_path = '';
alter function public.guard_order_fulfilment_transition() set search_path = '';
alter function public.log_product_stock_change() set search_path = '';
alter function public.notify_affiliate_payout_status_change() set search_path = '';
alter function public.notify_membership_status_change() set search_path = '';
alter function public.notify_order_status_change() set search_path = '';
alter function public.record_mezoria_affiliate_commission() set search_path = '';
alter function public.support_touch_ticket() set search_path = '';
