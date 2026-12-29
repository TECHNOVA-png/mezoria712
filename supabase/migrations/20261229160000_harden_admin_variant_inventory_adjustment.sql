-- Atomic, admin-only inventory adjustments for hoodie size/colour variants.
create or replace function public.admin_adjust_product_variant_stock(
  p_variant_id uuid,
  p_quantity_change integer,
  p_reason text default 'restock',
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_variant public.product_variants%rowtype;
  v_previous integer;
  v_next integer;
begin
  if auth.uid() is null or not coalesce(private.is_admin(), false) then
    raise exception using errcode = '42501', message = 'Administrator access required';
  end if;
  if p_variant_id is null
     or p_quantity_change is null
     or p_quantity_change = 0
     or p_quantity_change not between -1000000 and 1000000
     or p_reason is null
     or p_reason not in ('restock','damage','correction')
     or (p_reason = 'restock' and p_quantity_change < 1)
     or (p_reason = 'damage' and p_quantity_change > -1)
     or (p_note is not null and char_length(p_note) > 1000) then
    raise exception using errcode = '22023', message = 'Enter a valid hoodie variant stock adjustment';
  end if;

  select pv.* into v_variant
  from public.product_variants pv
  join public.products p on p.id = pv.product_id
  where pv.id = p_variant_id
    and p.product_type = 'physical'
  for update of pv;
  if not found then
    raise exception using errcode = 'P0002', message = 'Hoodie variant not found';
  end if;

  v_previous := v_variant.stock_quantity;
  v_next := v_previous + p_quantity_change;
  if v_next < 0 then
    raise exception using errcode = '22023', message = 'Stock cannot become negative';
  end if;

  update public.product_variants
    set stock_quantity = v_next, updated_at = now()
    where id = p_variant_id;

  insert into public.inventory_movements (
    product_id, variant_id, quantity_change, previous_quantity, new_quantity,
    reason, note
  ) values (
    v_variant.product_id, v_variant.id, p_quantity_change, v_previous, v_next,
    p_reason, nullif(btrim(p_note), '')
  );

  return jsonb_build_object(
    'success', true,
    'variant_id', v_variant.id,
    'previous_quantity', v_previous,
    'new_quantity', v_next,
    'quantity_change', p_quantity_change,
    'reason', p_reason
  );
end;
$$;

revoke all on function public.admin_adjust_product_variant_stock(uuid, integer, text, text) from public, anon;
grant execute on function public.admin_adjust_product_variant_stock(uuid, integer, text, text) to authenticated;
