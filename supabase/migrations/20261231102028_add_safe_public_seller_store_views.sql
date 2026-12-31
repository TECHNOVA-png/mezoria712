-- Public seller storefront and checkout projections. These views expose only
-- published data, omit draft/admin metadata, and mask disabled payment methods.
create or replace view public.public_seller_stores
with (security_barrier = true)
as
select s.id, s.name, s.slug, s.business_type, s.status
from public.seller_stores s
where s.status = 'published' and s.billing_locked = false;

create or replace view public.public_seller_storefront_configs
with (security_barrier = true)
as
select c.store_id, c.published_config, c.published_at
from public.seller_storefront_configs c
join public.seller_stores s on s.id = c.store_id
where c.published_config is not null and s.status = 'published' and s.billing_locked = false;

create or replace view public.public_seller_store_products
with (security_barrier = true)
as
select p.id, p.store_id,
  jsonb_build_object(
    'title', p.published_data -> 'title',
    'slug', p.published_data -> 'slug',
    'description', p.published_data -> 'description',
    'price', p.published_data -> 'price',
    'currency', p.published_data -> 'currency',
    'product_type', p.published_data -> 'product_type',
    'inventory', p.published_data -> 'inventory',
    'image_paths', p.published_data -> 'image_paths'
  ) as published_data,
  p.published_at
from public.seller_store_products p
join public.seller_stores s on s.id = p.store_id
where p.status = 'published' and p.published_data is not null
  and s.status = 'published' and s.billing_locked = false;

create or replace view public.public_seller_store_product_variants
with (security_barrier = true)
as
select v.id, v.store_id, v.product_id, v.sku, v.option_values,
  v.price_override, v.inventory, v.status, v.published_at
from public.seller_store_product_variants v
join public.seller_store_products p on p.id = v.product_id and p.store_id = v.store_id
join public.seller_stores s on s.id = v.store_id
where v.status = 'published' and p.status = 'published' and p.published_data is not null
  and s.status = 'published' and s.billing_locked = false;

create or replace view public.public_seller_store_collections
with (security_barrier = true)
as
select c.id, c.store_id, c.published_title, c.published_slug,
  c.published_description, c.published_product_ids, c.status, c.published_at
from public.seller_store_collections c
join public.seller_stores s on s.id = c.store_id
where c.status = 'published' and s.status = 'published' and s.billing_locked = false;

create or replace view public.public_seller_storefront_pages
with (security_barrier = true)
as
select p.id, p.store_id, p.slug, p.title, p.meta_description, p.content,
  p.status, p.sort_order, p.published_at
from public.seller_storefront_pages p
join public.seller_stores s on s.id = p.store_id
where p.status = 'published' and s.status = 'published' and s.billing_locked = false;

create or replace view public.public_seller_store_payment_settings
with (security_barrier = true)
as
select p.store_id, p.wallet_enabled,
  case when p.wallet_enabled then p.wallet_provider else null end as wallet_provider,
  case when p.wallet_enabled then p.wallet_account_title else null end as wallet_account_title,
  case when p.wallet_enabled then p.wallet_account_reference else null end as wallet_account_reference,
  p.bank_enabled,
  case when p.bank_enabled then p.bank_name else null end as bank_name,
  case when p.bank_enabled then p.bank_account_title else null end as bank_account_title,
  case when p.bank_enabled then p.bank_account_reference else null end as bank_account_reference,
  case when p.wallet_enabled or p.bank_enabled then p.payment_note else null end as payment_note
from public.seller_store_payment_settings p
join public.seller_stores s on s.id = p.store_id
where s.status = 'published' and s.billing_locked = false;

create or replace view public.public_seller_store_shipping_settings
with (security_barrier = true)
as
select p.store_id, p.enabled,
  case when p.enabled then p.fee_currency else null end as fee_currency,
  case when p.enabled then p.flat_fee else null end as flat_fee,
  case when p.enabled then p.free_shipping_threshold else null end as free_shipping_threshold,
  case when p.enabled then p.allowed_countries else array[]::text[] end as allowed_countries
from public.seller_store_shipping_settings p
join public.seller_stores s on s.id = p.store_id
where s.status = 'published' and s.billing_locked = false;

revoke all on public.public_seller_stores from public, anon, authenticated;
revoke all on public.public_seller_storefront_configs from public, anon, authenticated;
revoke all on public.public_seller_store_products from public, anon, authenticated;
revoke all on public.public_seller_store_product_variants from public, anon, authenticated;
revoke all on public.public_seller_store_collections from public, anon, authenticated;
revoke all on public.public_seller_storefront_pages from public, anon, authenticated;
revoke all on public.public_seller_store_payment_settings from public, anon, authenticated;
revoke all on public.public_seller_store_shipping_settings from public, anon, authenticated;

grant select on public.public_seller_stores to anon, authenticated;
grant select on public.public_seller_storefront_configs to anon, authenticated;
grant select on public.public_seller_store_products to anon, authenticated;
grant select on public.public_seller_store_product_variants to anon, authenticated;
grant select on public.public_seller_store_collections to anon, authenticated;
grant select on public.public_seller_storefront_pages to anon, authenticated;
grant select on public.public_seller_store_payment_settings to anon, authenticated;
grant select on public.public_seller_store_shipping_settings to anon, authenticated;
