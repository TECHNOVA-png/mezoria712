-- Retire unused Whop and Printify schema after confirming no linked records, no code references and no recent function invocations.
-- Historical business data is preserved; only empty integration-only columns and the empty webhook inbox are removed.

alter table public.affiliate_conversions drop column if exists whop_payment_id;
alter table public.affiliates drop column if exists whop_affiliate_id;
alter table public.community_channels drop column if exists linked_whop_product_id;
alter table public.courses drop column if exists whop_plan_id;
alter table public.courses drop column if exists whop_product_id;
alter table public.enrollments drop column if exists whop_membership_id;
alter table public.membership_plans drop column if exists whop_plan_id;
alter table public.membership_plans drop column if exists whop_product_id;
alter table public.memberships drop column if exists whop_membership_id;
alter table public.order_items drop column if exists whop_product_id;

alter table public.products drop constraint if exists products_fulfillment_provider_check;
alter table public.products
  add constraint products_fulfillment_provider_check
  check (fulfillment_provider = 'manual');

alter table public.products drop column if exists printify_product_id;
alter table public.products drop column if exists printify_shop_id;
alter table public.products drop column if exists printify_variants;
alter table public.products drop column if exists whop_plan_id;
alter table public.products drop column if exists whop_product_id;
alter table public.products drop column if exists whop_purchase_url;

alter table public.service_packages drop column if exists whop_plan_id;
alter table public.service_packages drop column if exists whop_product_id;

alter table public.orders alter column payment_provider set default 'manual';
alter table public.payments alter column provider set default 'manual';

drop table if exists public.whop_webhook_events;

comment on column public.products.fulfillment_provider is 'MÉZORIA-managed manual fulfilment. External Printify and Whop fulfilment integrations are retired.';
