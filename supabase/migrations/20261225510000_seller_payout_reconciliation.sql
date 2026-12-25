-- Admin-only payout ledger reconciliation and risk reporting.
-- Read/review controls only: never initiates or schedules a transfer.
create table if not exists public.seller_store_payout_reconciliation_reviews (
 payout_request_id uuid primary key references public.seller_store_payout_requests(id) on delete restrict,
 review_status text not null check(review_status in ('investigating','reconciled','exception')),
 note text not null check(char_length(btrim(note)) between 10 and 1000),
 reviewed_by uuid not null references auth.users(id) on delete restrict,
 reviewed_at timestamptz not null default pg_catalog.now()
);
alter table public.seller_store_payout_reconciliation_reviews enable row level security;
revoke all on public.seller_store_payout_reconciliation_reviews from public,anon,authenticated;
grant select on public.seller_store_payout_reconciliation_reviews to authenticated;
grant all on public.seller_store_payout_reconciliation_reviews to service_role;
create policy "Admins read seller payout reconciliation reviews" on public.seller_store_payout_reconciliation_reviews
 for select to authenticated using(coalesce((select private.is_admin()),false));

create or replace function public.admin_list_seller_payout_reconciliation()
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_rows jsonb;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000';end if;
 if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode='42501';end if;
 with payout_entries as (
  select p.id,p.store_id,p.amount,p.currency,p.status,p.created_at,p.updated_at,p.reviewed_at,
   s.name as store_name,
   coalesce(sum(e.amount) filter(where e.entry_type='payout_reserve'),0)::numeric(12,2) as reserve_amount,
   count(e.id) filter(where e.entry_type='payout_reserve') as reserve_count,
   coalesce(sum(e.amount) filter(where e.entry_type='payout_release'),0)::numeric(12,2) as release_amount,
   count(e.id) filter(where e.entry_type='payout_release') as release_count,
   coalesce(sum(e.amount) filter(where e.entry_type='payout_paid'),0)::numeric(12,2) as paid_amount,
   count(e.id) filter(where e.entry_type='payout_paid') as paid_count,
   bool_or(e.currency is distinct from p.currency) as currency_mismatch
  from public.seller_store_payout_requests p
  join public.seller_stores s on s.id=p.store_id
  left join public.seller_store_ledger_entries e on e.payout_request_id=p.id
   and e.entry_type in ('payout_reserve','payout_release','payout_paid')
  group by p.id,s.name
 ), evaluated as (
  select x.*,
   case
    when reserve_count=0 then 'missing_reserve'
    when reserve_count<>1 then 'duplicate_reserve'
    when currency_mismatch then 'currency_mismatch'
    when abs(reserve_amount + amount)>0.01 then 'reserve_amount_mismatch'
    when status='paid' and (release_count<>1 or paid_count<>1 or abs(release_amount-amount)>0.01 or abs(paid_amount+amount)>0.01) then 'paid_ledger_mismatch'
    when status='rejected' and (release_count<>1 or paid_count<>0 or abs(release_amount-amount)>0.01) then 'rejected_ledger_mismatch'
    when status in('requested','under_review','approved') and (release_count<>0 or paid_count<>0) then 'unexpected_settlement_entry'
    when status in('requested','under_review','approved') and reserve_count=1 then 'matched'
    when status in('rejected','paid') then 'matched'
    else 'status_ledger_mismatch'
   end as reconciliation_status
  from payout_entries x
 )
 select coalesce(jsonb_agg(jsonb_build_object(
  'payout_request_id',e.id,'store_id',e.store_id,'store_name',e.store_name,'amount',e.amount,'currency',e.currency,
  'status',e.status,'created_at',e.created_at,'updated_at',e.updated_at,'reviewed_at',e.reviewed_at,
  'reserve_amount',e.reserve_amount,'reserve_count',e.reserve_count,'release_amount',e.release_amount,
  'release_count',e.release_count,'paid_amount',e.paid_amount,'paid_count',e.paid_count,
  'reconciliation_status',e.reconciliation_status,'review_status',r.review_status,'review_note',r.note,'reviewed_by',r.reviewed_by,'reconciliation_reviewed_at',r.reviewed_at,
  'risk_flags',to_jsonb(array_remove(array[
   case when e.status in('requested','under_review') and e.created_at<pg_catalog.now()-interval '72 hours' then 'pending_over_72h' end,
   case when e.status='approved' and e.updated_at<pg_catalog.now()-interval '7 days' then 'approved_over_7d' end,
   case when e.reconciliation_status<>'matched' then 'ledger_exception' end
  ],null))
 ) order by e.created_at desc),'[]'::jsonb) into v_rows
 from evaluated e left join public.seller_store_payout_reconciliation_reviews r on r.payout_request_id=e.id;
 return v_rows;
end;$$;
revoke all on function public.admin_list_seller_payout_reconciliation() from public,anon;
grant execute on function public.admin_list_seller_payout_reconciliation() to authenticated;

create or replace function public.admin_review_seller_payout_reconciliation(
 p_request_id uuid,p_review_status text,p_note text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();v_status text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if not coalesce((select private.is_admin()),false) then raise exception 'Administrator access required' using errcode='42501';end if;
 if p_review_status not in('investigating','reconciled','exception') or char_length(btrim(coalesce(p_note,''))) not between 10 and 1000 then
  raise exception 'Choose a valid review status and provide a 10–1000 character note' using errcode='22023';
 end if;
 if not exists(select 1 from public.seller_store_payout_requests p where p.id=p_request_id) then raise exception 'Payout request not found' using errcode='P0002';end if;
 select x->>'reconciliation_status' into v_status from jsonb_array_elements(public.admin_list_seller_payout_reconciliation()) x
 where x->>'payout_request_id'=p_request_id::text;
 if p_review_status='reconciled' and v_status is distinct from 'matched' then
  raise exception 'Only a matched payout ledger can be marked reconciled' using errcode='23514';
 end if;
 insert into public.seller_store_payout_reconciliation_reviews(payout_request_id,review_status,note,reviewed_by,reviewed_at)
 values(p_request_id,p_review_status,btrim(p_note),v_actor,pg_catalog.now())
 on conflict(payout_request_id) do update set review_status=excluded.review_status,note=excluded.note,reviewed_by=excluded.reviewed_by,reviewed_at=excluded.reviewed_at;
 return jsonb_build_object('success',true,'payout_request_id',p_request_id,'review_status',p_review_status);
end;$$;
revoke all on function public.admin_review_seller_payout_reconciliation(uuid,text,text) from public,anon;
grant execute on function public.admin_review_seller_payout_reconciliation(uuid,text,text) to authenticated;
comment on function public.admin_list_seller_payout_reconciliation() is 'Admin-only payout reserve/release/paid ledger comparison and aging risk flags; read-only.';
comment on function public.admin_review_seller_payout_reconciliation(uuid,text,text) is 'Admin-only review annotation; does not create, alter, or initiate a payout transfer.';
