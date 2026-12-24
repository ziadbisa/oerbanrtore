-- ============================================================================
-- OerbanStore — Fase 11: Midtrans Snap Integration & Atomic Webhook RPC
-- ============================================================================

-- 1. Store Midtrans Snap session & transaction metadata on orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS midtrans_token text,
  ADD COLUMN IF NOT EXISTS midtrans_redirect_url text,
  ADD COLUMN IF NOT EXISTS midtrans_transaction_status text,
  ADD COLUMN IF NOT EXISTS midtrans_payment_type text,
  ADD COLUMN IF NOT EXISTS midtrans_transaction_id text;

CREATE INDEX IF NOT EXISTS idx_orders_midtrans_tx_id
  ON public.orders(midtrans_transaction_id)
  WHERE midtrans_transaction_id IS NOT NULL;

-- 2. Authenticated RPC to save Snap token/redirect_url for the order owner ONLY
--    (Cannot modify payment_status or order status.)
CREATE OR REPLACE FUNCTION public.save_order_midtrans_session(
  p_order_id uuid,
  p_token text,
  p_redirect_url text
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

  UPDATE public.orders
  SET midtrans_token = v_clean_token,
      midtrans_redirect_url = v_clean_url,
      midtrans_transaction_status = COALESCE(midtrans_transaction_status, 'pending')
  WHERE id = v_order.id;

  RETURN jsonb_build_object(
    'orderId', v_order.id,
    'midtransToken', v_clean_token,
    'midtransRedirectUrl', v_clean_url
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_order_midtrans_session(uuid, text, text) TO authenticated;

-- 3. Service-role-only RPC for atomic Midtrans webhook / server status sync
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
    IF v_order.status = 'pending_payment' THEN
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
    'midtransTransactionStatus', v_tx_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.midtrans_apply_payment_status(uuid, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.midtrans_apply_payment_status(uuid, text, text, text, text) TO service_role;

-- 4. Ensure service_role has table privileges for webhook & status-sync lookups
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, UPDATE ON public.orders TO service_role;
GRANT SELECT ON public.order_items TO service_role;

NOTIFY pgrst, 'reload schema';
