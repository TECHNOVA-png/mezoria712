-- Supplier payment settlement ledger. Recording a payment is a bookkeeping action only; it never transfers funds.
alter table public.seller_store_purchases add constraint seller_store_purchases_id_store_unique unique(id,store_id);
create table if not exists public.seller_store_supplier_payments (
 id uuid primary key default gen_random_uuid(),
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 purchase_id uuid not null references public.seller_store_purchases(id) on delete restrict,
 supplier_id uuid not null references public.seller_store_suppliers(id) on delete restrict,
 amount numeric(12,2) not null check(amount>0),
 currency text not null check(currency in ('PKR','USD')),
 payment_method text not null check(payment_method in ('cash','bank_transfer','wallet','card','other')),
 reference text check(reference is null or char_length(reference)<=120),
 notes text check(notes is null or char_length(notes)<=500),
 created_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 constraint seller_supplier_payment_purchase_fk foreign key(purchase_id,store_id) references public.seller_store_purchases(id,store_id) on delete restrict
);
create index if not exists seller_supplier_payments_purchase_date_idx on public.seller_store_supplier_payments(purchase_id,created_at desc);
create index if not exists seller_supplier_payments_store_date_idx on public.seller_store_supplier_payments(store_id,created_at desc);

-- Preserve amounts entered as paid on the original purchase form in the same payment history.
create or replace function public.capture_initial_supplier_purchase_payment() returns trigger
language plpgsql security definer set search_path='' as $
begin
 if new.paid_amount>0 then
  insert into public.seller_store_supplier_payments(store_id,purchase_id,supplier_id,amount,currency,payment_method,notes,created_by)
  values(new.store_id,new.id,new.supplier_id,new.paid_amount,new.currency,'other','Initial payment entered when purchase was received; original method was not captured.',new.created_by);
 end if;
 return new;
end; $;
create trigger seller_store_purchase_initial_payment
 after insert on public.seller_store_purchases
 for each row execute function public.capture_initial_supplier_purchase_payment();
alter table public.seller_store_supplier_payments enable row level security;
revoke all on public.seller_store_supplier_payments from public,anon,authenticated;
grant select on public.seller_store_supplier_payments to authenticated;
grant all on public.seller_store_supplier_payments to service_role;
create policy "Store members read supplier payments" on public.seller_store_supplier_payments for select to authenticated using(private.is_active_seller_store_member(store_id));

create or replace function public.record_seller_supplier_payment(
 p_store_id uuid,p_purchase_id uuid,p_amount numeric,p_payment_method text,
 p_reference text default null,p_notes text default null
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid();v_role text;v_purchase public.seller_store_purchases%rowtype;v_due numeric(12,2);v_paid numeric(12,2);
begin
 if v_user is null then raise exception 'Sign in required';end if;
 if p_amount is null or p_amount<=0 or p_amount>9999999999 then raise exception 'Payment amount must be greater than zero';end if;
 if p_payment_method not in ('cash','bank_transfer','wallet','card','other') then raise exception 'Choose a valid payment method';end if;
 if char_length(coalesce(p_reference,''))>120 or char_length(coalesce(p_notes,''))>500 then raise exception 'Payment reference or notes are too long';end if;
 select m.role into v_role from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_user and m.is_active for update;
 if coalesce(v_role,'') not in ('owner','manager') then raise exception 'Only store owners and managers can record supplier payments';end if;
 select * into v_purchase from public.seller_store_purchases p where p.id=p_purchase_id and p.store_id=p_store_id for update;
 if not found then raise exception 'Purchase not found for this store';end if;
 v_due:=v_purchase.subtotal-v_purchase.paid_amount;
 if p_amount>v_due then raise exception 'Payment exceeds the outstanding supplier balance';end if;
 insert into public.seller_store_supplier_payments(store_id,purchase_id,supplier_id,amount,currency,payment_method,reference,notes,created_by)
 values(p_store_id,p_purchase_id,v_purchase.supplier_id,p_amount,v_purchase.currency,p_payment_method,nullif(btrim(p_reference),''),nullif(btrim(p_notes),''),v_user);
 update public.seller_store_purchases set paid_amount=paid_amount+p_amount where id=p_purchase_id returning paid_amount into v_paid;
 return jsonb_build_object('success',true,'purchase_id',p_purchase_id,'paid_amount',v_paid,'balance_due',v_purchase.subtotal-v_paid,'currency',v_purchase.currency);
end; $$;
revoke all on function public.record_seller_supplier_payment(uuid,uuid,numeric,text,text,text) from public,anon;
grant execute on function public.record_seller_supplier_payment(uuid,uuid,numeric,text,text,text) to authenticated;
