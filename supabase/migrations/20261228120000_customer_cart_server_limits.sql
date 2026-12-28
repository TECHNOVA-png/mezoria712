-- Enforce the same cart shape and limits inside Postgres, not only in the browser.
-- Checkout still independently revalidates product, variant, price and stock.
create or replace function public.save_customer_cart(
  p_expected_revision bigint,
  p_items jsonb
)
returns table(saved boolean, revision bigint, items jsonb)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_row public.customer_carts%rowtype;
  v_invalid_count integer;
  v_distinct_lines integer;
  v_over_limit boolean;
begin
  if v_user_id is null then
    raise exception 'Authentication is required to save an account cart';
  end if;
  if p_expected_revision is null or p_expected_revision < 0 then
    raise exception 'Invalid cart revision';
  end if;
  if p_items is null or jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Cart must contain an array of at most 100 items';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'Cart must contain an array of at most 100 items';
  end if;

  select count(*) into v_invalid_count
  from jsonb_array_elements(p_items) as entry(item)
  where jsonb_typeof(entry.item) is distinct from 'object'
     or jsonb_typeof(entry.item->'id') is distinct from 'string'
     or nullif(btrim(entry.item->>'id'),'') is null
     or jsonb_typeof(entry.item->'product_type') is distinct from 'string'
     or nullif(btrim(entry.item->>'product_type'),'') is null
     or jsonb_typeof(entry.item->'title') is distinct from 'string'
     or nullif(btrim(entry.item->>'title'),'') is null
     or (entry.item ? 'selected_variant_id'
         and entry.item->'selected_variant_id' <> 'null'::jsonb
         and jsonb_typeof(entry.item->'selected_variant_id') is distinct from 'string');

  if v_invalid_count > 0 then
    raise exception 'Cart contains an invalid product or variant item';
  end if;

  select count(*) into v_distinct_lines
  from (
    select entry.item->>'id' as product_id,
      coalesce(nullif(entry.item->>'selected_variant_id',''),'base') as variant_id
    from jsonb_array_elements(p_items) as entry(item)
    group by entry.item->>'id',
      coalesce(nullif(entry.item->>'selected_variant_id',''),'base')
  ) as distinct_lines;

  if v_distinct_lines > 30 then
    raise exception 'Cart cannot contain more than 30 product or variant lines';
  end if;

  select exists (
    select 1
    from jsonb_array_elements(p_items) as entry(item)
    group by entry.item->>'id',
      coalesce(nullif(entry.item->>'selected_variant_id',''),'base')
    having count(*) > 20
  ) into v_over_limit;

  if v_over_limit then
    raise exception 'Cart cannot contain more than 20 units of one product variant';
  end if;

  update public.customer_carts
    set items = p_items, revision = customer_carts.revision + 1, updated_at = now()
    where user_id = v_user_id and customer_carts.revision = p_expected_revision
    returning * into v_row;
  if found then
    return query select true, v_row.revision, v_row.items;
    return;
  end if;

  if p_expected_revision = 0 then
    insert into public.customer_carts(user_id, items, revision, updated_at)
    values (v_user_id, p_items, 1, now())
    on conflict (user_id) do nothing
    returning * into v_row;
    if found then
      return query select true, v_row.revision, v_row.items;
      return;
    end if;
  end if;

  select * into v_row
    from public.customer_carts
    where user_id = v_user_id;
  if not found then
    return query select false, 0::bigint, '[]'::jsonb;
  else
    return query select false, v_row.revision, v_row.items;
  end if;
end;
$$;

revoke all on function public.save_customer_cart(bigint, jsonb) from public, anon;
grant execute on function public.save_customer_cart(bigint, jsonb) to authenticated;
