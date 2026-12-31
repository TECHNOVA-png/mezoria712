-- Public storefront projections omit private delivery and internal fulfilment data.
create or replace view public.public_products
with (security_barrier = true)
as
select
  p.id,
  p.title,
  p.slug,
  p.short_description,
  p.description,
  p.category_id,
  p.price,
  p.sale_price,
  p.currency,
  p.tags,
  p.label,
  p.is_featured,
  p.is_bestseller,
  p.is_new,
  p.status,
  p.image_url,
  null::text as download_object_path,
  p.created_at,
  p.updated_at,
  p.product_type,
  p.track_inventory,
  p.stock_quantity,
  p.low_stock_threshold,
  p.video_object_path
from public.products p
where p.status = 'published';

create or replace view public.public_product_variants
with (security_barrier = true)
as
select
  v.id,
  v.product_id,
  v.size,
  v.color,
  v.sku,
  v.price,
  v.stock_quantity,
  v.low_stock_threshold,
  v.is_active,
  v.sort_order
from public.product_variants v
join public.products p on p.id = v.product_id
where v.is_active = true
  and p.status = 'published';

revoke all on public.public_products from public, anon, authenticated;
revoke all on public.public_product_variants from public, anon, authenticated;
grant select on public.public_products to anon, authenticated;
grant select on public.public_product_variants to anon, authenticated;

comment on view public.public_products is
  'Public storefront-safe product projection; private delivery URLs and internal fulfillment metadata are excluded.';
comment on view public.public_product_variants is
  'Public storefront-safe active variants for published products.';
