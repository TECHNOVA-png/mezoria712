-- Reject NULL enum-like inputs before seller finance, CRM, purchase-order and marketplace moderation state changes.

CREATE OR REPLACE FUNCTION public.create_seller_store_payout_request(p_store_id uuid, p_amount numeric, p_currency text, p_destination jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_actor uuid:=auth.uid(); v_minimum numeric(12,2); v_available numeric(12,2);
  v_request_id uuid; v_destination jsonb;
begin
  if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_store_id is null or p_amount is null or p_amount<=0 or p_currency is null or p_currency not in ('PKR','USD')
     or jsonb_typeof(p_destination)<>'object' or octet_length(p_destination::text)>4096 then
    raise exception 'Valid payout amount, currency and destination are required' using errcode='22023';
  end if;
  if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id
    and m.user_id=v_actor and m.is_active=true and m.role='owner') then
    raise exception 'Only the active store owner can request a payout' using errcode='42501';
  end if;
  if coalesce(p_destination->>'method','') not in ('bank_transfer','jazzcash','easypaisa','payoneer')
     or char_length(btrim(coalesce(p_destination->>'account_title',''))) not between 2 and 120
     or char_length(btrim(coalesce(p_destination->>'account_reference',''))) not between 4 and 160 then
    raise exception 'Payout destination needs a supported method, account title and account reference' using errcode='22023';
  end if;
  v_destination:=jsonb_build_object('method',p_destination->>'method',
    'account_title',btrim(p_destination->>'account_title'),
    'account_reference',btrim(p_destination->>'account_reference'),
    'provider_label',left(btrim(coalesce(p_destination->>'provider_label','')),80));
  select coalesce(c.payout_minimum,0) into v_minimum
    from public.seller_store_commerce_settings c where c.store_id=p_store_id;
  if not found then raise exception 'Payout settings are not configured' using errcode='55000'; end if;
  if p_amount<v_minimum then raise exception 'Payout amount is below the store minimum' using errcode='22023'; end if;
  perform 1 from public.seller_stores s where s.id=p_store_id and s.status='published' for update;
  if not found then raise exception 'Store is unavailable for payouts' using errcode='55000'; end if;
  select coalesce(b.available,0) into v_available from private.seller_store_balance(p_store_id) b
    where b.currency=p_currency;
  if coalesce(v_available,0)<p_amount then raise exception 'Insufficient available seller balance' using errcode='23514'; end if;
  insert into public.seller_store_payout_requests(store_id,requested_by,amount,currency,destination_snapshot)
  values(p_store_id,v_actor,p_amount,p_currency,v_destination) returning id into v_request_id;
  insert into public.seller_store_ledger_entries(store_id,payout_request_id,entry_type,amount,currency,idempotency_key,metadata)
  values(p_store_id,v_request_id,'payout_reserve',-p_amount,p_currency,
    'payout-reserve:'||v_request_id::text,jsonb_build_object('status','requested'));
  return jsonb_build_object('success',true,'payout_request_id',v_request_id,'status','requested');
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_seller_store_customer_crm(p_store_id uuid, p_search text DEFAULT NULL::text, p_segment text DEFAULT 'all'::text, p_limit integer DEFAULT 100)
 RETURNS TABLE(customer_email text, customer_name text, phone text, city text, region text, country text, currency text, order_count bigint, paid_orders bigint, verified_spend numeric, refunded_total numeric, last_order_at timestamp with time zone, open_orders bigint, customer_segment text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_segment is null or p_segment not in('all','new','repeat','vip') or p_limit not between 1 and 250
  or (p_search is not null and char_length(p_search)>120) then
  raise exception 'Invalid customer CRM filters' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=auth.uid()
  and m.is_active=true and m.role in('owner','manager','support_readonly','analyst')) then
  raise exception 'Store customer access is required' using errcode='42501';end if;
 return query
 with order_rows as(
  select o.id,o.buyer_email,lower(btrim(o.buyer_email)) as email_key,o.currency,o.total,o.payment_status,o.status,o.created_at,
   o.shipping_snapshot->>'full_name' as full_name,o.shipping_snapshot->>'phone' as phone,
   o.shipping_snapshot->>'city' as city,o.shipping_snapshot->>'region' as region,o.shipping_snapshot->>'country' as country,
   coalesce(r.amount,0)::numeric as refunded
  from public.seller_store_orders o
  left join lateral(select sum(x.amount) as amount from public.seller_store_order_refunds x where x.store_id=o.store_id and x.order_id=o.id) r on true
  where o.store_id=p_store_id and o.buyer_email is not null
 ), customer_rollup as(
  select email_key,currency,max(buyer_email) as customer_email,max(full_name) as customer_name,
   max(phone) as phone,max(city) as city,max(region) as region,max(country) as country,
   count(*)::bigint as order_count,count(*) filter(where payment_status='verified')::bigint as paid_orders,
   coalesce(sum(total) filter(where payment_status='verified'),0)::numeric as verified_spend,
   coalesce(sum(refunded),0)::numeric as refunded_total,max(created_at) as last_order_at,
   count(*) filter(where status not in('completed','cancelled','refunded'))::bigint as open_orders
  from order_rows group by email_key,currency
 ), segmented as(
  select *,case when paid_orders>=5 or verified_spend>=100000 then 'vip'
   when paid_orders>=2 then 'repeat' else 'new' end as customer_segment from customer_rollup
 )
 select s.customer_email,s.customer_name,s.phone,s.city,s.region,s.country,s.currency,
  s.order_count,s.paid_orders,s.verified_spend,s.refunded_total,s.last_order_at,s.open_orders,s.customer_segment
 from segmented s
 where (p_search is null or p_search='' or s.customer_email ilike '%'||p_search||'%'
  or coalesce(s.customer_name,'') ilike '%'||p_search||'%' or coalesce(s.phone,'') ilike '%'||p_search||'%')
  and (p_segment='all' or s.customer_segment=p_segment)
 order by s.last_order_at desc limit p_limit;
end;$function$;

CREATE OR REPLACE FUNCTION public.moderate_marketplace_theme_review(p_review_id uuid, p_decision text, p_note text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid(); v_status text;
begin
 if v_actor is null or not (select private.is_admin()) then raise exception 'Administrator access required' using errcode='42501'; end if;
 if p_decision is null or p_decision not in('approve','reject','hide') or char_length(coalesce(p_note,''))>1000 then
  raise exception 'Moderation decision or note is invalid' using errcode='22023';
 end if;
 v_status:=case p_decision when 'approve' then 'approved' when 'reject' then 'rejected' else 'hidden' end;
 update public.marketplace_theme_reviews set status=v_status,moderation_note=coalesce(p_note,''),moderated_by=v_actor,moderated_at=now(),updated_at=now()
 where id=p_review_id;
 if not found then raise exception 'Theme review not found' using errcode='P0002'; end if;
 return jsonb_build_object('success',true,'review_id',p_review_id,'status',v_status);
end; $function$;

CREATE OR REPLACE FUNCTION public.review_marketplace_theme_submission(p_submission_id uuid, p_decision text, p_review_note text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid(); v_submission public.marketplace_theme_submissions%rowtype;
begin
 if v_actor is null or not (select private.is_admin()) then raise exception 'Administrator access required' using errcode='42501'; end if;
 if p_decision is null or p_decision not in('approve','reject') or char_length(coalesce(p_review_note,''))>2000 then
  raise exception 'Review decision or note is invalid' using errcode='22023'; end if;
 select * into v_submission from public.marketplace_theme_submissions where id=p_submission_id for update;
 if not found or v_submission.status<>'pending' then raise exception 'Pending theme submission not found' using errcode='P0002'; end if;
 if p_decision='approve' then
  update public.marketplace_theme_versions set status='published' where id=v_submission.version_id and theme_id=v_submission.theme_id and status='draft';
  if not found then raise exception 'Submitted theme version is no longer a draft' using errcode='55000'; end if;
  update public.marketplace_themes set status='published',current_version_id=v_submission.version_id,updated_at=now()
   where id=v_submission.theme_id and publisher_user_id=v_submission.creator_user_id;
  if not found then raise exception 'Theme creator ownership could not be verified' using errcode='42501'; end if;
  insert into public.marketplace_theme_licence_records(theme_id,version_id,creator_user_id,licence_type,terms_version,submission_id)
  values(v_submission.theme_id,v_submission.version_id,v_submission.creator_user_id,v_submission.licence_type,v_submission.licence_terms_version,v_submission.id);
  update public.marketplace_theme_submissions set status='approved',reviewer_user_id=v_actor,review_note=coalesce(p_review_note,''),reviewed_at=now() where id=p_submission_id;
 else
  update public.marketplace_theme_versions set status='rejected' where id=v_submission.version_id and theme_id=v_submission.theme_id and status='draft';
  update public.marketplace_theme_submissions set status='rejected',reviewer_user_id=v_actor,review_note=coalesce(p_review_note,''),reviewed_at=now() where id=p_submission_id;
 end if;
 insert into public.marketplace_theme_review_events(submission_id,theme_id,actor_user_id,action,note)
 values(p_submission_id,v_submission.theme_id,v_actor,case when p_decision='approve' then 'approved' else 'rejected' end,coalesce(p_review_note,''));
 return jsonb_build_object('success',true,'submission_id',p_submission_id,'decision',p_decision);
end; $function$;

CREATE OR REPLACE FUNCTION public.set_seller_store_purchase_order_status(p_store_id uuid, p_order_id uuid, p_status text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_status is null or p_status not in('ordered','cancelled') then raise exception 'Only ordered or cancelled transitions are allowed here' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=auth.uid()
  and m.is_active=true and m.role in('owner','manager')) then raise exception 'Owner or manager access is required' using errcode='42501';end if;
 update public.seller_store_purchase_orders set status=p_status,ordered_at=case when p_status='ordered' then now() else ordered_at end,updated_at=now()
 where id=p_order_id and store_id=p_store_id and status='draft';
 if not found then raise exception 'Purchase order is not an editable draft' using errcode='55000';end if;
 return jsonb_build_object('success',true,'status',p_status);
end;$function$;
