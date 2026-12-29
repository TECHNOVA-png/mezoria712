-- Buyer-initiated seller-store returns. Approval is not a money transfer;
-- actual refunds continue through the existing seller refund ledger RPC.
alter table public.seller_store_orders
 add column if not exists completed_at timestamptz,
 add column if not exists cancellation_reason text check(cancellation_reason is null or char_length(cancellation_reason)<=500);
update public.seller_store_orders set completed_at=updated_at
 where status='completed' and completed_at is null;
create or replace function private.set_seller_store_order_completed_at()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.status='completed' and old.status is distinct from new.status then
  new.completed_at:=coalesce(new.completed_at,pg_catalog.now());
 end if;
 return new;
end;$$;
drop trigger if exists seller_store_order_completed_at on public.seller_store_orders;
create trigger seller_store_order_completed_at before update of status on public.seller_store_orders
 for each row execute function private.set_seller_store_order_completed_at();
revoke all on function private.set_seller_store_order_completed_at() from public,anon,authenticated;
create table if not exists public.seller_store_return_requests (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 order_id uuid not null references public.seller_store_orders(id) on delete restrict,
 buyer_user_id uuid not null references auth.users(id) on delete restrict,
 reason text not null check(reason in('damaged','wrong_item','missing_item','not_as_described','other')),
 details text not null check(char_length(btrim(details)) between 10 and 2000),
 status text not null default 'submitted' check(status in('submitted','approved','rejected','closed')),
 seller_response text check(seller_response is null or char_length(seller_response)<=1000),
 reviewed_by uuid references auth.users(id) on delete set null,
 reviewed_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(order_id),
 check((status='submitted' and reviewed_at is null and reviewed_by is null)
  or (status<>'submitted' and reviewed_at is not null and reviewed_by is not null))
);
create index if not exists seller_store_return_requests_store_status_idx
 on public.seller_store_return_requests(store_id,status,created_at desc);
create index if not exists seller_store_return_requests_buyer_idx
 on public.seller_store_return_requests(buyer_user_id,created_at desc);
alter table public.seller_store_return_requests enable row level security;
revoke all on public.seller_store_return_requests from public,anon,authenticated;
grant select on public.seller_store_return_requests to authenticated;
grant all on public.seller_store_return_requests to service_role;
create policy "Buyer and active store staff read return requests"
 on public.seller_store_return_requests for select to authenticated
 using(buyer_user_id=auth.uid() or private.is_active_seller_store_member(store_id));

create or replace function public.submit_seller_store_return_request(
 p_order_id uuid,p_reason text,p_details text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_order public.seller_store_orders%rowtype;v_id uuid;
begin
 if v_actor is null then raise exception 'Sign in is required' using errcode='28000';end if;
 if coalesce(p_reason,'') not in('damaged','wrong_item','missing_item','not_as_described','other')
  or char_length(btrim(coalesce(p_details,''))) not between 10 and 2000 then
  raise exception 'Choose a return reason and provide 10–2000 characters of detail' using errcode='22023';end if;
 select * into v_order from public.seller_store_orders o
  where o.id=p_order_id and o.buyer_user_id=v_actor for update;
 if not found then raise exception 'Order not found' using errcode='P0002';end if;
 if v_order.payment_status<>'verified' or v_order.status<>'completed' then
  raise exception 'Returns are available after a paid order is marked completed' using errcode='55000';end if;
 if v_order.completed_at is null or v_order.completed_at<pg_catalog.now()-interval '30 days' then
  raise exception 'The 30-day return request window has ended' using errcode='55000';end if;
 if exists(select 1 from public.seller_store_order_refunds r where r.order_id=v_order.id and r.store_id=v_order.store_id) then
  raise exception 'A refunded order cannot open a new return request' using errcode='55000';end if;
 insert into public.seller_store_return_requests(store_id,order_id,buyer_user_id,reason,details)
 values(v_order.store_id,v_order.id,v_actor,p_reason,btrim(p_details)) returning id into v_id;
 return pg_catalog.jsonb_build_object('success',true,'request_id',v_id,'status','submitted');
end;$$;

create or replace function public.review_seller_store_return_request(
 p_request_id uuid,p_decision text,p_response text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_request public.seller_store_return_requests%rowtype;v_role text;
begin
 if v_actor is null then raise exception 'Sign in is required' using errcode='28000';end if;
 if coalesce(p_decision,'') not in('approved','rejected','closed') or char_length(coalesce(p_response,''))>1000 then
  raise exception 'Invalid return decision or response' using errcode='22023';end if;
 select * into v_request from public.seller_store_return_requests r where r.id=p_request_id for update;
 if not found then raise exception 'Return request not found' using errcode='P0002';end if;
 select m.role into v_role from public.seller_store_memberships m
  where m.store_id=v_request.store_id and m.user_id=v_actor and m.is_active for update;
 if coalesce(v_role,'') not in('owner','manager') then
  raise exception 'Only active store owners or managers can review returns' using errcode='42501';end if;
 if v_request.status<>'submitted' then raise exception 'This return request has already been reviewed' using errcode='55000';end if;
 update public.seller_store_return_requests set status=p_decision,
  seller_response=nullif(btrim(coalesce(p_response,'')),''),
  reviewed_by=v_actor,reviewed_at=pg_catalog.now(),updated_at=pg_catalog.now()
 where id=v_request.id;
 return pg_catalog.jsonb_build_object('success',true,'request_id',v_request.id,'status',p_decision);
end;$$;

revoke all on function public.submit_seller_store_return_request(uuid,text,text) from public,anon;
grant execute on function public.submit_seller_store_return_request(uuid,text,text) to authenticated;
revoke all on function public.review_seller_store_return_request(uuid,text,text) from public,anon;
grant execute on function public.review_seller_store_return_request(uuid,text,text) to authenticated;

-- Buyers may cancel only unpaid awaiting-payment orders. A submitted proof or
-- verified payment requires support; committed inventory is never released here.
create or replace function public.cancel_unpaid_seller_store_order(
 p_order_id uuid,p_reason text default 'Buyer requested cancellation'
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_order public.seller_store_orders%rowtype;v_released integer:=0;v_reason text;
begin
 if v_actor is null then raise exception 'Sign in is required' using errcode='28000';end if;
 v_reason:=left(btrim(coalesce(p_reason,'Buyer requested cancellation')),500);
 select * into v_order from public.seller_store_orders o
  where o.id=p_order_id and o.buyer_user_id=v_actor for update;
 if not found then raise exception 'Order not found' using errcode='P0002';end if;
 if v_order.status='cancelled' then
  return pg_catalog.jsonb_build_object('success',true,'order_id',v_order.id,'status','cancelled','already_cancelled',true);
 end if;
 if v_order.status<>'awaiting_payment' or v_order.payment_status not in('unpaid','rejected') then
  raise exception 'Only unpaid orders awaiting payment can be cancelled. Contact the seller for help with submitted or verified payments' using errcode='55000';
 end if;
 update public.seller_store_inventory_reservations set status='released',resolved_at=pg_catalog.now()
  where order_id=v_order.id and status='reserved';
 get diagnostics v_released=row_count;
 update public.seller_store_orders set status='cancelled',cancellation_reason=v_reason,updated_at=pg_catalog.now()
  where id=v_order.id;
 return pg_catalog.jsonb_build_object('success',true,'order_id',v_order.id,'status','cancelled','released_reservations',v_released);
end;$$;
revoke all on function public.cancel_unpaid_seller_store_order(uuid,text) from public,anon;
grant execute on function public.cancel_unpaid_seller_store_order(uuid,text) to authenticated;
