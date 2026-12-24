-- Preserve variant identity for every historical order, including completed orders.
-- Once a SKU appears in an order, deactivate it rather than deleting its history.
create or replace function public.prevent_product_variant_delete_with_inventory_history()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.inventory_movements movement
    where movement.variant_id = old.id
  ) or exists (
    select 1
    from public.order_items item
    where item.variant_id = old.id
  ) then
    raise exception 'This hoodie variant has inventory or order history. Deactivate it instead of deleting it.';
  end if;
  return old;
end;
$$;

revoke all on function public.prevent_product_variant_delete_with_inventory_history() from public, anon, authenticated;
