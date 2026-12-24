-- Preserve SKU identity for stock reservations and historical inventory movements.
-- Variants should be deactivated, not deleted, once stock/order history references them.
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
    join public.orders ord on ord.id = item.order_id
    where item.variant_id = old.id
      and ord.status in ('pending', 'awaiting_payment')
  ) then
    raise exception 'This hoodie variant has inventory or pending order history. Deactivate it instead of deleting it.';
  end if;
  return old;
end;
$$;

revoke all on function public.prevent_product_variant_delete_with_inventory_history() from public, anon, authenticated;

drop trigger if exists prevent_product_variant_delete_with_history on public.product_variants;
create trigger prevent_product_variant_delete_with_history
before delete on public.product_variants
for each row execute function public.prevent_product_variant_delete_with_inventory_history();
