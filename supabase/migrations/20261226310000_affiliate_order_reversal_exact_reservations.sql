-- Reconcile order refund/cancellation against the exact commission reservation.
-- A payout for the same partner/currency must never flag an unrelated commission.
create or replace function public.reverse_affiliate_commissions_for_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reason text;
begin
  if new.status not in ('cancelled','refunded') or old.status is not distinct from new.status then
    return new;
  end if;

  v_reason := case when new.status = 'refunded'
    then 'The referred order was refunded. The associated commission was automatically reversed or flagged for payout reconciliation.'
    else 'The referred order was cancelled. The associated commission was automatically reversed or flagged for payout reconciliation.' end;

  update public.affiliate_conversions
    set reversed_at = coalesce(reversed_at, now()),
        reversal_reason = coalesce(reversal_reason, v_reason)
  where order_id = new.id and reversed_at is null;

  update public.affiliate_commissions c
    set status = case
          when c.status in ('pending','approved')
            and not exists (
              select 1
              from public.affiliate_payout_commissions pc
              join public.affiliate_payouts p on p.id = pc.payout_id
              where pc.commission_id = c.id
                and p.status in ('requested','approved','paid')
            )
          then 'reversed'
          else c.status
        end,
        reversal_required = case
          when c.status in ('pending','approved')
            and exists (
              select 1
              from public.affiliate_payout_commissions pc
              join public.affiliate_payouts p on p.id = pc.payout_id
              where pc.commission_id = c.id
                and p.status in ('requested','approved','paid')
            )
          then true
          when c.status = 'paid' then true
          else c.reversal_required
        end,
        reversal_reason = v_reason,
        reversal_detected_at = coalesce(c.reversal_detected_at, now()),
        partner_visible_reason = case
          when c.status in ('pending','approved')
            then v_reason
          when c.status = 'paid' or c.reversal_required
            then 'Order refund/cancellation requires administrator payout reconciliation. Please contact MÉZORIA support.'
          else c.partner_visible_reason
        end
  where c.conversion_id in (
    select ac.id from public.affiliate_conversions ac where ac.order_id = new.id
  )
    and c.status in ('pending','approved','paid');

  return new;
end;
$$;

revoke all on function public.reverse_affiliate_commissions_for_order() from public, anon, authenticated;
