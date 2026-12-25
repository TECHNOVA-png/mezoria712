-- Seller-managed public payment instructions for independent storefront checkout.
-- STAGED ONLY: not applied to production.
create table if not exists public.seller_store_payment_settings (
  store_id uuid primary key references public.seller_stores(id) on delete cascade,
  wallet_enabled boolean not null default false,
  wallet_provider text check (wallet_provider is null or wallet_provider in ('jazzcash','easypaisa','other_wallet')),
  wallet_account_title text check (wallet_account_title is null or char_length(btrim(wallet_account_title)) <= 120),
  wallet_account_reference text check (wallet_account_reference is null or char_length(btrim(wallet_account_reference)) <= 80),
  bank_enabled boolean not null default false,
  bank_name text check (bank_name is null or char_length(btrim(bank_name)) <= 120),
  bank_account_title text check (bank_account_title is null or char_length(btrim(bank_account_title)) <= 120),
  bank_account_reference text check (bank_account_reference is null or char_length(btrim(bank_account_reference)) <= 80),
  payment_note text check (payment_note is null or char_length(payment_note) <= 500),
  updated_at timestamptz not null default now(),
  check (wallet_enabled = false or (wallet_provider is not null and wallet_account_title is not null and wallet_account_reference is not null)),
  check (bank_enabled = false or (bank_name is not null and bank_account_title is not null and bank_account_reference is not null)),
  check (wallet_enabled or bank_enabled)
);

alter table public.seller_store_payment_settings enable row level security;
revoke all on public.seller_store_payment_settings from public,anon,authenticated;
grant select (store_id,wallet_enabled,wallet_provider,wallet_account_title,wallet_account_reference,
  bank_enabled,bank_name,bank_account_title,bank_account_reference,payment_note,updated_at)
on public.seller_store_payment_settings to anon,authenticated;
grant all on public.seller_store_payment_settings to service_role;

drop policy if exists "Published storefront payment instructions are public" on public.seller_store_payment_settings;
create policy "Published storefront payment instructions are public"
on public.seller_store_payment_settings for select to anon,authenticated
using (exists(select 1 from public.seller_stores s where s.id=store_id and s.status='published'));

create or replace function public.save_seller_store_payment_settings(
 p_store_id uuid,
 p_wallet_enabled boolean,
 p_wallet_provider text,
 p_wallet_account_title text,
 p_wallet_account_reference text,
 p_bank_enabled boolean,
 p_bank_name text,
 p_bank_account_title text,
 p_bank_account_reference text,
 p_payment_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_status text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_store_id is null then raise exception 'Store is required' using errcode='22023'; end if;
 if coalesce(p_wallet_enabled,false)=false and coalesce(p_bank_enabled,false)=false then
  raise exception 'Enable at least one payment method' using errcode='22023';
 end if;
 if p_wallet_enabled and (
   p_wallet_provider not in ('jazzcash','easypaisa','other_wallet')
   or char_length(btrim(coalesce(p_wallet_account_title,''))) not between 2 and 120
   or char_length(btrim(coalesce(p_wallet_account_reference,''))) not between 5 and 80
 ) then raise exception 'Complete valid wallet payment details are required' using errcode='22023'; end if;
 if p_bank_enabled and (
   char_length(btrim(coalesce(p_bank_name,''))) not between 2 and 120
   or char_length(btrim(coalesce(p_bank_account_title,''))) not between 2 and 120
   or char_length(btrim(coalesce(p_bank_account_reference,''))) not between 5 and 80
 ) then raise exception 'Complete valid bank details are required' using errcode='22023'; end if;
 if p_payment_note is not null and char_length(p_payment_note)>500 then
  raise exception 'Payment note is too long' using errcode='22023';
 end if;
 select status into v_status from public.seller_stores where id=p_store_id for update;
 if not found or v_status in ('suspended','archived') then raise exception 'Store unavailable' using errcode='P0002'; end if;
 if not exists(select 1 from public.seller_store_memberships m
  where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role='owner') then
  raise exception 'Only the active store owner can change payment settings' using errcode='42501';
 end if;
 insert into public.seller_store_payment_settings(
  store_id,wallet_enabled,wallet_provider,wallet_account_title,wallet_account_reference,
  bank_enabled,bank_name,bank_account_title,bank_account_reference,payment_note,updated_at
 ) values(
  p_store_id,coalesce(p_wallet_enabled,false),case when p_wallet_enabled then p_wallet_provider else null end,
  case when p_wallet_enabled then btrim(p_wallet_account_title) else null end,
  case when p_wallet_enabled then btrim(p_wallet_account_reference) else null end,
  coalesce(p_bank_enabled,false),case when p_bank_enabled then btrim(p_bank_name) else null end,
  case when p_bank_enabled then btrim(p_bank_account_title) else null end,
  case when p_bank_enabled then btrim(p_bank_account_reference) else null end,
  nullif(btrim(coalesce(p_payment_note,'')),''),now()
 ) on conflict(store_id) do update set
  wallet_enabled=excluded.wallet_enabled,wallet_provider=excluded.wallet_provider,
  wallet_account_title=excluded.wallet_account_title,wallet_account_reference=excluded.wallet_account_reference,
  bank_enabled=excluded.bank_enabled,bank_name=excluded.bank_name,
  bank_account_title=excluded.bank_account_title,bank_account_reference=excluded.bank_account_reference,
  payment_note=excluded.payment_note,updated_at=excluded.updated_at;
 return jsonb_build_object('success',true,'store_id',p_store_id,'updated_at',now());
end;
$$;
revoke all on function public.save_seller_store_payment_settings(uuid,boolean,text,text,text,boolean,text,text,text,text) from public,anon;
grant execute on function public.save_seller_store_payment_settings(uuid,boolean,text,text,text,boolean,text,text,text,text) to authenticated;

comment on table public.seller_store_payment_settings is 'Seller-provided public transfer instructions only; never store PINs, OTPs, passwords or private banking credentials.';

create or replace function private.enforce_seller_order_payment_settings()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare v_settings public.seller_store_payment_settings%rowtype;
begin
 select * into v_settings from public.seller_store_payment_settings s
 where s.store_id=new.store_id;
 if not found then raise exception 'Seller has not configured payment instructions yet' using errcode='55000'; end if;
 if new.payment_method='manual_wallet' and not v_settings.wallet_enabled then
  raise exception 'This seller has not enabled wallet payments' using errcode='55000';
 elsif new.payment_method='manual_bank' and not v_settings.bank_enabled then
  raise exception 'This seller has not enabled bank transfers' using errcode='55000';
 end if;
 return new;
end;
$$;
revoke all on function private.enforce_seller_order_payment_settings() from public,anon,authenticated;
drop trigger if exists enforce_seller_order_payment_settings on public.seller_store_orders;
create trigger enforce_seller_order_payment_settings
before insert on public.seller_store_orders
for each row execute function private.enforce_seller_order_payment_settings();

drop policy if exists "Store owners read their payment settings" on public.seller_store_payment_settings;
create policy "Store owners read their payment settings"
on public.seller_store_payment_settings for select to authenticated
using (exists(
 select 1 from public.seller_store_memberships m
 where m.store_id=seller_store_payment_settings.store_id
  and m.user_id=(select auth.uid()) and m.is_active=true and m.role='owner'
));
