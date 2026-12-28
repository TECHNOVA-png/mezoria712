-- Publish existing first-party physical hoodie listings so the public shop,
-- homepage hanger collection and product detail routes can display them.
-- Seller-owned catalogue rows live in seller_store_products and are untouched.
-- Archived and rejected listings are intentionally not republished.
update public.products
set status = 'published',
    updated_at = now()
where product_type = 'physical'
  and status in ('draft', 'pending');

