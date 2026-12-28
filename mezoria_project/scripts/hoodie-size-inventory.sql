-- MÉZORIA hoodie starter inventory
-- Run once in the Supabase SQL Editor after reviewing the product colour variants.
-- Colour names are copied ONLY from existing product_variants rows; this script
-- does not invent or add colours. It creates the standard S / M / L sizes for
-- every existing hoodie colour, then sets each size/colour SKU to 30 units.

begin;

with hoodie_colours as (
  select
    pv.product_id,
    pv.color,
    max(pv.price) as price,
    max(coalesce(pv.low_stock_threshold, 5)) as low_stock_threshold
  from public.product_variants pv
  join public.products p on p.id = pv.product_id
  where p.product_type = 'physical'
    and p.title ilike '%hoodie%'
    and nullif(trim(pv.color), '') is not null
  group by pv.product_id, pv.color
),
sizes as (
  select * from (values
    ('S'::text, 1),
    ('M'::text, 2),
    ('L'::text, 3)
  ) as v(size, sort_order)
)
insert into public.product_variants
  (product_id, size, color, sku, price, stock_quantity, low_stock_threshold, is_active, sort_order)
select
  hc.product_id,
  s.size,
  hc.color,
  'MZ-' || upper(substr(md5(hc.product_id::text || '|' || s.size || '|' || hc.color), 1, 12)),
  hc.price,
  30,
  hc.low_stock_threshold,
  true,
  s.sort_order
from hoodie_colours hc
cross join sizes s
where not exists (
  select 1
  from public.product_variants existing
  where existing.product_id = hc.product_id
    and upper(existing.size) = s.size
    and lower(existing.color) = lower(hc.color)
);

update public.product_variants pv
set stock_quantity = case when upper(pv.size) in ('S', 'M', 'L') then 30 else pv.stock_quantity end,
    is_active = upper(pv.size) in ('S', 'M', 'L')
from public.products p
where p.id = pv.product_id
  and p.product_type = 'physical'
  and p.title ilike '%hoodie%';

commit;

-- Verify: every existing hoodie colour should now have S, M and L at 30.
select p.title, pv.color, pv.size, pv.stock_quantity, pv.is_active, pv.sku
from public.product_variants pv
join public.products p on p.id = pv.product_id
where p.product_type = 'physical'
  and p.title ilike '%hoodie%'
order by p.title, pv.color, pv.sort_order, pv.size;
