-- In-app seller-store order notifications. Email/SMS delivery is intentionally separate.
create table if not exists public.seller_store_notifications (
 id uuid primary key default gen_random_uuid(),
 recipient_user_id uuid not null references auth.users(id) on delete cascade,
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 order_id uuid references public.seller_store_orders(id) on delete cascade,
 event_type text not null check(event_type in(
  'order_placed','order_status_changed','payment_status_changed',
  'return_submitted','return_reviewed','refund_recorded'
 )),
 title text not null check(char_length(title) between 1 and 120),
 body text not null check(char_length(body) between 1 and 280),
 read_at timestamptz,
 created_at timestamptz not null default pg_catalog.now()
);
create index if not exists seller_store_notifications_inbox_idx
 on public.seller_store_notifications(recipient_user_id,created_at desc);
create index if not exists seller_store_notifications_unread_idx
 on public.seller_store_notifications(recipient_user_id,created_at desc) where read_at is null;
alter table public.seller_store_notifications enable row level security;
revoke all on public.seller_store_notifications from public,anon,authenticated;
grant select on public.seller_store_notifications to authenticated;
grant update(read_at) on public.seller_store_notifications to authenticated;
grant all on public.seller_store_notifications to service_role;
create policy "Recipients read their seller notifications"
 on public.seller_store_notifications for select to authenticated
 using(recipient_user_id=auth.uid());
create policy "Recipients mark their seller notifications read"
 on public.seller_store_notifications for update to authenticated
 using(recipient_user_id=auth.uid())
 with check(recipient_user_id=auth.uid());
create or replace function private.enqueue_seller_order_notifications()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_title text;v_body text;v_type text;v_buyer uuid;
begin
 if tg_op='INSERT' then
  v_type:='order_placed';v_title:='New store order';v_body:='Your order has been placed.';
 elsif new.status is distinct from old.status then
  v_type:='order_status_changed';v_title:='Order status updated';v_body:='Your order status is now '||replace(new.status,'_',' ')||'.';
 elsif new.payment_status is distinct from old.payment_status then
  v_type:='payment_status_changed';v_title:='Payment status updated';v_body:='Your payment status is now '||replace(new.payment_status,'_',' ')||'.';
 else return new;
 end if;
 v_buyer:=new.buyer_user_id;
 if v_buyer is not null then
  insert into public.seller_store_notifications(recipient_user_id,store_id,order_id,event_type,title,body)
  values(v_buyer,new.store_id,new.id,v_type,v_title,v_body);
 end if;
 insert into public.seller_store_notifications(recipient_user_id,store_id,order_id,event_type,title,body)
 select m.user_id,new.store_id,new.id,v_type,v_title,
  case when tg_op='INSERT' then 'A new order was placed in your store.' else 'An order has a new status: '||replace(new.status,'_',' ')||'.' end
 from public.seller_store_memberships m
 where m.store_id=new.store_id and m.is_active and m.role in('owner','manager')
 and m.user_id is distinct from v_buyer;
 return new;
end;$$;
drop trigger if exists seller_store_order_notification_trigger on public.seller_store_orders;
create trigger seller_store_order_notification_trigger
 after insert or update of status,payment_status on public.seller_store_orders
 for each row execute function private.enqueue_seller_order_notifications();
create or replace function private.enqueue_seller_return_notifications()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  insert into public.seller_store_notifications(recipient_user_id,store_id,order_id,event_type,title,body)
  select m.user_id,new.store_id,new.order_id,'return_submitted','Return request received','A buyer submitted a return request.'
  from public.seller_store_memberships m
  where m.store_id=new.store_id and m.is_active and m.role in('owner','manager');
 elsif new.status is distinct from old.status then
  insert into public.seller_store_notifications(recipient_user_id,store_id,order_id,event_type,title,body)
  values(new.buyer_user_id,new.store_id,new.order_id,'return_reviewed','Return request updated',
   'Your return request was '||replace(new.status,'_',' ')||'.');
 end if;
 return new;
end;$$;
drop trigger if exists seller_store_return_notification_trigger on public.seller_store_return_requests;
create trigger seller_store_return_notification_trigger
 after insert or update of status on public.seller_store_return_requests
 for each row execute function private.enqueue_seller_return_notifications();
revoke all on function private.enqueue_seller_order_notifications() from public,anon,authenticated;
revoke all on function private.enqueue_seller_return_notifications() from public,anon,authenticated;

create or replace function private.enqueue_seller_refund_notification()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_buyer uuid;
begin
 select o.buyer_user_id into v_buyer from public.seller_store_orders o
 where o.id=new.order_id and o.store_id=new.store_id;
 if v_buyer is not null then
  insert into public.seller_store_notifications(recipient_user_id,store_id,order_id,event_type,title,body)
  values(v_buyer,new.store_id,new.order_id,'refund_recorded','Refund recorded',
   'The seller recorded a refund of '||new.amount::text||' '||new.currency||'.');
 end if;
 return new;
end;$$;
drop trigger if exists seller_store_refund_notification_trigger on public.seller_store_order_refunds;
create trigger seller_store_refund_notification_trigger after insert on public.seller_store_order_refunds
 for each row execute function private.enqueue_seller_refund_notification();
revoke all on function private.enqueue_seller_refund_notification() from public,anon,authenticated;
