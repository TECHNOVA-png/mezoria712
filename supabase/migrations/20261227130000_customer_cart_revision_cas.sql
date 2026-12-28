-- Prevent stale browser tabs from silently overwriting newer account carts.
alter table public.customer_carts
  add column if not exists revision bigint not null default 0;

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
begin
  if v_user_id is null then
    raise exception 'Authentication is required to save an account cart';
  end if;
  if p_expected_revision is null or p_expected_revision < 0 then
    raise exception 'Invalid cart revision';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' then
    raise exception 'Cart must contain an array of at most 100 items';
  end if;
  if jsonb_array_length(p_items) > 100 then
    raise exception 'Cart must contain an array of at most 100 items';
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
  else
    update public.customer_carts
      set items = p_items, revision = customer_carts.revision + 1, updated_at = now()
      where user_id = v_user_id and customer_carts.revision = p_expected_revision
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
