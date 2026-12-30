-- Reject NULL values for required seller finance, catalogue and marketplace enum inputs.

CREATE OR REPLACE FUNCTION public.create_seller_store_expense(p_store_id uuid, p_category text, p_description text, p_amount numeric, p_currency text, p_expense_date date DEFAULT CURRENT_DATE, p_reference text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid();v_id uuid;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_category is null or p_category not in ('rent','utilities','salaries','marketing','packaging','shipping','supplies','software','maintenance','tax','other') or char_length(btrim(coalesce(p_description,''))) not between 2 and 240 or p_amount is null or p_amount<=0 or p_amount>999999999.99 or p_currency is null or p_currency not in ('PKR','USD') or p_expense_date is null or (p_reference is not null and char_length(p_reference)>120) then raise exception 'Expense details are invalid' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active and m.role in ('owner','manager')) then raise exception 'Expense manager access required' using errcode='42501';end if;
 insert into public.seller_store_expenses(store_id,category,description,amount,currency,expense_date,reference,created_by)
 values(p_store_id,p_category,btrim(p_description),p_amount,p_currency,p_expense_date,nullif(btrim(p_reference),''),v_actor) returning id into v_id;
 return jsonb_build_object('success',true,'expense_id',v_id);
end; $function$;

CREATE OR REPLACE FUNCTION public.save_seller_store_business_type(p_store_id uuid, p_business_type text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid();
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_business_type is null or p_business_type not in ('mixed_store','clothing_apparel','digital_products','services','education_courses','handmade_goods') then raise exception 'Choose a supported business type' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active and m.role='owner') then raise exception 'Only the active store owner can change business type' using errcode='42501';end if;
 update public.seller_stores set business_type=p_business_type,updated_at=now() where id=p_store_id and status not in ('suspended','archived');
 if not found then raise exception 'Store unavailable' using errcode='P0002';end if;
 return jsonb_build_object('success',true,'business_type',p_business_type);
end; $function$;

CREATE OR REPLACE FUNCTION public.save_seller_store_coupon(p_store_id uuid, p_coupon_id uuid, p_code text, p_discount_type text, p_discount_value numeric, p_currency text, p_minimum_subtotal numeric, p_maximum_discount numeric, p_usage_limit integer, p_per_customer_limit integer, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone, p_is_active boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid();v_id uuid;v_code text:=upper(btrim(coalesce(p_code,'')));
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or v_code!~'^[A-Z0-9_-]{3,32}$' or p_discount_type is null or p_discount_type not in('percent','fixed')
  or p_discount_value is null or p_discount_value<=0 or (p_discount_type='percent' and p_discount_value>100)
  or p_currency is null or p_currency not in('PKR','USD') or p_minimum_subtotal is null or p_minimum_subtotal<0
  or (p_maximum_discount is not null and p_maximum_discount<=0)
  or (p_discount_type='fixed' and p_maximum_discount is not null)
  or (p_usage_limit is not null and p_usage_limit not between 1 and 1000000)
  or (p_per_customer_limit is not null and p_per_customer_limit not between 1 and 1000)
  or p_starts_at is null or (p_ends_at is not null and p_ends_at<=p_starts_at) then
  raise exception 'Coupon settings are invalid' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor
  and m.is_active=true and m.role in('owner','manager')) then
  raise exception 'Owner or manager access is required to manage coupons' using errcode='42501';end if;
 if p_coupon_id is null then
  insert into public.seller_store_coupons(store_id,code,discount_type,discount_value,currency,minimum_subtotal,maximum_discount,
   usage_limit,per_customer_limit,starts_at,ends_at,is_active,created_by)
  values(p_store_id,v_code,p_discount_type,p_discount_value,p_currency,p_minimum_subtotal,p_maximum_discount,
   p_usage_limit,p_per_customer_limit,p_starts_at,p_ends_at,coalesce(p_is_active,true),v_actor) returning id into v_id;
 else
  update public.seller_store_coupons set code=v_code,discount_type=p_discount_type,discount_value=p_discount_value,
   currency=p_currency,minimum_subtotal=p_minimum_subtotal,maximum_discount=p_maximum_discount,usage_limit=p_usage_limit,
   per_customer_limit=p_per_customer_limit,starts_at=p_starts_at,ends_at=p_ends_at,is_active=coalesce(p_is_active,false),updated_at=now()
   where id=p_coupon_id and store_id=p_store_id returning id into v_id;
  if v_id is null then raise exception 'Coupon not found in this store' using errcode='P0002';end if;
 end if;
 return jsonb_build_object('success',true,'coupon_id',v_id);
end;$function$;

CREATE OR REPLACE FUNCTION public.save_seller_store_customer_profile(p_store_id uuid, p_customer_email text, p_currency text, p_notes text, p_tags text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_email text:=lower(btrim(coalesce(p_customer_email,'')));v_tags text[];v_id uuid;
begin
 if auth.uid() is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or v_email!~'^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
  or p_currency is null or p_currency not in('PKR','USD') or p_notes is null or char_length(p_notes)>2000
  or coalesce(cardinality(p_tags),0)>10 then
  raise exception 'Invalid customer notes or tags' using errcode='22023';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id
  and m.user_id=auth.uid() and m.is_active=true and m.role in('owner','manager')) then
  raise exception 'Owner or manager access is required to edit customer profiles' using errcode='42501';end if;
 select coalesce(array_agg(tag order by tag),'{}'::text[]) into v_tags from(
  select distinct btrim(x) as tag from unnest(coalesce(p_tags,'{}'::text[])) x
  where btrim(x)<>'' and char_length(btrim(x))<=32
 ) cleaned;
 if cardinality(v_tags)>10 or exists(select 1 from unnest(coalesce(p_tags,'{}'::text[])) x where char_length(btrim(x))>32) then
  raise exception 'Use up to 10 tags, each no longer than 32 characters' using errcode='22023';end if;
 insert into public.seller_store_customer_profiles(store_id,customer_email_key,currency,notes,tags,updated_by)
 values(p_store_id,v_email,p_currency,btrim(p_notes),v_tags,auth.uid())
 on conflict(store_id,customer_email_key,currency) do update
 set notes=excluded.notes,tags=excluded.tags,updated_by=excluded.updated_by,updated_at=now()
 returning id into v_id;
 return jsonb_build_object('success',true,'profile_id',v_id);
end;$function$;

CREATE OR REPLACE FUNCTION public.save_seller_store_payment_settings(p_store_id uuid, p_wallet_enabled boolean, p_wallet_provider text, p_wallet_account_title text, p_wallet_account_reference text, p_bank_enabled boolean, p_bank_name text, p_bank_account_title text, p_bank_account_reference text, p_payment_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid(); v_status text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_store_id is null then raise exception 'Store is required' using errcode='22023'; end if;
 if coalesce(p_wallet_enabled,false)=false and coalesce(p_bank_enabled,false)=false then
  raise exception 'Enable at least one payment method' using errcode='22023';
 end if;
 if p_wallet_enabled and (
   p_wallet_provider is null or p_wallet_provider not in ('jazzcash','easypaisa','other_wallet')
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
$function$;

CREATE OR REPLACE FUNCTION public.save_seller_store_shipping_settings(p_store_id uuid, p_enabled boolean, p_fee_currency text, p_flat_fee numeric, p_free_shipping_threshold numeric, p_allowed_countries text[] DEFAULT '{}'::text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid();v_status text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000';end if;
 if p_store_id is null or p_fee_currency is null or p_fee_currency not in ('PKR','USD') or p_flat_fee is null or p_flat_fee<0 or p_flat_fee>10000000
   or (p_free_shipping_threshold is not null and (p_free_shipping_threshold<=0 or p_free_shipping_threshold>100000000)) then
  raise exception 'Shipping values are invalid' using errcode='22023';
 end if;
 if coalesce(cardinality(p_allowed_countries),0)>100 or exists(
  select 1 from unnest(coalesce(p_allowed_countries,'{}')) as country(code) where code !~ '^[A-Z]{2}$'
 ) then raise exception 'Use ISO 2-letter country codes' using errcode='22023';end if;
 select s.status into v_status from public.seller_stores s where s.id=p_store_id for update;
 if not found or v_status in ('suspended','archived') then raise exception 'Store unavailable' using errcode='P0002';end if;
 if not exists(select 1 from public.seller_store_memberships m where m.store_id=p_store_id and m.user_id=v_actor and m.is_active=true and m.role='owner') then
  raise exception 'Only the active store owner can change shipping settings' using errcode='42501';
 end if;
 insert into public.seller_store_shipping_settings(store_id,enabled,fee_currency,flat_fee,free_shipping_threshold,allowed_countries,updated_at)
 values(p_store_id,coalesce(p_enabled,false),p_fee_currency,p_flat_fee,p_free_shipping_threshold,coalesce(p_allowed_countries,'{}'),now())
 on conflict(store_id) do update set enabled=excluded.enabled,fee_currency=excluded.fee_currency,flat_fee=excluded.flat_fee,
 free_shipping_threshold=excluded.free_shipping_threshold,allowed_countries=excluded.allowed_countries,updated_at=excluded.updated_at;
 return jsonb_build_object('success',true,'store_id',p_store_id);
end; $function$;

CREATE OR REPLACE FUNCTION public.submit_marketplace_theme(p_theme_id uuid, p_version_id uuid, p_rights_confirmed boolean, p_licence_type text, p_terms_version text, p_creator_notes text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_actor uuid:=auth.uid(); v_submission uuid; v_type text;
begin
 if v_actor is null then raise exception 'Authentication required' using errcode='28000'; end if;
 if p_rights_confirmed is distinct from true then raise exception 'Confirm that you own or are authorised to license all submitted theme assets' using errcode='22023'; end if;
 if p_licence_type is null or p_licence_type not in('personal','commercial','extended_commercial')
  or char_length(coalesce(p_terms_version,'')) not between 1 and 40
  or char_length(coalesce(p_creator_notes,''))>2000 then raise exception 'Licence selection or submission notes are invalid' using errcode='22023'; end if;
 if not exists(select 1 from public.marketplace_themes t join public.marketplace_theme_versions v on v.theme_id=t.id
  where t.id=p_theme_id and v.id=p_version_id and t.publisher_user_id=v_actor
   and t.status in('draft','published') and v.status='draft') then
  raise exception 'Only your own draft theme version can be submitted' using errcode='42501';
 end if;
 v_type:=case when exists(select 1 from public.marketplace_theme_submissions s where s.theme_id=p_theme_id and s.status='approved') then 'update' else 'initial' end;
 insert into public.marketplace_theme_submissions(theme_id,version_id,creator_user_id,submission_type,rights_confirmed,licence_type,licence_terms_version,creator_notes)
 values(p_theme_id,p_version_id,v_actor,v_type,true,p_licence_type,p_terms_version,coalesce(p_creator_notes,'')) returning id into v_submission;
 insert into public.marketplace_theme_review_events(submission_id,theme_id,actor_user_id,action,note)
 values(v_submission,p_theme_id,v_actor,'submitted','Creator submitted theme/version for review.');
 return jsonb_build_object('submission_id',v_submission,'status','pending');
end; $function$;
