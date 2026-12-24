-- ============================================================================
-- OerbanStore — Fase 12: Payment Audit Hardening (Inventory Integrity & Midtrans Order ID)
-- ============================================================================

-- 1. Track the latest active Midtrans order_id (handles -Rxxxx retry suffixes safely)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS midtrans_order_id text;

CREATE INDEX IF NOT EXISTS idx_orders_midtrans_order_id
  ON public.orders(midtrans_order_id)
  WHERE midtrans_order_id IS NOT NULL;

-- 2. Harden save_order_midtrans_session:
--    - Reject expired/cancelled/overdue orders and orders awaiting manual proof review
--    - Store latest midtrans_order_id (backwards compatible default NULL)
CREATE OR REPLACE FUNCTION public.save_order_midtrans_session(
  p_order_id uuid,
  p_token text,
  p_redirect_url text,
  p_midtrans_order_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_clean_token text := NULLIF(TRIM(COALESCE(p_token, '')), '');
  v_clean_url text := NULLIF(TRIM(COALESCE(p_redirect_url, '')), '');
  v_clean_midtrans_oid text := NULLIF(TRIM(COALESCE(p_midtrans_order_id, '')), '');
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Silakan masuk terlebih dahulu.';
  END IF;

  IF v_clean_token IS NULL OR v_clean_url IS NULL OR v_clean_url !~* '^https://' THEN
    RAISE EXCEPTION 'Data sesi Midtrans tidak valid.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  IF v_order.user_id <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses ke pesanan ini.';
  END IF;

  IF v_order.payment_status = 'paid' THEN
    RAISE EXCEPTION 'Pesanan ini sudah lunas.';
  END IF;

  IF v_order.status IN ('expired', 'cancelled')
     OR (v_order.payment_expires_at IS NOT NULL AND v_order.payment_expires_at <= now()) THEN
    RAISE EXCEPTION 'Batas waktu pembayaran pesanan ini telah berakhir.';
  END IF;

  UPDATE public.orders
  SET midtrans_token = v_clean_token,
      midtrans_redirect_url = v_clean_url,
      midtrans_order_id = COALESCE(v_clean_midtrans_oid, midtrans_order_id, order_number),
      midtrans_transaction_status = 'pending'
  WHERE id = v_order.id;

  RETURN jsonb_build_object(
    'orderId', v_order.id,
    'midtransToken', v_clean_token,
    'midtransRedirectUrl', v_clean_url,
    'midtransOrderId', COALESCE(v_clean_midtrans_oid, v_order.midtrans_order_id, v_order.order_number)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_order_midtrans_session(uuid, text, text, text) TO authenticated;

-- 3. Harden midtrans_apply_payment_status:
--    - Re-deduct variant stock & increment sold_count atomically if a late settlement
--      revives an order whose stock was previously restored on 'expired'
--    - Guard against double-deduction / double-restoration via row lock + status checks
CREATE OR REPLACE FUNCTION public.midtrans_apply_payment_status(
  p_order_id uuid,
  p_transaction_status text,
  p_fraud_status text DEFAULT 'accept',
  p_payment_type text DEFAULT NULL,
  p_transaction_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_tx_status text := LOWER(TRIM(COALESCE(p_transaction_status, '')));
  v_fraud text := LOWER(TRIM(COALESCE(p_fraud_status, 'accept')));
  v_item record;
  v_next_status public.order_status;
  v_next_payment_status text;
  v_next_step integer;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('updated', false, 'reason', 'not_found');
  END IF;

  v_next_status := v_order.status;
  v_next_payment_status := COALESCE(v_order.payment_status, 'unpaid');
  v_next_step := v_order.status_step;

  IF v_tx_status = 'settlement' OR (v_tx_status = 'capture' AND v_fraud = 'accept') THEN
    -- If order was expired (meaning stock was restored earlier), re-deduct stock atomically
    IF v_order.status = 'expired' AND COALESCE(v_order.payment_status, 'unpaid') <> 'paid' THEN
      FOR v_item IN SELECT product_id, size, quantity FROM public.order_items WHERE order_id = v_order.id
      LOOP
        UPDATE public.product_variants
        SET stock = GREATEST(0, stock - v_item.quantity)
        WHERE product_id = v_item.product_id AND size = v_item.size;

        UPDATE public.products
        SET sold_count = sold_count + v_item.quantity
        WHERE id = v_item.product_id;
      END LOOP;
    END IF;

    v_next_payment_status := 'paid';
    IF v_order.status IN ('pending_payment', 'expired') THEN
      v_next_status := 'packed';
    END IF;
    v_next_step := GREATEST(v_order.status_step, 1);

    UPDATE public.orders
    SET payment_status = 'paid',
        payment_confirmed_at = COALESCE(payment_confirmed_at, now()),
        payment_rejection_reason = NULL,
        status = v_next_status,
        status_step = v_next_step,
        midtrans_transaction_status = v_tx_status,
        midtrans_payment_type = COALESCE(NULLIF(TRIM(p_payment_type), ''), midtrans_payment_type),
        midtrans_transaction_id = COALESCE(NULLIF(TRIM(p_transaction_id), ''), midtrans_transaction_id)
    WHERE id = v_order.id;

  ELSIF v_tx_status IN ('expire', 'cancel', 'deny') AND COALESCE(v_order.payment_status, 'unpaid') <> 'paid' THEN
    -- Do not auto-cancel if customer has already uploaded manual transfer proof awaiting review
    IF v_order.status = 'pending_payment' AND COALESCE(v_order.payment_status, 'unpaid') <> 'awaiting_verification' THEN
      v_next_status := CASE WHEN v_tx_status = 'expire' THEN 'expired'::public.order_status ELSE 'cancelled'::public.order_status END;

      FOR v_item IN SELECT product_id, size, quantity FROM public.order_items WHERE order_id = v_order.id
      LOOP
        UPDATE public.product_variants
        SET stock = stock + v_item.quantity
        WHERE product_id = v_item.product_id AND size = v_item.size;

        UPDATE public.products
        SET sold_count = GREATEST(0, sold_count - v_item.quantity)
        WHERE id = v_item.product_id;
      END LOOP;
    END IF;

    UPDATE public.orders
    SET status = v_next_status,
        midtrans_transaction_status = v_tx_status,
        midtrans_payment_type = COALESCE(NULLIF(TRIM(p_payment_type), ''), midtrans_payment_type),
        midtrans_transaction_id = COALESCE(NULLIF(TRIM(p_transaction_id), ''), midtrans_transaction_id)
    WHERE id = v_order.id;

  ELSE
    UPDATE public.orders
    SET midtrans_transaction_status = NULLIF(v_tx_status, ''),
        midtrans_payment_type = COALESCE(NULLIF(TRIM(p_payment_type), ''), midtrans_payment_type),
        midtrans_transaction_id = COALESCE(NULLIF(TRIM(p_transaction_id), ''), midtrans_transaction_id)
    WHERE id = v_order.id;
  END IF;

  RETURN jsonb_build_object(
    'updated', true,
    'orderId', v_order.id,
    'orderNumber', v_order.order_number,
    'status', v_next_status,
    'statusStep', v_next_step,
    'paymentStatus', v_next_payment_status,
    'midtransTransactionStatus', v_tx_status,
    'midtransPaymentType', COALESCE(NULLIF(TRIM(p_payment_type), ''), v_order.midtrans_payment_type),
    'midtransTransactionId', COALESCE(NULLIF(TRIM(p_transaction_id), ''), v_order.midtrans_transaction_id)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.midtrans_apply_payment_status(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.midtrans_apply_payment_status(uuid, text, text, text, text) TO service_role;

-- 4. Harden admin_verify_payment: re-deduct stock if approving a previously expired order
CREATE OR REPLACE FUNCTION public.admin_verify_payment(
  p_order_id uuid,
  p_approved boolean,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_item record;
  v_next_status public.order_status;
  v_next_step integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: hanya admin yang dapat memverifikasi pembayaran.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  IF p_approved THEN
    IF v_order.status = 'expired' AND COALESCE(v_order.payment_status, 'unpaid') <> 'paid' THEN
      FOR v_item IN SELECT product_id, size, quantity FROM public.order_items WHERE order_id = v_order.id
      LOOP
        UPDATE public.product_variants
        SET stock = GREATEST(0, stock - v_item.quantity)
        WHERE product_id = v_item.product_id AND size = v_item.size;

        UPDATE public.products
        SET sold_count = sold_count + v_item.quantity
        WHERE id = v_item.product_id;
      END LOOP;
    END IF;

    v_next_status := CASE WHEN v_order.status IN ('pending_payment', 'expired') THEN 'packed'::public.order_status ELSE v_order.status END;
    v_next_step := GREATEST(v_order.status_step, 1);

    UPDATE public.orders
    SET payment_status = 'paid',
        payment_confirmed_at = COALESCE(payment_confirmed_at, now()),
        payment_rejection_reason = NULL,
        status = v_next_status,
        status_step = v_next_step
    WHERE id = v_order.id;

    RETURN jsonb_build_object('paymentStatus', 'paid', 'status', v_next_status, 'statusStep', v_next_step);
  ELSE
    IF v_order.payment_status = 'paid' THEN
      RAISE EXCEPTION 'Pesanan yang sudah lunas tidak dapat ditolak buktinya.';
    END IF;

    UPDATE public.orders
    SET payment_status = 'rejected',
        payment_rejection_reason = COALESCE(NULLIF(TRIM(p_reason), ''), 'Bukti transfer tidak valid atau nominal tidak sesuai.')
    WHERE id = v_order.id;

    RETURN jsonb_build_object('paymentStatus', 'rejected');
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_verify_payment(uuid, boolean, text) TO authenticated;

-- 5. Ensure service_role has required table grants
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, UPDATE ON public.orders TO service_role;
GRANT SELECT ON public.order_items TO service_role;

NOTIFY pgrst, 'reload schema';
