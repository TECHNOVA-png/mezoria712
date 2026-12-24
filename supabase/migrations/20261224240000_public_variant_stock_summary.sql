-- Public-safe inventory summary: reveals only whether a published physical product
-- has variant definitions and the sum of active variant stock, never inactive SKU data.
create or replace function public.get_public_product_variant_stock(p_product_ids uuid[])
returns table (
  product_id uuid,
  has_variants boolean,
  available_stock bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    p.id as product_id,
    exists (
      select 1
      from public.product_variants pv_any
      where pv_any.product_id = p.id
    ) as has_variants,
    coalesce(sum(pv.stock_quantity) filter (where pv.is_active), 0)::bigint as available_stock
  from public.products p
  left join public.product_variants pv on pv.product_id = p.id
  where p.id = any(coalesce(p_product_ids, array[]::uuid[]))
    and coalesce(cardinality(p_product_ids), 0) between 1 and 100
    and p.status = 'published'
    and p.product_type = 'physical'
  group by p.id;
$$;

revoke all on function public.get_public_product_variant_stock(uuid[]) from public;
grant execute on function public.get_public_product_variant_stock(uuid[]) to anon, authenticated;
