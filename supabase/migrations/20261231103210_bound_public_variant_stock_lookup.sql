create or replace function public.get_public_product_variant_stock(p_product_ids uuid[])
returns table(product_id uuid, has_variants boolean)
language sql
stable
security definer
set search_path to ''
as $function$
  select p.id,
         exists (
           select 1
           from public.product_variants pv
           where pv.product_id = p.id
         )
  from public.products p
  where p_product_ids is not null
    and pg_catalog.cardinality(p_product_ids) between 1 and 100
    and p.id = any(p_product_ids)
    and (p.status = 'published' or private.is_admin());
$function$;
