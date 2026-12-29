-- Public, non-sensitive summary used to detect configured variant sets even when every SKU is inactive.
create or replace function public.get_public_product_variant_stock(p_product_ids uuid[])
returns table(product_id uuid, has_variants boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id,
         exists(select 1 from public.product_variants pv where pv.product_id = p.id)
  from public.products p
  where p.id = any(coalesce(p_product_ids, array[]::uuid[]))
    and (p.status = 'published' or private.is_admin());
$$;
revoke all on function public.get_public_product_variant_stock(uuid[]) from public;
grant execute on function public.get_public_product_variant_stock(uuid[]) to anon, authenticated;
