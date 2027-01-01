-- Keep refund processing atomic while preserving payout reservations for reconciliation.
CREATE OR REPLACE FUNCTION public.admin_update_refund_request(
  p_refund_id uuid,
  p_next_status text,
  p_admin_note text DEFAULT NULL::text,
  p_refund_reference text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE
  v_admin uuid := auth.uid();
  v_refund public.refund_requests%rowtype;
  v_commission record;
  v_item record;
  v_product public.products%rowtype;
  v_before integer;
  v_reversed integer := 0;
  v_paid integer := 0;
  v_flagged integer := 0;
  v_restocked integer := 0;
  v_ref text := nullif(left(btrim(coalesce(p_refund_reference, '')), 160), '');
  v_rows integer;
  v_is_reserved boolean;
BEGIN
  IF v_admin IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.user_roles WHERE user_id = v_admin AND role = 'admin'
  ) THEN
    RAISE EXCEPTION 'Admin access required';
  END IF;

  SELECT * INTO v_refund
  FROM public.refund_requests
  WHERE id = p_refund_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Refund request not found'; END IF;

  IF p_next_status NOT IN ('under_review', 'approved', 'rejected', 'processed') THEN
    RAISE EXCEPTION 'Invalid refund status';
  END IF;
  IF NOT (
    (v_refund.status = 'requested' AND p_next_status IN ('under_review', 'approved', 'rejected'))
    OR (v_refund.status = 'under_review' AND p_next_status IN ('approved', 'rejected'))
    OR (v_refund.status = 'approved' AND p_next_status = 'processed')
  ) THEN
    RAISE EXCEPTION 'Invalid refund status transition';
  END IF;
  IF p_next_status = 'processed' AND v_ref IS NULL THEN
    RAISE EXCEPTION 'Enter the external bank or payment-provider refund reference first';
  END IF;

  IF p_next_status = 'processed' THEN
    UPDATE public.orders
    SET status = 'refunded',
        updated_at = now(),
        metadata = metadata || jsonb_build_object(
          'refund_processed_at', now(),
          'refund_reference', v_ref
        )
    WHERE id = v_refund.order_id
      AND status IN ('paid', 'processing', 'fulfilled');
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows <> 1 THEN
      RAISE EXCEPTION 'Order is no longer eligible for refund processing; refresh and review';
    END IF;

    UPDATE public.payments
    SET status = 'refunded',
        raw_event = raw_event || jsonb_build_object(
          'refund_reference', v_ref,
          'refunded_at', now(),
          'recorded_by', v_admin
        )
    WHERE order_id = v_refund.order_id AND status = 'approved';
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows <> 1 THEN
      RAISE EXCEPTION 'Approved payment record not found; refund processing rolled back';
    END IF;

    FOR v_item IN
      SELECT oi.product_id, sum(oi.quantity)::integer AS quantity
      FROM public.order_items oi
      JOIN public.products pr ON pr.id = oi.product_id
      WHERE oi.order_id = v_refund.order_id
        AND pr.product_type = 'physical'
        AND pr.track_inventory = true
      GROUP BY oi.product_id
    LOOP
      IF EXISTS (
        SELECT 1 FROM public.inventory_movements
        WHERE order_id = v_refund.order_id
          AND product_id = v_item.product_id
          AND reason = 'sale'
      ) AND NOT EXISTS (
        SELECT 1 FROM public.inventory_movements
        WHERE order_id = v_refund.order_id
          AND product_id = v_item.product_id
          AND reason = 'return'
      ) THEN
        SELECT * INTO v_product
        FROM public.products
        WHERE id = v_item.product_id
        FOR UPDATE;
        v_before := v_product.stock_quantity;
        UPDATE public.products
        SET stock_quantity = v_before + v_item.quantity, updated_at = now()
        WHERE id = v_item.product_id;
        INSERT INTO public.inventory_movements(
          product_id, quantity_change, previous_quantity, new_quantity,
          reason, note, order_id, changed_by
        ) VALUES (
          v_item.product_id, v_item.quantity, v_before, v_before + v_item.quantity,
          'return', 'Automatic stock restoration after verified full refund',
          v_refund.order_id, v_admin
        );
        v_restocked := v_restocked + 1;
      END IF;
    END LOOP;

    FOR v_commission IN
      SELECT c.id, c.status, c.conversion_id
      FROM public.affiliate_commissions c
      JOIN public.affiliate_conversions cv ON cv.id = c.conversion_id
      WHERE cv.order_id = v_refund.order_id
      FOR UPDATE OF c
    LOOP
      SELECT EXISTS (
        SELECT 1
        FROM public.affiliate_payout_commissions pc
        JOIN public.affiliate_payouts p ON p.id = pc.payout_id
        WHERE pc.commission_id = v_commission.id
          AND p.status IN ('requested', 'approved', 'paid')
      ) INTO v_is_reserved;

      IF v_commission.status IN ('pending', 'approved') AND NOT v_is_reserved THEN
        UPDATE public.affiliate_commissions
        SET status = 'reversed',
            reversal_required = false,
            reversal_reason = 'Verified full order refund: ' || left(v_ref, 120),
            reversal_detected_at = coalesce(reversal_detected_at, now()),
            partner_visible_reason = 'This commission was reversed because the customer received a verified full refund.'
        WHERE id = v_commission.id
          AND status IN ('pending', 'approved');
        v_reversed := v_reversed + 1;
      ELSIF v_commission.status IN ('pending', 'approved', 'paid') THEN
        UPDATE public.affiliate_commissions
        SET reversal_required = true,
            reversal_reason = 'Verified full order refund: ' || left(v_ref, 120),
            reversal_detected_at = coalesce(reversal_detected_at, now()),
            partner_visible_reason = 'A verified order refund requires administrator payout reconciliation. Contact MÉZORIA support.'
        WHERE id = v_commission.id;
        v_flagged := v_flagged + 1;
        IF v_commission.status = 'paid' THEN
          v_paid := v_paid + 1;
        END IF;
      END IF;

      UPDATE public.affiliate_conversions
      SET status = 'reversed'
      WHERE id = v_commission.conversion_id
        AND status IS DISTINCT FROM 'reversed';
    END LOOP;
  END IF;

  UPDATE public.refund_requests
  SET status = p_next_status,
      admin_note = left(coalesce(p_admin_note, ''), 1000),
      reviewed_by = v_admin,
      reviewed_at = now(),
      refund_reference = CASE WHEN p_next_status = 'processed' THEN v_ref ELSE refund_reference END,
      processed_at = CASE WHEN p_next_status = 'processed' THEN now() ELSE processed_at END,
      updated_at = now()
  WHERE id = p_refund_id;

  INSERT INTO public.user_notifications(user_id, notification_type, title, body, metadata)
  VALUES (
    v_refund.user_id,
    'refund_update',
    'Refund request updated',
    CASE p_next_status
      WHEN 'under_review' THEN 'Your refund request is being reviewed.'
      WHEN 'approved' THEN 'Your refund request has been approved and is awaiting refund processing.'
      WHEN 'rejected' THEN 'Your refund request was not approved. Check the admin note or contact support.'
      ELSE 'Your refund has been recorded as processed.'
    END,
    jsonb_build_object(
      'refund_request_id', p_refund_id,
      'order_id', v_refund.order_id,
      'status', p_next_status
    )
  );

  RETURN jsonb_build_object(
    'success', true,
    'refund_request_id', p_refund_id,
    'status', p_next_status,
    'commissions_reversed', v_reversed,
    'commissions_flagged_for_reconciliation', v_flagged,
    'already_paid_commissions_flagged', v_paid,
    'products_restocked', v_restocked
  );
END
$function$;
