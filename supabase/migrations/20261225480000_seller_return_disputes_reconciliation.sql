-- Seller return activity timeline and structured buyer/seller dispute workflow.
-- Disputes are records for resolution; they do not authorize or transfer refunds.
create table if not exists public.seller_store_return_events (
 id uuid primary key default gen_random_uuid(),
 return_request_id uuid not null references public.seller_store_return_requests(id) on delete cascade,
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 order_id uuid not null references public.seller_store_orders(id) on delete cascade,
 actor_user_id uuid references auth.users(id) on delete set null,
 event_type text not null check(event_type in('submitted','approved','rejected','closed','dispute_opened','dispute_response','dispute_resolved','dispute_closed')),
 from_status text,
 to_status text,
 note text check(note is null or char_length(note)<=1000),
 created_at timestamptz not null default pg_catalog.now()
);
create index if not exists seller_store_return_events_timeline_idx
 on public.seller_store_return_events(return_request_id,created_at asc);
alter table public.seller_store_return_events enable row level security;
revoke all on public.seller_store_return_events from public,anon,authenticated;
grant select on public.seller_store_return_events to authenticated;
grant all on public.seller_store_return_events to service_role;
create policy "Buyer and active store members read return activity"
 on public.seller_store_return_events for select to authenticated
 using(
  exists(select 1 from public.seller_store_return_requests r
   where r.id=return_request_id and
    (r.buyer_user_id=auth.uid() or private.is_active_seller_store_member(r.store_id)))
 );

create or replace function private.capture_seller_return_event()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  insert into public.seller_store_return_events(return_request_id,store_id,order_id,actor_user_id,event_type,to_status,note)
  values(new.id,new.store_id,new.order_id,new.buyer_user_id,'submitted',new.status,left(new.details,1000));
 elsif new.status is distinct from old.status then
  insert into public.seller_store_return_events(return_request_id,store_id,order_id,actor_user_id,event_type,from_status,to_status,note)
  values(new.id,new.store_id,new.order_id,new.reviewed_by,
   case new.status when 'approved' then 'approved' when 'rejected' then 'rejected' else 'closed' end,
   old.status,new.status,new.seller_response);
 end if;
 return new;
end;$$;
drop trigger if exists seller_store_return_event_capture on public.seller_store_return_requests;
create trigger seller_store_return_event_capture
 after insert or update of status on public.seller_store_return_requests
 for each row execute function private.capture_seller_return_event();
revoke all on function private.capture_seller_return_event() from public,anon,authenticated;

create table if not exists public.seller_store_return_disputes (
 id uuid primary key default gen_random_uuid(),
 return_request_id uuid not null unique references public.seller_store_return_requests(id) on delete restrict,
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 order_id uuid not null references public.seller_store_orders(id) on delete restrict,
 buyer_user_id uuid not null references auth.users(id) on delete restrict,
 reason text not null check(char_length(btrim(reason)) between 10 and 2000),
 status text not null default 'open' check(status in('open','seller_responded','resolved','closed')),
 seller_response text check(seller_response is null or char_length(seller_response)<=2000),
 resolution_note text check(resolution_note is null or char_length(resolution_note)<=2000),
 resolved_by uuid references auth.users(id) on delete set null,
 resolved_at timestamptz,
 created_at timestamptz not null default pg_catalog.now(),
 updated_at timestamptz not null default pg_catalog.now(),
 check((status='resolved' and resolved_at is not null and resolved_by is not null) or status<>'resolved')
);
create index if not exists seller_store_return_disputes_store_status_idx
 on public.seller_store_return_disputes(store_id,status,created_at desc);
alter table public.seller_store_return_disputes enable row level security;
revoke all on public.seller_store_return_disputes from public,anon,authenticated;
grant select on public.seller_store_return_disputes to authenticated;
grant all on public.seller_store_return_disputes to service_role;
create policy "Buyer and active store members read return disputes"
 on public.seller_store_return_disputes for select to authenticated
 using(buyer_user_id=auth.uid() or private.is_active_seller_store_member(store_id));

create table if not exists public.seller_store_return_dispute_events (
 id uuid primary key default gen_random_uuid(),
 dispute_id uuid not null references public.seller_store_return_disputes(id) on delete cascade,
 store_id uuid not null references public.seller_stores(id) on delete cascade,
 actor_user_id uuid references auth.users(id) on delete set null,
 event_type text not null check(event_type in('opened','seller_responded','resolved','closed')),
 from_status text,
 to_status text not null,
 note text check(note is null or char_length(note)<=2000),
 created_at timestamptz not null default pg_catalog.now()
);
create index if not exists seller_store_return_dispute_events_idx
 on public.seller_store_return_dispute_events(dispute_id,created_at asc);
alter table public.seller_store_return_dispute_events enable row level security;
revoke all on public.seller_store_return_dispute_events from public,anon,authenticated;
grant select on public.seller_store_return_dispute_events to authenticated;
grant all on public.seller_store_return_dispute_events to service_role;
create policy "Buyer and active store members read dispute activity"
 on public.seller_store_return_dispute_events for select to authenticated
 using(exists(select 1 from public.seller_store_return_disputes d where d.id=dispute_id and
  (d.buyer_user_id=auth.uid() or private.is_active_seller_store_member(d.store_id))));

create or replace function public.open_seller_store_return_dispute(p_return_request_id uuid,p_reason text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_return public.seller_store_return_requests%rowtype;v_id uuid;
begin
 if v_actor is null then raise exception 'Sign in is required' using errcode='28000';end if;
 if char_length(btrim(coalesce(p_reason,''))) not between 10 and 2000 then
  raise exception 'Explain the dispute in 10–2000 characters' using errcode='22023';end if;
 select * into v_return from public.seller_store_return_requests r
  where r.id=p_return_request_id and r.buyer_user_id=v_actor for update;
 if not found then raise exception 'Return request not found' using errcode='P0002';end if;
 if v_return.status not in('rejected','closed') then
  raise exception 'A dispute can be opened only after a return request is rejected or closed' using errcode='55000';end if;
 insert into public.seller_store_return_disputes(return_request_id,store_id,order_id,buyer_user_id,reason)
 values(v_return.id,v_return.store_id,v_return.order_id,v_actor,btrim(p_reason)) returning id into v_id;
 insert into public.seller_store_return_dispute_events(dispute_id,store_id,actor_user_id,event_type,to_status,note)
 values(v_id,v_return.store_id,v_actor,'opened','open',btrim(p_reason));
 return pg_catalog.jsonb_build_object('success',true,'dispute_id',v_id,'status','open');
end;$$;

create or replace function public.respond_seller_store_return_dispute(p_dispute_id uuid,p_response text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_dispute public.seller_store_return_disputes%rowtype;v_role text;
begin
 if v_actor is null then raise exception 'Sign in is required' using errcode='28000';end if;
 if char_length(btrim(coalesce(p_response,''))) not between 10 and 2000 then
  raise exception 'Provide a response of 10–2000 characters' using errcode='22023';end if;
 select * into v_dispute from public.seller_store_return_disputes d where d.id=p_dispute_id for update;
 if not found then raise exception 'Dispute not found' using errcode='P0002';end if;
 select m.role into v_role from public.seller_store_memberships m
  where m.store_id=v_dispute.store_id and m.user_id=v_actor and m.is_active for update;
 if coalesce(v_role,'') not in('owner','manager') then raise exception 'Only active store owners or managers can respond' using errcode='42501';end if;
 if v_dispute.status not in('open','seller_responded') then raise exception 'This dispute is no longer open for a seller response' using errcode='55000';end if;
 update public.seller_store_return_disputes set status='seller_responded',seller_response=btrim(p_response),updated_at=pg_catalog.now() where id=v_dispute.id;
 insert into public.seller_store_return_dispute_events(dispute_id,store_id,actor_user_id,event_type,from_status,to_status,note)
 values(v_dispute.id,v_dispute.store_id,v_actor,'seller_responded',v_dispute.status,'seller_responded',btrim(p_response));
 return pg_catalog.jsonb_build_object('success',true,'dispute_id',v_dispute.id,'status','seller_responded');
end;$$;

create or replace function public.resolve_seller_store_return_dispute(p_dispute_id uuid,p_resolution_note text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_dispute public.seller_store_return_disputes%rowtype;
begin
 if v_actor is null then raise exception 'Sign in is required' using errcode='28000';end if;
 if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode='42501';end if;
 if char_length(btrim(coalesce(p_resolution_note,''))) not between 10 and 2000 then
  raise exception 'A resolution note of 10–2000 characters is required' using errcode='22023';end if;
 select * into v_dispute from public.seller_store_return_disputes d where d.id=p_dispute_id for update;
 if not found then raise exception 'Dispute not found' using errcode='P0002';end if;
 if v_dispute.status not in('open','seller_responded') then raise exception 'Dispute is already closed' using errcode='55000';end if;
 update public.seller_store_return_disputes set status='resolved',resolution_note=btrim(p_resolution_note),resolved_by=v_actor,resolved_at=pg_catalog.now(),updated_at=pg_catalog.now() where id=v_dispute.id;
 insert into public.seller_store_return_dispute_events(dispute_id,store_id,actor_user_id,event_type,from_status,to_status,note)
 values(v_dispute.id,v_dispute.store_id,v_actor,'resolved',v_dispute.status,'resolved',btrim(p_resolution_note));
 return pg_catalog.jsonb_build_object('success',true,'dispute_id',v_dispute.id,'status','resolved');
end;$$;

create or replace function public.close_seller_store_return_dispute(p_dispute_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_dispute public.seller_store_return_disputes%rowtype;
begin
 if v_actor is null then raise exception 'Sign in is required' using errcode='28000';end if;
 select * into v_dispute from public.seller_store_return_disputes d where d.id=p_dispute_id and d.buyer_user_id=v_actor for update;
 if not found then raise exception 'Dispute not found' using errcode='P0002';end if;
 if v_dispute.status not in('open','seller_responded') then raise exception 'Dispute is already closed' using errcode='55000';end if;
 update public.seller_store_return_disputes set status='closed',updated_at=pg_catalog.now() where id=v_dispute.id;
 insert into public.seller_store_return_dispute_events(dispute_id,store_id,actor_user_id,event_type,from_status,to_status,note)
 values(v_dispute.id,v_dispute.store_id,v_actor,'closed',v_dispute.status,'closed','Buyer closed the dispute');
 return pg_catalog.jsonb_build_object('success',true,'dispute_id',v_dispute.id,'status','closed');
end;$$;

revoke all on function public.open_seller_store_return_dispute(uuid,text) from public,anon;
revoke all on function public.respond_seller_store_return_dispute(uuid,text) from public,anon;
revoke all on function public.resolve_seller_store_return_dispute(uuid,text) from public,anon;
revoke all on function public.close_seller_store_return_dispute(uuid) from public,anon;
grant execute on function public.open_seller_store_return_dispute(uuid,text) to authenticated;
grant execute on function public.respond_seller_store_return_dispute(uuid,text) to authenticated;
grant execute on function public.resolve_seller_store_return_dispute(uuid,text) to authenticated;
grant execute on function public.close_seller_store_return_dispute(uuid) to authenticated;

-- Add dispute notifications without changing the existing order notification contract.
alter table public.seller_store_notifications drop constraint if exists seller_store_notifications_event_type_check;
alter table public.seller_store_notifications add constraint seller_store_notifications_event_type_check
 check(event_type in('order_placed','order_status_changed','payment_status_changed','return_submitted','return_reviewed','refund_recorded','dispute_opened','dispute_updated'));
create or replace function private.enqueue_seller_return_dispute_notifications()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  insert into public.seller_store_notifications(recipient_user_id,store_id,order_id,event_type,title,body)
  select m.user_id,new.store_id,new.order_id,'dispute_opened','Buyer opened a return dispute','A buyer requested a review of a return decision.'
  from public.seller_store_memberships m where m.store_id=new.store_id and m.is_active and m.role in('owner','manager');
 else
  insert into public.seller_store_notifications(recipient_user_id,store_id,order_id,event_type,title,body)
  values(new.buyer_user_id,new.store_id,new.order_id,'dispute_updated','Return dispute updated',
   'Your return dispute status is now '||replace(new.status,'_',' ')||'.');
 end if;
 return new;
end;$$;
drop trigger if exists seller_store_return_dispute_notification on public.seller_store_return_disputes;
create trigger seller_store_return_dispute_notification
 after insert or update of status on public.seller_store_return_disputes
 for each row execute function private.enqueue_seller_return_dispute_notifications();
revoke all on function private.enqueue_seller_return_dispute_notifications() from public,anon,authenticated;

-- Admins can inspect the dispute queue and its timeline for moderation.
drop policy if exists "Buyer and active store members read return disputes" on public.seller_store_return_disputes;
create policy "Buyer store members and admins read return disputes"
 on public.seller_store_return_disputes for select to authenticated
 using(buyer_user_id=auth.uid() or private.is_active_seller_store_member(store_id) or coalesce((select private.is_admin()),false));
drop policy if exists "Buyer and active store members read dispute activity" on public.seller_store_return_dispute_events;
create policy "Buyer store members and admins read dispute activity"
 on public.seller_store_return_dispute_events for select to authenticated
 using(exists(select 1 from public.seller_store_return_disputes d where d.id=dispute_id and
  (d.buyer_user_id=auth.uid() or private.is_active_seller_store_member(d.store_id) or coalesce((select private.is_admin()),false))));
