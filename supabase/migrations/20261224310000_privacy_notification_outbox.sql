-- Minimal notification outbox for privacy request lifecycle events.
-- Delivery is intentionally deferred until an approved email provider/worker is configured.
create table if not exists public.privacy_notification_outbox (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.privacy_requests(id) on delete cascade,
  recipient_user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (event_type in ('admin_new_request','customer_status_changed')),
  template_key text not null check (template_key in ('privacy_admin_new_request','privacy_customer_status_changed')),
  payload jsonb not null default '{}'::jsonb check (octet_length(payload::text) <= 2048),
  delivery_status text not null default 'pending' check (delivery_status in ('pending','processing','sent','failed','skipped')),
  attempt_count integer not null default 0 check (attempt_count between 0 and 10),
  next_attempt_at timestamptz not null default now(),
  delivered_at timestamptz,
  last_error_code text check (last_error_code is null or char_length(last_error_code) <= 80),
  created_at timestamptz not null default now()
);

create index if not exists privacy_notification_outbox_pending_idx
  on public.privacy_notification_outbox (next_attempt_at, created_at)
  where delivery_status in ('pending','failed');

create index if not exists privacy_notification_outbox_request_idx
  on public.privacy_notification_outbox (request_id, created_at desc);

alter table public.privacy_notification_outbox enable row level security;
drop policy if exists "Admins read privacy notification outbox" on public.privacy_notification_outbox;
create policy "Admins read privacy notification outbox"
  on public.privacy_notification_outbox for select to authenticated
  using ((select private.is_admin()));

revoke all on public.privacy_notification_outbox from public, anon, authenticated;
grant select on public.privacy_notification_outbox to authenticated;
grant select, insert, update on public.privacy_notification_outbox to service_role;

create or replace function public.queue_privacy_request_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.privacy_notification_outbox (
      request_id, recipient_user_id, event_type, template_key, payload
    ) values (
      new.id, null, 'admin_new_request', 'privacy_admin_new_request',
      jsonb_build_object('request_type', new.request_type, 'status', new.status)
    );
    return new;
  end if;

  if old.status is distinct from new.status and new.user_id is not null then
    insert into public.privacy_notification_outbox (
      request_id, recipient_user_id, event_type, template_key, payload
    ) values (
      new.id, new.user_id, 'customer_status_changed', 'privacy_customer_status_changed',
      jsonb_build_object('request_type', new.request_type, 'status', new.status)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists privacy_request_notification_outbox on public.privacy_requests;
create trigger privacy_request_notification_outbox
  after insert or update of status on public.privacy_requests
  for each row execute function public.queue_privacy_request_notification();

revoke all on function public.queue_privacy_request_notification() from public, anon, authenticated;

comment on table public.privacy_notification_outbox is
  'Minimal privacy-request notification queue. Contains no request details, email address, identity evidence or payment data. Email delivery remains disabled until an approved provider worker is configured.';
