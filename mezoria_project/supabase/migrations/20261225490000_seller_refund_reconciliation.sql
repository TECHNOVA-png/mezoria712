-- Admin-only reconciliation of seller-confirmed refund records against the immutable seller liability ledger.
-- This workflow audits records; it does not send, reverse, or initiate money transfers.
create table if not exists public.seller_store_refund_reconciliation_reviews (
 id uuid primary key default gen_random_uuid(),
 refund_id uuid not null references public.seller_store_order_refunds(id) on delete restrict,
 store_id uuid not null references public.seller_stores(id) on delete restrict,
 review_status text not null check(review_status in('investigating','reconciled','exception')),
 review_note text not null check(char_length(btrim(review_note)) between 10 and 1000),
 reviewed_by uuid not null references auth.users(id) on delete restrict,
 reviewed_at timestamptz not null default pg_catalog.now(),
 unique(refund_id)
);
alter table public.seller_store_refund_reconciliation_reviews enable row level security;
revoke all on public.seller_store_refund_reconciliation_reviews from public,anon,authenticated;
grant select on public.seller_store_refund_reconciliation_reviews to authenticated;
grant all on public.seller_store_refund_reconciliation_reviews to service_role;
create policy "Admins read seller refund reconciliation reviews"
 on public.seller_store_refund_reconciliation_reviews for select to authenticated
 using(coalesce((select private.is_admin()),false));

create or replace function public.admin_list_seller_refund_reconciliation()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_rows jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000';end if;
 if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode='42501';end if;
 with refund_rows as (
  select r.id as refund_id,r.store_id,r.order_id,r.amount as gross_refund,r.currency,
   r.refund_method,r.refund_reference,r.reason,r.recorded_by,r.created_at,
   s.name as store_name,o.order_number,o.total as order_total,o.currency as order_currency,
   round((r.amount*(o.total-coalesce(o.platform_fee_amount,0))/nullif(o.total,0)),2) as expected_ledger_debit,
   le.amount as actual_ledger_debit,le.currency as ledger_currency,le.id as ledger_entry_id,
   sum(r.amount) over(partition by r.store_id,r.order_id) as total_refunded_for_order,
   rv.review_status,rv.review_note,rv.reviewed_at,rv.reviewed_by
  from public.seller_store_order_refunds r
  join public.seller_store_orders o on o.id=r.order_id and o.store_id=r.store_id
  join public.seller_stores s on s.id=r.store_id
  left join public.seller_store_ledger_entries le
   on le.idempotency_key='seller-refund:'||r.id::text
  left join public.seller_store_refund_reconciliation_reviews rv on rv.refund_id=r.id
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'refund_id',refund_id,'store_id',store_id,'store_name',store_name,'order_id',order_id,
  'order_number',order_number,'order_total',order_total,'order_currency',order_currency,
  'gross_refund',gross_refund,'currency',currency,'refund_method',refund_method,
  'refund_reference',refund_reference,'reason',reason,'recorded_by',recorded_by,'created_at',created_at,
  'expected_ledger_debit',expected_ledger_debit,'actual_ledger_debit',actual_ledger_debit,
  'ledger_currency',ledger_currency,'ledger_entry_id',ledger_entry_id,
  'total_refunded_for_order',total_refunded_for_order,
  'reconciliation_status',case
   when total_refunded_for_order>order_total then 'over_refunded'
   when ledger_entry_id is null then 'missing_ledger_entry'
   when ledger_currency is distinct from currency then 'currency_mismatch'
   when actual_ledger_debit is distinct from -expected_ledger_debit then 'amount_mismatch'
   else 'matched' end,
  'review_status',review_status,'review_note',review_note,'reviewed_at',reviewed_at,'reviewed_by',reviewed_by
 ) order by created_at desc),'[]'::jsonb) into v_rows from refund_rows;
 return v_rows;
end;$$;

create or replace function public.admin_review_seller_refund_reconciliation(
 p_refund_id uuid,p_review_status text,p_note text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_status text;v_store uuid;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode='42501';end if;
 if coalesce(p_review_status,'') not in('investigating','reconciled','exception') then
  raise exception 'Choose investigating, reconciled or exception' using errcode='22023';end if;
 if char_length(btrim(coalesce(p_note,''))) not between 10 and 1000 then
  raise exception 'A review note of 10–1000 characters is required' using errcode='22023';end if;
 select r.store_id into v_store from public.seller_store_order_refunds r where r.id=p_refund_id;
 if not found then raise exception 'Refund record not found' using errcode='P0002';end if;
 select item->>'reconciliation_status' into v_status
 from jsonb_array_elements(public.admin_list_seller_refund_reconciliation()) as entries(item)
 where item->>'refund_id'=p_refund_id::text;
 if p_review_status='reconciled' and v_status is distinct from 'matched' then
  raise exception 'Only a matched refund ledger entry can be marked reconciled' using errcode='23514';
 end if;
 insert into public.seller_store_refund_reconciliation_reviews(refund_id,store_id,review_status,review_note,reviewed_by)
 values(p_refund_id,v_store,p_review_status,btrim(p_note),v_actor)
 on conflict(refund_id) do update set review_status=excluded.review_status,
  review_note=excluded.review_note,reviewed_by=excluded.reviewed_by,reviewed_at=pg_catalog.now();
 return jsonb_build_object('success',true,'refund_id',p_refund_id,'review_status',p_review_status,'reconciliation_status',v_status);
end;$$;

revoke all on function public.admin_list_seller_refund_reconciliation() from public,anon;
revoke all on function public.admin_review_seller_refund_reconciliation(uuid,text,text) from public,anon;
grant execute on function public.admin_list_seller_refund_reconciliation() to authenticated;
grant execute on function public.admin_review_seller_refund_reconciliation(uuid,text,text) to authenticated;
