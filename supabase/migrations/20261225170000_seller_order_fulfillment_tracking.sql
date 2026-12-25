-- Seller fulfillment updates and buyer-visible shipment tracking.
-- STAGED ONLY. Do not apply to production without explicit approval.
alter table public.seller_store_orders
  add column if not exists tracking_reference text
    check (tracking_reference is null or char_length(tracking_reference) <= 120),
  add column if not exists tracking_url text
    check (tracking_url is null or (char_length(tracking_url) <= 500 and tracking_url ~ '^https://')),
  add column if not exists fulfillment_note text
    check (fulfillment_note is null or char_length(fulfillment_note) <= 500);

create or replace function public.seller_update_store_order_fulfillment(
  p_order_id uuid,
  p_status text,
  p_tracking_reference text default null,
  p_tracking_url text default null,
  p_fulfillment_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_order public.seller_store_orders%rowtype;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_order_id is null or p_status is null or p_status not in ('processing','shipped','completed') then
    raise exception 'Choose a valid fulfillment update' using errcode = '22023';
  end if;
  if p_tracking_reference is not null and char_length(btrim(p_tracking_reference)) > 120 then
    raise exception 'Tracking reference is too long' using errcode = '22023';
  end if;
  if p_tracking_url is not null and (
    char_length(p_tracking_url) > 500 or p_tracking_url !~ '^https://'
  ) then raise exception 'Tracking links must use HTTPS' using errcode = '22023'; end if;
  if p_fulfillment_note is not null and char_length(p_fulfillment_note) > 500 then
    raise exception 'Fulfillment note is too long' using errcode = '22023';
  end if;

  select * into v_order from public.seller_store_orders o
  where o.id = p_order_id for update;
  if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
  if not coalesce((select private.is_admin()),false) and not exists (
    select 1 from public.seller_store_memberships m
    where m.store_id = v_order.store_id and m.user_id = v_actor
      and m.is_active = true and m.role in ('owner','manager')
  ) then raise exception 'Active store owner or manager access is required' using errcode = '42501'; end if;
  if v_order.payment_status <> 'verified' then
    raise exception 'Fulfillment can start only after payment is verified' using errcode = '55000';
  end if;
  if (p_status = 'processing' and v_order.status not in ('paid','processing'))
     or (p_status = 'shipped' and v_order.status not in ('processing'))
     or (p_status = 'completed' and v_order.status not in ('shipped')) then
    raise exception 'Order fulfillment must follow paid → processing → shipped → completed' using errcode = '55000';
  end if;

  update public.seller_store_orders set
    status = p_status,
    tracking_reference = coalesce(nullif(btrim(coalesce(p_tracking_reference,'')),''),tracking_reference),
    tracking_url = coalesce(nullif(btrim(coalesce(p_tracking_url,'')),''),tracking_url),
    fulfillment_note = coalesce(nullif(btrim(coalesce(p_fulfillment_note,'')),''),fulfillment_note),
    updated_at = pg_catalog.now()
  where id = p_order_id;
  return pg_catalog.jsonb_build_object('success',true,'order_id',p_order_id,'status',p_status);
end;
$$;

revoke all on function public.seller_update_store_order_fulfillment(uuid,text,text,text,text) from public,anon;
grant execute on function public.seller_update_store_order_fulfillment(uuid,text,text,text,text) to authenticated;
comment on column public.seller_store_orders.tracking_reference is 'Seller-provided shipment or courier reference; visible to the buyer.';
comment on column public.seller_store_orders.tracking_url is 'HTTPS courier tracking URL supplied by the seller; visible to the buyer.';
