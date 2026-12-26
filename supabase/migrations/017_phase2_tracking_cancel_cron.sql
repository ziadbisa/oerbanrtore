-- ============================================================================
-- OerbanStore — Fase 15 (Phase 2 Operations):
-- Shipping Tracking (Courier + AWB), Customer Self-Cancel, Safe Guest Tracking & Cron
-- ============================================================================

-- 1. Add shipping courier & tracking number columns to public.orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS courier_name text,
  ADD COLUMN IF NOT EXISTS tracking_number text,
  ADD COLUMN IF NOT EXISTS shipped_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_orders_tracking_number
  ON public.orders(tracking_number)
  WHERE tracking_number IS NOT NULL;

-- 2. Admin RPC: Save courier + tracking number (AWB) and optionally advance to 'shipped'
CREATE OR REPLACE FUNCTION public.admin_update_shipping_tracking(
  p_order_id uuid,
  p_courier_name text,
  p_tracking_number text,
  p_mark_shipped boolean DEFAULT true
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_courier text := NULLIF(TRIM(COALESCE(p_courier_name, '')), '');
  v_tracking text := NULLIF(TRIM(COALESCE(p_tracking_number, '')), '');
  v_next_status public.order_status;
  v_next_step integer;
  v_shipped_at timestamptz;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: hanya admin yang dapat memperbarui nomor resi pengiriman.';
  END IF;

  IF v_courier IS NULL OR length(v_courier) > 60 THEN
    RAISE EXCEPTION 'Nama kurir wajib diisi (maksimal 60 karakter).';
  END IF;

  IF v_tracking IS NULL OR length(v_tracking) > 80 THEN
    RAISE EXCEPTION 'Nomor resi pengiriman wajib diisi (maksimal 80 karakter).';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  IF v_order.status IN ('cancelled', 'expired') THEN
    RAISE EXCEPTION 'Pesanan yang dibatalkan atau kedaluwarsa tidak dapat diberi resi pengiriman.';
  END IF;

  IF p_mark_shipped AND COALESCE(v_order.payment_status, 'unpaid') <> 'paid' THEN
    RAISE EXCEPTION 'Pesanan belum berstatus Lunas. Konfirmasi pembayaran terlebih dahulu sebelum menandai dikirim.';
  END IF;

  v_next_status := v_order.status;
  v_next_step := v_order.status_step;
  v_shipped_at := COALESCE(v_order.shipped_at, now());

  IF p_mark_shipped AND v_order.status IN ('pending_payment', 'packed') THEN
    v_next_status := 'shipped';
    v_next_step := GREATEST(v_order.status_step, 2);
  END IF;

  UPDATE public.orders
  SET courier_name = v_courier,
      tracking_number = v_tracking,
      shipped_at = v_shipped_at,
      status = v_next_status,
      status_step = v_next_step
  WHERE id = v_order.id;

  RETURN jsonb_build_object(
    'orderId', v_order.id,
    'courierName', v_courier,
    'trackingNumber', v_tracking,
    'shippedAt', v_shipped_at,
    'status', v_next_status,
    'statusStep', v_next_step
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_update_shipping_tracking(uuid, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_shipping_tracking(uuid, text, text, boolean) TO authenticated;

-- 3. Customer RPC: Self-cancel unpaid pending_payment order and restore stock atomically
CREATE OR REPLACE FUNCTION public.customer_cancel_order(
  p_order_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order public.orders%ROWTYPE;
  v_item record;
  v_reason text := COALESCE(
    NULLIF(TRIM(COALESCE(p_reason, '')), ''),
    'Dibatalkan oleh pelanggan sebelum pembayaran.'
  );
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Silakan masuk terlebih dahulu.';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pesanan tidak ditemukan.';
  END IF;

  IF v_order.user_id IS DISTINCT FROM v_uid THEN
    RAISE EXCEPTION 'Anda tidak memiliki akses untuk membatalkan pesanan ini.';
  END IF;

  IF v_order.status <> 'pending_payment'
     OR COALESCE(v_order.payment_status, 'unpaid') NOT IN ('unpaid', 'rejected') THEN
    RAISE EXCEPTION 'Pesanan tidak dapat dibatalkan karena sudah dibayar, sedang diverifikasi, atau sudah ditutup.';
  END IF;

  UPDATE public.orders
  SET status = 'cancelled',
      status_step = 0,
      payment_rejection_reason = left(v_reason, 240)
  WHERE id = v_order.id;

  FOR v_item IN
    SELECT product_id, size, quantity
    FROM public.order_items
    WHERE order_id = v_order.id
    ORDER BY product_id, size
  LOOP
    UPDATE public.product_variants
    SET stock = stock + v_item.quantity
    WHERE product_id = v_item.product_id AND size = v_item.size;

    UPDATE public.products
    SET sold_count = GREATEST(0, sold_count - v_item.quantity)
    WHERE id = v_item.product_id;
  END LOOP;

  RETURN jsonb_build_object(
    'cancelled', true,
    'orderId', v_order.id,
    'status', 'cancelled',
    'statusStep', 0
  );
END;
$$;

REVOKE ALL ON FUNCTION public.customer_cancel_order(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.customer_cancel_order(uuid, text) TO authenticated;

-- 4. Safe Guest Tracking RPC: Requires order_number + last 4 digits of buyer phone; strips PII
CREATE OR REPLACE FUNCTION public.track_order_public(
  p_order_number text,
  p_phone_last4 text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order_num text := UPPER(TRIM(COALESCE(p_order_number, '')));
  v_last4 text := regexp_replace(COALESCE(p_phone_last4, ''), '\D', '', 'g');
  v_order public.orders%ROWTYPE;
  v_order_last4 text;
  v_masked_name text;
  v_items jsonb;
BEGIN
  IF v_order_num = '' OR length(v_last4) <> 4 THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE order_number = v_order_num
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  v_order_last4 := RIGHT(regexp_replace(COALESCE(v_order.phone, ''), '\D', '', 'g'), 4);
  IF v_order_last4 <> v_last4 THEN
    RETURN NULL;
  END IF;

  v_masked_name := CASE
    WHEN length(TRIM(v_order.customer_name)) <= 2 THEN '***'
    ELSE left(TRIM(v_order.customer_name), 2) || repeat('*', LEAST(6, length(TRIM(v_order.customer_name)) - 2))
  END;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'productId', product_id,
        'name', product_name,
        'size', size,
        'variantColor', variant_color,
        'quantity', quantity
      )
    ),
    '[]'::jsonb
  ) INTO v_items
  FROM public.order_items
  WHERE order_id = v_order.id;

  RETURN jsonb_build_object(
    'orderNumber', v_order.order_number,
    'createdAt', to_char(v_order.created_at AT TIME ZONE 'Asia/Jakarta', 'DD Mon YYYY, HH24:MI'),
    'paymentExpiresAt', v_order.payment_expires_at,
    'customerName', v_masked_name,
    'city', v_order.city,
    'shippingMethod', v_order.shipping_method,
    'courierName', v_order.courier_name,
    'trackingNumber', v_order.tracking_number,
    'shippedAt', v_order.shipped_at,
    'totalAmount', v_order.total_amount,
    'status', v_order.status,
    'statusStep', v_order.status_step,
    'paymentStatus', COALESCE(v_order.payment_status, 'unpaid'),
    'items', v_items
  );
END;
$$;

REVOKE ALL ON FUNCTION public.track_order_public(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.track_order_public(text, text) TO anon, authenticated;

-- 5. Optional pg_cron auto-sweep every 5 minutes (safe no-op if pg_cron extension is disabled)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF NOT EXISTS (
      SELECT 1 FROM cron.job WHERE jobname = 'oerbanstore_expire_overdue_orders'
    ) THEN
      PERFORM cron.schedule(
        'oerbanstore_expire_overdue_orders',
        '*/5 * * * *',
        'SELECT public.expire_all_overdue_orders();'
      );
    END IF;
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    -- Ignore if cron schema privileges are unavailable on this Supabase tier
    NULL;
END;
$$;

NOTIFY pgrst, 'reload schema';
