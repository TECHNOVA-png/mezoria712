-- Local wallet transfers are PKR-only; prevent currency mismatch at the database boundary.
alter table public.seller_store_subscription_payment_proofs
  drop constraint if exists seller_subscription_wallet_currency_check;
alter table public.seller_store_subscription_payment_proofs
  add constraint seller_subscription_wallet_currency_check
  check (payment_method not in ('jazzcash','easypaisa') or currency = 'PKR');

-- Only accept seller subscription payments through currently enabled, fully configured platform payment methods.
-- Reuse the same server-owned payment settings as the main checkout; never trust the browser's method list.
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
  v_currency text := upper(coalesce(p_currency,''));
  v_rate numeric(14,6) := 1;
  v_pay jsonb := '{}'::jsonb;
begin
  select coalesce(ss.value,'{}'::jsonb) into v_pay
  from public.site_settings ss
  where ss.key = 'payment_settings';

  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_payment_method is null or not (
       (p_payment_method = 'jazzcash' and lower(coalesce(v_pay->>'jazzcash_enabled','false')) = 'true' and length(btrim(coalesce(v_pay->>'jazzcash',''))) > 0)
       or (p_payment_method = 'easypaisa' and lower(coalesce(v_pay->>'easypaisa_enabled','false')) = 'true' and length(btrim(coalesce(v_pay->>'easypaisa',''))) > 0)
       or (p_payment_method = 'bank_transfer' and lower(coalesce(v_pay->>'bank_enabled','false')) = 'true' and length(btrim(coalesce(v_pay->>'bank_instructions',''))) > 0)
       or (p_payment_method = 'payoneer' and lower(coalesce(v_pay->>'payoneer_enabled','false')) = 'true' and length(btrim(coalesce(v_pay->>'payoneer_instructions',''))) > 0)
     )
     or length(btrim(coalesce(p_transaction_reference,''))) not between 4 and 160
     or length(btrim(coalesce(p_sender_name,''))) not between 2 and 120
     or p_amount is null or p_amount <= 0
     or v_currency not in ('USD','PKR')
     or (p_payment_method in ('jazzcash','easypaisa') and v_currency <> 'PKR')
     or p_object_path is null
     or p_object_path !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9._-]{1,180}$' then
    raise exception 'Valid payment details and proof file are required' using errcode = '22023';
  end if;

  if v_currency = 'PKR' then
    select nullif((ss.value->>'usd_to_pkr_rate'),'')::numeric
      into v_rate
    from public.site_settings ss
    where ss.key = 'currency_settings';
    if v_rate is null or v_rate < 1 or v_rate > 10000 then
      raise exception 'The configured PKR conversion rate is unavailable' using errcode = '22023';
    end if;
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
  if round(p_amount / v_rate,2) <> v_invoice.amount or v_invoice.currency <> 'USD' then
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
    sender_name,amount,currency,usd_to_pkr_rate_snapshot,object_path
  ) values (
    v_invoice.id,v_invoice.store_id,v_user_id,p_payment_method,
    btrim(p_transaction_reference),btrim(p_sender_name),round(p_amount,2),
    v_currency,v_rate,p_object_path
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
    jsonb_build_object('invoice_id',v_invoice.id,'proof_id',v_proof_id,'payment_method',p_payment_method,'payment_currency',v_currency,'payment_amount',round(p_amount,2),'usd_to_pkr_rate_snapshot',v_rate)
  );

  return jsonb_build_object(
    'success',true,'proof_id',v_proof_id,'status','pending_review',
    'invoice_amount_usd',v_invoice.amount,'payment_currency',v_currency,
    'usd_to_pkr_rate_snapshot',v_rate
  );
end;
$function$;


revoke all on function public.submit_seller_store_subscription_proof(uuid,text,text,text,numeric,text,text) from public,anon;
grant execute on function public.submit_seller_store_subscription_proof(uuid,text,text,text,numeric,text,text) to authenticated;
