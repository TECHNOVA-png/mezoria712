-- Append-only payout decision history and support response SLAs.
-- Does not activate payout providers or initiate transfers.
create table if not exists public.seller_store_payout_request_events (
 id bigint generated always as identity primary key,
 payout_request_id uuid not null references public.seller_store_payout_requests(id) on delete restrict,
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 actor_user_id uuid references auth.users(id) on delete set null,
 from_status text,
 to_status text not null,
 note text check(note is null or char_length(note)<=1000),
 created_at timestamptz not null default pg_catalog.now()
);
create index if not exists seller_payout_request_events_idx
 on public.seller_store_payout_request_events(payout_request_id,created_at desc);
alter table public.seller_store_payout_request_events enable row level security;
revoke all on public.seller_store_payout_request_events from public,anon,authenticated;
grant select on public.seller_store_payout_request_events to authenticated;
grant all on public.seller_store_payout_request_events to service_role;
create policy "Admins read seller payout history" on public.seller_store_payout_request_events
 for select to authenticated using(coalesce((select private.is_admin()),false));

create or replace function private.capture_seller_payout_request_event()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  insert into public.seller_store_payout_request_events(payout_request_id,store_id,actor_user_id,to_status,note)
  values(new.id,new.store_id,new.requested_by,new.status,'Payout request created; funds reserved in the seller ledger.');
 elsif new.status is distinct from old.status then
  insert into public.seller_store_payout_request_events(payout_request_id,store_id,actor_user_id,from_status,to_status,note)
  values(new.id,new.store_id,coalesce(new.reviewed_by,auth.uid()),old.status,new.status,left(new.review_note,1000));
 end if;
 return new;
end;$$;
drop trigger if exists seller_payout_request_event_capture on public.seller_store_payout_requests;
create trigger seller_payout_request_event_capture
 after insert or update of status on public.seller_store_payout_requests
 for each row execute function private.capture_seller_payout_request_event();
revoke all on function private.capture_seller_payout_request_event() from public,anon,authenticated;

create or replace function public.admin_list_seller_payout_history(p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_rows jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000';end if;
 if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('from_status',e.from_status,'to_status',e.to_status,
  'note',e.note,'actor_user_id',e.actor_user_id,'created_at',e.created_at) order by e.created_at desc),'[]'::jsonb)
 into v_rows from public.seller_store_payout_request_events e where e.payout_request_id=p_request_id;
 return v_rows;
end;$$;
revoke all on function public.admin_list_seller_payout_history(uuid) from public,anon;
grant execute on function public.admin_list_seller_payout_history(uuid) to authenticated;

alter table public.support_tickets
 add column if not exists sla_due_at timestamptz,
 add column if not exists first_admin_response_at timestamptz,
 add column if not exists resolved_at timestamptz;
update public.support_tickets
 set sla_due_at=coalesce(sla_due_at,created_at+case priority when 'high' then interval '4 hours' when 'normal' then interval '24 hours' else interval '48 hours' end),
 resolved_at=case when status in('resolved','closed') then coalesce(resolved_at,updated_at) else resolved_at end;
create index if not exists support_tickets_sla_due_idx
 on public.support_tickets(sla_due_at,status) where status not in('resolved','closed');

create or replace function private.capture_support_ticket_sla()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  new.sla_due_at:=coalesce(new.sla_due_at,new.created_at+case new.priority
   when 'high' then interval '4 hours' when 'normal' then interval '24 hours' else interval '48 hours' end);
  if new.status in('resolved','closed') then new.resolved_at:=coalesce(new.resolved_at,new.created_at);end if;
 else
  if new.priority is distinct from old.priority and new.status not in('resolved','closed') then
   new.sla_due_at:=new.created_at+case new.priority when 'high' then interval '4 hours'
    when 'normal' then interval '24 hours' else interval '48 hours' end;
  end if;
  if new.status in('resolved','closed') and old.status not in('resolved','closed') then
   new.resolved_at:=pg_catalog.now();
  elsif new.status not in('resolved','closed') then new.resolved_at:=null;
  end if;
 end if;
 return new;
end;$$;
drop trigger if exists support_ticket_sla_capture on public.support_tickets;
create trigger support_ticket_sla_capture before insert or update of status,priority
 on public.support_tickets for each row execute function private.capture_support_ticket_sla();
revoke all on function private.capture_support_ticket_sla() from public,anon,authenticated;

create or replace function private.capture_support_first_admin_response()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.sender_role='admin' then
  update public.support_tickets set first_admin_response_at=coalesce(first_admin_response_at,new.created_at),
   last_message_at=greatest(coalesce(last_message_at,new.created_at),new.created_at)
  where id=new.ticket_id;
 else
  update public.support_tickets set last_message_at=greatest(coalesce(last_message_at,new.created_at),new.created_at)
  where id=new.ticket_id;
 end if;
 return new;
end;$$;
drop trigger if exists support_first_admin_response_capture on public.support_messages;
create trigger support_first_admin_response_capture after insert on public.support_messages
 for each row execute function private.capture_support_first_admin_response();
revoke all on function private.capture_support_first_admin_response() from public,anon,authenticated;

create or replace function public.admin_get_support_sla_report()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_rows jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000';end if;
 if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('ticket_id',t.id,'subject',t.subject,'category',t.category,
  'status',t.status,'priority',t.priority,'created_at',t.created_at,'sla_due_at',t.sla_due_at,
  'first_admin_response_at',t.first_admin_response_at,'resolved_at',t.resolved_at,
  'sla_breached',t.status not in('resolved','closed') and t.sla_due_at<pg_catalog.now(),
  'response_overdue',t.first_admin_response_at is null and t.sla_due_at<pg_catalog.now(),
  'hours_to_due',round(extract(epoch from(t.sla_due_at-pg_catalog.now()))/3600.0,1))
  order by t.sla_due_at asc),'[]'::jsonb) into v_rows
 from public.support_tickets t
 where t.status not in('resolved','closed') or t.resolved_at>pg_catalog.now()-interval '7 days';
 return v_rows;
end;$$;
revoke all on function public.admin_get_support_sla_report() from public,anon;
grant execute on function public.admin_get_support_sla_report() to authenticated;
