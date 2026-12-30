-- Public checkout needs only enabled payment-method names, never payment destinations or instructions.
create or replace function public.get_public_checkout_payment_methods()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $function$
  select jsonb_build_object(
    'pk', coalesce((
      select jsonb_agg(method order by method_order)
      from (
        values
          (1,'jazzcash',lower(coalesce(pay->>'jazzcash_enabled','false'))='true' and length(btrim(coalesce(pay->>'jazzcash',''))) > 0),
          (2,'easypaisa',lower(coalesce(pay->>'easypaisa_enabled','false'))='true' and length(btrim(coalesce(pay->>'easypaisa',''))) > 0),
          (3,'bank_transfer',lower(coalesce(pay->>'bank_enabled','false'))='true' and length(btrim(coalesce(pay->>'bank_instructions',''))) > 0)
      ) as methods(method_order,method,enabled)
      where enabled
    ),'[]'::jsonb),
    'international', coalesce((
      select jsonb_agg(method order by method_order)
      from (
        values
          (1,'payoneer',lower(coalesce(pay->>'payoneer_enabled','false'))='true' and length(btrim(coalesce(pay->>'payoneer_instructions',''))) > 0)
      ) as methods(method_order,method,enabled)
      where enabled
    ),'[]'::jsonb)
  )
  from (
    select coalesce((
      select ss.value from public.site_settings ss
      where ss.key = 'payment_settings'
      limit 1
    ),'{}'::jsonb) as pay
  ) config;
$function$;

revoke all on function public.get_public_checkout_payment_methods() from public,anon;
grant execute on function public.get_public_checkout_payment_methods() to anon,authenticated;
