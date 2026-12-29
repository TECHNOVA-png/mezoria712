-- Align private object access with the owner/manager-only payment-proof table policy.
create or replace function private.can_read_seller_payment_proof(p_object_name text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1 from public.seller_store_payment_proofs proof
    where proof.object_path=p_object_name
      and (
        proof.submitted_by=(select auth.uid())
        or (select private.is_admin())
        or exists (
          select 1 from public.seller_store_memberships m
          where m.store_id=proof.store_id
            and m.user_id=(select auth.uid())
            and m.is_active=true
            and m.role in ('owner','manager')
        )
      )
  );
$function$;
