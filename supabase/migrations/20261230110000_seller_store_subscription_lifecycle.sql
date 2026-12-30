-- MÉZORIA seller SaaS billing: 4-day trial, $3 for the following 2 months, then $28/month.
-- Payments are manual and require admin verification; this migration never charges a payment method.

alter table public.seller_stores
  add column if not exists billing_locked boolean not null default false;

alter table public.seller_store_memberships
  add column if not exists billing_paused boolean not null default false;

create table if not exists public.seller_store_subscriptions (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null unique references public.seller_stores(id) on delete cascade,
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  plan_code text not null default 'seller_basic' check (plan_code = 'seller_basic'),
  status text not null default 'pending_activation'
    check (status in ('pending_activation','trialing','payment_due','pending_review','active','cancelled','suspended','expired')),
  phase text not null default 'trial' check (phase in ('trial','intro','monthly')),
  currency text not null default 'USD' check (currency = 'USD'),
  trial_days integer not null default 4 check (trial_days between 1 and 30),
  intro_price numeric(12,2) not null default 3 check (intro_price >= 0),
  intro_months integer not null default 2 check (intro_months between 1 and 12),
  monthly_price numeric(12,2) not null default 28 check (monthly_price >= 0),
  trial_started_at timestamptz,
  trial_ends_at timestamptz,
  current_period_start timestamptz,
  current_period_end timestamptz,
  next_invoice_at timestamptz,
  locked_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint seller_store_subscription_trial_dates_check
    check (trial_ends_at is null or trial_started_at is null or trial_ends_at > trial_started_at),
  constraint seller_store_subscription_period_dates_check
    check (current_period_end is null or current_period_start is null or current_period_end > current_period_start)
);

create table if not exists public.seller_store_subscription_invoices (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.seller_store_subscriptions(id) on delete restrict,
  store_id uuid not null references public.seller_stores(id) on delete restrict,
  invoice_number text not null unique,
  billing_phase text not null check (billing_phase in ('intro','monthly')),
  amount numeric(12,2) not null check (amount >= 0),
  currency text not null default 'USD' check (currency = 'USD'),
  period_start timestamptz not null,
  period_end timestamptz not null,
  issued_at timestamptz not null default now(),
  due_at timestamptz not null,
  status text not null default 'open'
    check (status in ('open','proof_submitted','paid','rejected','void')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint seller_store_subscription_invoice_period_check check (period_end > period_start),
  constraint seller_store_subscription_invoice_period_unique
    unique (subscription_id,billing_phase,period_start,period_end)
);

create table if not exists public.seller_store_subscription_payment_proofs (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.seller_store_subscription_invoices(id) on delete restrict,
  store_id uuid not null references public.seller_stores(id) on delete restrict,
  submitted_by uuid not null references auth.users(id) on delete restrict,
  payment_method text not null
    check (payment_method in ('jazzcash','easypaisa','bank_transfer','payoneer')),
  transaction_reference text not null check (length(btrim(transaction_reference)) between 4 and 160),
  sender_name text not null check (length(btrim(sender_name)) between 2 and 120),
  amount numeric(12,2) not null check (amount > 0),
  currency text not null default 'USD' check (currency = 'USD'),
  object_path text not null unique,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  review_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.seller_store_subscription_events (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references public.seller_store_subscriptions(id) on delete cascade,
  store_id uuid not null references public.seller_stores(id) on delete cascade,
  actor_user_id uuid references auth.users(id) on delete set null,
  event_type text not null check (length(event_type) between 2 and 80),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists seller_store_subscriptions_status_next_invoice_idx
  on public.seller_store_subscriptions(status,next_invoice_at);
create index if not exists seller_store_subscription_invoices_store_status_idx
  on public.seller_store_subscription_invoices(store_id,status,due_at desc);
create index if not exists seller_store_subscription_proofs_invoice_status_idx
  on public.seller_store_subscription_payment_proofs(invoice_id,status,created_at desc);
create index if not exists seller_store_subscription_events_store_created_idx
  on public.seller_store_subscription_events(store_id,created_at desc);

alter table public.seller_store_subscriptions enable row level security;
alter table public.seller_store_subscription_invoices enable row level security;
alter table public.seller_store_subscription_payment_proofs enable row level security;
alter table public.seller_store_subscription_events enable row level security;

revoke all on public.seller_store_subscriptions from public,anon,authenticated;
revoke all on public.seller_store_subscription_invoices from public,anon,authenticated;
revoke all on public.seller_store_subscription_payment_proofs from public,anon,authenticated;
revoke all on public.seller_store_subscription_events from public,anon,authenticated;
grant select on public.seller_store_subscriptions to authenticated;
grant select on public.seller_store_subscription_invoices to authenticated;
grant select on public.seller_store_subscription_payment_proofs to authenticated;
grant select on public.seller_store_subscription_events to authenticated;
grant all on public.seller_store_subscriptions to service_role;
grant all on public.seller_store_subscription_invoices to service_role;
grant all on public.seller_store_subscription_payment_proofs to service_role;
grant all on public.seller_store_subscription_events to service_role;

drop policy if exists "Store owners and admins read seller subscriptions" on public.seller_store_subscriptions;
create policy "Store owners and admins read seller subscriptions"
  on public.seller_store_subscriptions for select to authenticated
  using (owner_user_id = (select auth.uid()) or (select private.is_admin()));

drop policy if exists "Store owners and admins read seller subscription invoices" on public.seller_store_subscription_invoices;
create policy "Store owners and admins read seller subscription invoices"
  on public.seller_store_subscription_invoices for select to authenticated
  using (
    exists (
      select 1 from public.seller_stores s
      where s.id = seller_store_subscription_invoices.store_id
        and (s.owner_user_id = (select auth.uid()) or (select private.is_admin()))
    )
  );

drop policy if exists "Store owners and admins read seller subscription proofs" on public.seller_store_subscription_payment_proofs;
create policy "Store owners and admins read seller subscription proofs"
  on public.seller_store_subscription_payment_proofs for select to authenticated
  using (
    exists (
      select 1 from public.seller_stores s
      where s.id = seller_store_subscription_payment_proofs.store_id
        and (s.owner_user_id = (select auth.uid()) or (select private.is_admin()))
    )
  );

drop policy if exists "Store owners and admins read seller subscription events" on public.seller_store_subscription_events;
create policy "Store owners and admins read seller subscription events"
  on public.seller_store_subscription_events for select to authenticated
  using (
    exists (
      select 1 from public.seller_stores s
      where s.id = seller_store_subscription_events.store_id
        and (s.owner_user_id = (select auth.uid()) or (select private.is_admin()))
    )
  );

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('seller-subscription-proofs','seller-subscription-proofs',false,10485760,
  array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Seller subscription owners upload invoice proofs" on storage.objects;
create policy "Seller subscription owners upload invoice proofs"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'seller-subscription-proofs'
    and name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]{1,180}$'
    and exists (
      select 1
      from public.seller_store_subscription_invoices i
      join public.seller_stores s on s.id = i.store_id
      where i.id::text = split_part(name,'/',2)
        and i.store_id::text = split_part(name,'/',1)
        and s.owner_user_id = (select auth.uid())
        and i.status in ('open','rejected')
    )
  );

drop policy if exists "Seller subscription owners read their invoice proofs" on storage.objects;
create policy "Seller subscription owners read their invoice proofs"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'seller-subscription-proofs'
    and exists (
      select 1
      from public.seller_store_subscription_payment_proofs p
      join public.seller_stores s on s.id = p.store_id
      where p.object_path = objects.name
        and s.owner_user_id = (select auth.uid())
    )
  );

drop policy if exists "Admins manage seller subscription proofs" on storage.objects;
create policy "Admins manage seller subscription proofs"
  on storage.objects for all to authenticated
  using (bucket_id = 'seller-subscription-proofs' and (select private.is_admin()))
  with check (bucket_id = 'seller-subscription-proofs' and (select private.is_admin()));

create or replace function private.is_active_seller_store_member(p_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.seller_store_memberships m
    join public.seller_stores s on s.id = m.store_id
    where m.store_id = p_store_id
      and m.user_id = (select auth.uid())
      and m.is_active = true
      and s.billing_locked = false
  );
$function$;

create or replace function private.guard_billing_paused_seller_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.is_active = true and exists (
    select 1 from public.seller_stores s
    where s.id = new.store_id and s.billing_locked = true
  ) then
    new.is_active := false;
    new.billing_paused := true;
  end if;
  return new;
end;
$function$;

drop trigger if exists seller_membership_billing_lock_guard on public.seller_store_memberships;
create trigger seller_membership_billing_lock_guard
before insert or update of is_active on public.seller_store_memberships
for each row execute function private.guard_billing_paused_seller_membership();

create or replace function private.initialize_seller_store_subscription()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := pg_catalog.now();
begin
  insert into public.seller_store_subscriptions (
    store_id,owner_user_id,status,phase,trial_started_at,trial_ends_at,
    current_period_start,current_period_end,next_invoice_at
  )
  values (
    new.id,new.owner_user_id,
    case when new.status = 'published' then 'trialing' else 'pending_activation' end,
    'trial',
    case when new.status = 'published' then v_now else null end,
    case when new.status = 'published' then v_now + interval '4 days' else null end,
    case when new.status = 'published' then v_now else null end,
    case when new.status = 'published' then v_now + interval '4 days' else null end,
    case when new.status = 'published' then v_now + interval '4 days' else null end
  )
  on conflict (store_id) do nothing;
  return new;
end;
$function$;

drop trigger if exists seller_store_subscription_initialize on public.seller_stores;
create trigger seller_store_subscription_initialize
after insert on public.seller_stores
for each row execute function private.initialize_seller_store_subscription();

create or replace function private.start_seller_store_trial_after_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_now timestamptz := pg_catalog.now();
  v_subscription_id uuid;
begin
  if new.status = 'published' and old.status <> 'published' then
    update public.seller_store_subscriptions
      set status = 'trialing',
          phase = 'trial',
          trial_started_at = v_now,
          trial_ends_at = v_now + interval '4 days',
          current_period_start = v_now,
          current_period_end = v_now + interval '4 days',
          next_invoice_at = v_now + interval '4 days',
          locked_at = null,
          updated_at = v_now
      where store_id = new.id
        and status = 'pending_activation'
      returning id into v_subscription_id;

    if v_subscription_id is not null then
      insert into public.seller_store_subscription_events(subscription_id,store_id,event_type,metadata)
      values (v_subscription_id,new.id,'trial_started',jsonb_build_object('trial_days',4));
    end if;
  end if;
  return new;
end;
$function$;

drop trigger if exists seller_store_subscription_start_trial on public.seller_stores;
create trigger seller_store_subscription_start_trial
after update of status on public.seller_stores
for each row execute function private.start_seller_store_trial_after_approval();

create or replace function public.get_seller_store_subscription(p_store_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_is_admin boolean := (select private.is_admin());
  v_subscription public.seller_store_subscriptions%rowtype;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if not v_is_admin and not exists (
    select 1 from public.seller_stores s
    where s.id = p_store_id and s.owner_user_id = v_user_id
  ) then
    raise exception 'Store owner access required' using errcode = '42501';
  end if;

  select * into v_subscription
  from public.seller_store_subscriptions
  where store_id = p_store_id;
  if not found then
    return jsonb_build_object('success',false,'error','Subscription not found');
  end if;

  return jsonb_build_object(
    'success',true,
    'subscription',to_jsonb(v_subscription),
    'invoices',coalesce((
      select jsonb_agg(to_jsonb(i) order by i.created_at desc)
      from public.seller_store_subscription_invoices i
      where i.subscription_id = v_subscription.id
    ),'[]'::jsonb),
    'proofs',coalesce((
      select jsonb_agg(to_jsonb(p) order by p.created_at desc)
      from public.seller_store_subscription_payment_proofs p
      where p.store_id = p_store_id
    ),'[]'::jsonb)
  );
end;
$function$;

create or replace function public.submit_seller_store_subscription_proof(
  p_invoice_id uuid,
  p_payment_method text,
  p_transaction_reference text,
  p_sender_name text,
  p_amount numeric,
  p_currency text,
  p_object_path text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_invoice public.seller_store_subscription_invoices%rowtype;
  v_store_owner uuid;
  v_proof_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_payment_method not in ('jazzcash','easypaisa','bank_transfer','payoneer')
     or length(btrim(coalesce(p_transaction_reference,''))) not between 4 and 160
     or length(btrim(coalesce(p_sender_name,''))) not between 2 and 120
     or p_amount is null or p_amount <= 0
     or upper(coalesce(p_currency,'')) <> 'USD'
     or p_object_path is null
     or p_object_path !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]{1,180}$' then
    raise exception 'Valid payment details and proof file are required' using errcode = '22023';
  end if;

  select i.* into v_invoice
  from public.seller_store_subscription_invoices i
  where i.id = p_invoice_id
  for update;
  if not found then
    raise exception 'Invoice not found' using errcode = 'P0002';
  end if;

  select s.owner_user_id into v_store_owner
  from public.seller_stores s
  where s.id = v_invoice.store_id;
  if v_store_owner is distinct from v_user_id then
    raise exception 'Only the store owner can submit subscription payment' using errcode = '42501';
  end if;
  if v_invoice.status not in ('open','rejected') then
    raise exception 'This invoice is not accepting another proof' using errcode = '55000';
  end if;
  if round(p_amount,2) <> v_invoice.amount or upper(p_currency) <> v_invoice.currency then
    raise exception 'Payment amount or currency does not match the invoice' using errcode = '22023';
  end if;
  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'seller-subscription-proofs'
      and o.name = p_object_path
      and split_part(o.name,'/',1) = v_invoice.store_id::text
      and split_part(o.name,'/',2) = v_invoice.id::text
  ) then
    raise exception 'Uploaded subscription proof was not found' using errcode = 'P0002';
  end if;

  insert into public.seller_store_subscription_payment_proofs(
    invoice_id,store_id,submitted_by,payment_method,transaction_reference,
    sender_name,amount,currency,object_path
  ) values (
    v_invoice.id,v_invoice.store_id,v_user_id,p_payment_method,
    btrim(p_transaction_reference),btrim(p_sender_name),round(p_amount,2),
    upper(p_currency),p_object_path
  ) returning id into v_proof_id;

  update public.seller_store_subscription_invoices
    set status = 'proof_submitted',updated_at = pg_catalog.now()
    where id = v_invoice.id;
  update public.seller_store_subscriptions
    set status = 'pending_review',updated_at = pg_catalog.now()
    where id = v_invoice.subscription_id;

  insert into public.seller_store_subscription_events(
    subscription_id,store_id,actor_user_id,event_type,metadata
  ) values (
    v_invoice.subscription_id,v_invoice.store_id,v_user_id,'payment_proof_submitted',
    jsonb_build_object('invoice_id',v_invoice.id,'proof_id',v_proof_id,'payment_method',p_payment_method)
  );

  return jsonb_build_object('success',true,'proof_id',v_proof_id,'status','pending_review');
end;
$function$;

create or replace function public.admin_review_seller_store_subscription_payment(
  p_proof_id uuid,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := (select auth.uid());
  v_proof public.seller_store_subscription_payment_proofs%rowtype;
  v_invoice public.seller_store_subscription_invoices%rowtype;
  v_subscription public.seller_store_subscriptions%rowtype;
begin
  if v_actor is null or not (select private.is_admin()) then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if p_decision not in ('approve','reject') or length(coalesce(p_note,'')) > 1000 then
    raise exception 'A valid review decision and note are required' using errcode = '22023';
  end if;

  select * into v_proof
  from public.seller_store_subscription_payment_proofs
  where id = p_proof_id
  for update;
  if not found then
    raise exception 'Payment proof not found' using errcode = 'P0002';
  end if;
  if v_proof.status <> 'pending' then
    raise exception 'Payment proof has already been reviewed' using errcode = '55000';
  end if;

  select * into v_invoice
  from public.seller_store_subscription_invoices
  where id = v_proof.invoice_id
  for update;
  if not found or v_invoice.status <> 'proof_submitted' then
    raise exception 'Invoice is no longer awaiting proof review' using errcode = '55000';
  end if;

  select * into v_subscription
  from public.seller_store_subscriptions
  where id = v_invoice.subscription_id
  for update;
  if not found then
    raise exception 'Seller subscription not found' using errcode = 'P0002';
  end if;

  if p_decision = 'approve' then
    update public.seller_store_subscription_payment_proofs
      set status = 'approved',review_note = nullif(btrim(p_note),''),reviewed_by = v_actor,reviewed_at = pg_catalog.now()
      where id = v_proof.id;
    update public.seller_store_subscription_invoices
      set status = 'paid',paid_at = pg_catalog.now(),updated_at = pg_catalog.now()
      where id = v_invoice.id;
    update public.seller_store_subscriptions
      set status = 'active',phase = v_invoice.billing_phase,
          current_period_start = v_invoice.period_start,
          current_period_end = v_invoice.period_end,
          next_invoice_at = v_invoice.period_end,
          locked_at = null,updated_at = pg_catalog.now()
      where id = v_subscription.id;
    update public.seller_stores
      set billing_locked = false,updated_at = pg_catalog.now()
      where id = v_invoice.store_id;
    update public.seller_store_memberships
      set is_active = true,billing_paused = false
      where store_id = v_invoice.store_id and billing_paused = true;
  else
    update public.seller_store_subscription_payment_proofs
      set status = 'rejected',review_note = nullif(btrim(p_note),''),reviewed_by = v_actor,reviewed_at = pg_catalog.now()
      where id = v_proof.id;
    update public.seller_store_subscription_invoices
      set status = 'rejected',updated_at = pg_catalog.now()
      where id = v_invoice.id;
    update public.seller_store_subscriptions
      set status = 'payment_due',locked_at = coalesce(locked_at,pg_catalog.now()),updated_at = pg_catalog.now()
      where id = v_subscription.id;
  end if;

  insert into public.seller_store_subscription_events(
    subscription_id,store_id,actor_user_id,event_type,metadata
  ) values (
    v_subscription.id,v_invoice.store_id,v_actor,
    case when p_decision = 'approve' then 'payment_approved' else 'payment_rejected' end,
    jsonb_build_object('invoice_id',v_invoice.id,'proof_id',v_proof.id,'decision',p_decision,'note',nullif(btrim(p_note),''),'amount',v_invoice.amount,'currency',v_invoice.currency)
  );

  return jsonb_build_object('success',true,'decision',p_decision,'subscription_status',
    case when p_decision = 'approve' then 'active' else 'payment_due' end);
end;
$function$;

create or replace function public.process_seller_store_subscription_lifecycle()
returns integer
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_sub record;
  v_now timestamptz := pg_catalog.now();
  v_phase text;
  v_period_start timestamptz;
  v_period_end timestamptz;
  v_amount numeric(12,2);
  v_invoice_id uuid;
  v_processed integer := 0;
begin
  for v_sub in
    select sub.*,s.status as store_status
    from public.seller_store_subscriptions sub
    join public.seller_stores s on s.id = sub.store_id
    where (sub.status = 'pending_activation' and s.status = 'published')
       or (sub.status = 'trialing' and sub.trial_ends_at <= v_now)
       or (sub.status = 'active' and sub.current_period_end <= v_now)
    for update of sub
  loop
    if v_sub.status = 'pending_activation' and v_sub.store_status = 'published' then
      update public.seller_store_subscriptions
        set status = 'trialing',phase = 'trial',
            trial_started_at = v_now,trial_ends_at = v_now + interval '4 days',
            current_period_start = v_now,current_period_end = v_now + interval '4 days',
            next_invoice_at = v_now + interval '4 days',updated_at = v_now
        where id = v_sub.id;
      insert into public.seller_store_subscription_events(subscription_id,store_id,event_type,metadata)
      values (v_sub.id,v_sub.store_id,'trial_started',jsonb_build_object('trial_days',4,'source','lifecycle_recovery'));
      v_processed := v_processed + 1;
      continue;
    end if;

    if v_sub.status = 'trialing' then
      v_phase := 'intro';
      v_period_start := v_sub.trial_ends_at;
      v_period_end := v_period_start + make_interval(months => v_sub.intro_months);
      v_amount := v_sub.intro_price;
    else
      v_phase := 'monthly';
      v_period_start := v_sub.current_period_end;
      v_period_end := v_period_start + interval '1 month';
      v_amount := v_sub.monthly_price;
    end if;

    insert into public.seller_store_subscription_invoices(
      subscription_id,store_id,invoice_number,billing_phase,amount,currency,
      period_start,period_end,due_at,status
    ) values (
      v_sub.id,v_sub.store_id,
      'MZ-SUB-' || pg_catalog.to_char(v_now,'YYYYMMDD') || '-' || upper(pg_catalog.substr(pg_catalog.replace(gen_random_uuid()::text,'-',''),1,8)),
      v_phase,v_amount,v_sub.currency,v_period_start,v_period_end,v_now,'open'
    )
    on conflict (subscription_id,billing_phase,period_start,period_end) do nothing
    returning id into v_invoice_id;

    update public.seller_store_subscriptions
      set status = 'payment_due',phase = v_phase,
          current_period_start = v_period_start,current_period_end = v_period_end,
          next_invoice_at = v_period_end,locked_at = coalesce(locked_at,v_now),updated_at = v_now
      where id = v_sub.id;

    update public.seller_stores
      set billing_locked = true,updated_at = v_now
      where id = v_sub.store_id;

    update public.seller_store_memberships
      set is_active = false,billing_paused = true
      where store_id = v_sub.store_id and is_active = true;

    insert into public.seller_store_subscription_events(subscription_id,store_id,event_type,metadata)
    values (
      v_sub.id,v_sub.store_id,'invoice_issued_and_store_locked',
      jsonb_build_object('invoice_id',v_invoice_id,'phase',v_phase,'amount',v_amount,'currency',v_sub.currency,'period_start',v_period_start,'period_end',v_period_end)
    );
    v_processed := v_processed + 1;
  end loop;
  return v_processed;
end;
$function$;

revoke all on function public.get_seller_store_subscription(uuid) from public,anon;
grant execute on function public.get_seller_store_subscription(uuid) to authenticated;

revoke all on function public.submit_seller_store_subscription_proof(uuid,text,text,text,numeric,text,text) from public,anon;
grant execute on function public.submit_seller_store_subscription_proof(uuid,text,text,text,numeric,text,text) to authenticated;

revoke all on function public.admin_review_seller_store_subscription_payment(uuid,text,text) from public,anon;
grant execute on function public.admin_review_seller_store_subscription_payment(uuid,text,text) to authenticated;

revoke all on function public.process_seller_store_subscription_lifecycle() from public,anon,authenticated;
grant execute on function public.process_seller_store_subscription_lifecycle() to service_role;

create or replace function public.get_seller_store_variant_stock(p_store_id uuid,p_product_ids uuid[])
returns table(variant_id uuid,available_stock integer)
language sql
stable
security definer
set search_path = ''
as $function$
  select v.id,greatest(0,v.inventory-coalesce((
    select sum(r.quantity)::integer
    from public.seller_store_inventory_reservations r
    where r.variant_id=v.id
      and (r.status='committed' or (r.status='reserved' and r.expires_at>pg_catalog.now()))
  ),0))::integer
  from public.seller_store_product_variants v
  join public.seller_store_products p on p.id=v.product_id and p.store_id=v.store_id
  join public.seller_stores s on s.id=v.store_id
  where v.store_id=p_store_id and v.product_id=any(p_product_ids)
    and v.status='published' and p.status='published'
    and s.status='published' and s.billing_locked=false
    and p_store_id is not null and p_product_ids is not null
    and pg_catalog.cardinality(p_product_ids) between 1 and 100;
$function$;

alter policy "Visitors read published seller store identity"
  on public.seller_stores
  using (status = 'published' and billing_locked = false);

insert into public.seller_store_subscriptions(
  store_id,owner_user_id,status,phase,currency,trial_days,intro_price,intro_months,monthly_price,
  trial_started_at,trial_ends_at,current_period_start,current_period_end,next_invoice_at
)
select s.id,s.owner_user_id,
  case when s.status = 'published' then 'trialing' else 'pending_activation' end,
  'trial','USD',4,3,2,28,
  case when s.status = 'published' then pg_catalog.now() else null end,
  case when s.status = 'published' then pg_catalog.now() + interval '4 days' else null end,
  case when s.status = 'published' then pg_catalog.now() else null end,
  case when s.status = 'published' then pg_catalog.now() + interval '4 days' else null end,
  case when s.status = 'published' then pg_catalog.now() + interval '4 days' else null end
from public.seller_stores s
on conflict (store_id) do nothing;

insert into public.seller_store_subscription_events(subscription_id,store_id,event_type,metadata)
select sub.id,sub.store_id,'subscription_initialized',
  jsonb_build_object('plan_code',sub.plan_code,'trial_days',sub.trial_days,'intro_price',sub.intro_price,'intro_months',sub.intro_months,'monthly_price',sub.monthly_price,'currency',sub.currency)
from public.seller_store_subscriptions sub
where not exists (
  select 1 from public.seller_store_subscription_events e
  where e.subscription_id=sub.id and e.event_type='subscription_initialized'
);

create extension if not exists pg_cron with schema pg_catalog;

do $schedule$
declare
  v_job_id bigint;
begin
  for v_job_id in select jobid from cron.job where jobname = 'seller-store-subscription-lifecycle'
  loop
    perform cron.unschedule(v_job_id);
  end loop;
  perform cron.schedule(
    'seller-store-subscription-lifecycle',
    '*/15 * * * *',
    'select public.process_seller_store_subscription_lifecycle();'
  );
end;
$schedule$;

comment on table public.seller_store_subscriptions is 'Seller SaaS subscription lifecycle. Manual payment approval only; no automatic charges.';
comment on table public.seller_store_subscription_invoices is 'Seller subscription invoices for the $3 two-month intro period and $28 monthly renewals.';
comment on table public.seller_store_subscription_payment_proofs is 'Private manual payment proof submissions for seller SaaS invoices.';
