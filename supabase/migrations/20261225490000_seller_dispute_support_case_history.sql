-- Dispute-to-support escalation and append-only administrator case history.
-- Escalation creates an internal support ticket; it never initiates a refund or payment.
create table if not exists public.seller_return_dispute_support_links (
 id uuid primary key default gen_random_uuid(),
 dispute_id uuid not null unique references public.seller_store_return_disputes(id) on delete restrict,
 support_ticket_id uuid not null unique references public.support_tickets(id) on delete restrict,
 created_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default pg_catalog.now()
);
alter table public.seller_return_dispute_support_links enable row level security;
revoke all on public.seller_return_dispute_support_links from public,anon,authenticated;
grant select on public.seller_return_dispute_support_links to authenticated;
grant all on public.seller_return_dispute_support_links to service_role;
create policy "Admins read dispute support links" on public.seller_return_dispute_support_links
 for select to authenticated using(coalesce((select private.is_admin()),false));

create table if not exists public.seller_return_dispute_case_history (
 id bigint generated always as identity primary key,
 dispute_id uuid not null references public.seller_store_return_disputes(id) on delete restrict,
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 actor_user_id uuid references auth.users(id) on delete set null,
 event_type text not null check(event_type in('dispute_created','status_changed','support_escalated')),
 from_status text,
 to_status text,
 note text check(note is null or char_length(note)<=2000),
 support_ticket_id uuid references public.support_tickets(id) on delete restrict,
 created_at timestamptz not null default pg_catalog.now()
);
create index if not exists seller_return_dispute_case_history_idx
 on public.seller_return_dispute_case_history(dispute_id,created_at desc);
alter table public.seller_return_dispute_case_history enable row level security;
revoke all on public.seller_return_dispute_case_history from public,anon,authenticated;
grant select on public.seller_return_dispute_case_history to authenticated;
grant all on public.seller_return_dispute_case_history to service_role;
create policy "Admins read dispute case history" on public.seller_return_dispute_case_history
 for select to authenticated using(coalesce((select private.is_admin()),false));

create or replace function private.capture_seller_dispute_case_history()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='INSERT' then
  insert into public.seller_return_dispute_case_history(dispute_id,store_id,actor_user_id,event_type,to_status,note)
  values(new.id,new.store_id,new.buyer_user_id,'dispute_created',new.status,left(new.reason,2000));
 elsif new.status is distinct from old.status then
  insert into public.seller_return_dispute_case_history(dispute_id,store_id,actor_user_id,event_type,from_status,to_status,note)
  values(new.id,new.store_id,coalesce(new.resolved_by,auth.uid()),'status_changed',old.status,new.status,
   left(coalesce(new.resolution_note,new.seller_response),2000));
 end if;
 return new;
end;$$;
drop trigger if exists seller_dispute_case_history_capture on public.seller_store_return_disputes;
create trigger seller_dispute_case_history_capture
 after insert or update of status on public.seller_store_return_disputes
 for each row execute function private.capture_seller_dispute_case_history();
revoke all on function private.capture_seller_dispute_case_history() from public,anon,authenticated;

create or replace function public.admin_list_seller_dispute_cases()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_rows jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000';end if;
 if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'dispute_id',d.id,'store_id',d.store_id,'store_name',s.name,'order_id',d.order_id,
  'buyer_user_id',d.buyer_user_id,'reason',d.reason,'status',d.status,'created_at',d.created_at,
  'updated_at',d.updated_at,'support_ticket_id',l.support_ticket_id,
  'history',coalesce((select jsonb_agg(jsonb_build_object('event_type',h.event_type,'from_status',h.from_status,
   'to_status',h.to_status,'note',h.note,'created_at',h.created_at,'support_ticket_id',h.support_ticket_id)
   order by h.created_at desc) from public.seller_return_dispute_case_history h where h.dispute_id=d.id),'[]'::jsonb)
 ) order by d.created_at desc),'[]'::jsonb) into v_rows
 from public.seller_store_return_disputes d
 join public.seller_stores s on s.id=d.store_id
 left join public.seller_return_dispute_support_links l on l.dispute_id=d.id;
 return v_rows;
end;$$;

create or replace function public.admin_escalate_seller_return_dispute(p_dispute_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_dispute record;v_ticket uuid;v_existing uuid;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode='42501';end if;
 select * into v_dispute from public.seller_store_return_disputes where id=p_dispute_id for update;
 if not found then raise exception 'Dispute not found' using errcode='P0002';end if;
 select support_ticket_id into v_existing from public.seller_return_dispute_support_links where dispute_id=p_dispute_id;
 if v_existing is not null then return jsonb_build_object('success',true,'ticket_id',v_existing,'already_escalated',true);end if;
 insert into public.support_tickets(user_id,subject,category,status,priority,order_id)
 values(v_dispute.buyer_user_id,'Seller return dispute escalation · '||left(v_dispute.order_id::text,8),
  'order','open','high',v_dispute.order_id) returning id into v_ticket;
 insert into public.seller_return_dispute_support_links(dispute_id,support_ticket_id,created_by)
 values(p_dispute_id,v_ticket,v_actor);
 insert into public.support_messages(ticket_id,sender_id,sender_role,message)
 values(v_ticket,v_actor,'admin',
  'Escalated seller return dispute. Dispute ID: '||p_dispute_id::text||
  E'\nStore ID: '||v_dispute.store_id::text||E'\nOrder ID: '||v_dispute.order_id::text||
  E'\nBuyer concern: '||v_dispute.reason);
 insert into public.seller_return_dispute_case_history(dispute_id,store_id,actor_user_id,event_type,to_status,note,support_ticket_id)
 values(p_dispute_id,v_dispute.store_id,v_actor,'support_escalated',v_dispute.status,
  'Escalated to the central support queue.',v_ticket);
 return jsonb_build_object('success',true,'ticket_id',v_ticket,'already_escalated',false);
end;$$;

revoke all on function public.admin_list_seller_dispute_cases() from public,anon;
revoke all on function public.admin_escalate_seller_return_dispute(uuid) from public,anon;
grant execute on function public.admin_list_seller_dispute_cases() to authenticated;
grant execute on function public.admin_escalate_seller_return_dispute(uuid) to authenticated;
