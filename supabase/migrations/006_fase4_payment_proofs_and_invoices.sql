-- ============================================================================
-- OerbanStore — Fase 4: Bukti Transfer (WebP Storage), Payment Status,
--               Verifikasi Admin, & Proteksi Expiry Saat Sudah Upload Bukti
-- ============================================================================

-- 1. Add payment verification columns to ordersr
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_status text NOT NULL DEFAULT 'unpaid',
  ADD COLUMN IF NOT EXISTS payment_proof_url text,
  ADD COLUMN IF NOT EXISTS payment_proof_uploaded_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_rejection_reason text;

DO $$ BEGIN
  ALTER TABLE public.orders
    ADD CONSTRAINT orders_payment_status_check
    CHECK (payment_status IN ('unpaid', 'awaiting_verification', 'paid', 'rejected'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Sync existing packed/shipped/completed orders as paid
UPDATE public.orders
SET payment_status = 'paid',
    payment_confirmed_at = COALESCE(payment_confirmed_at, updated_at)
WHERE status IN ('packed', 'shipped', 'completed')
  AND payment_status = 'unpaid';

-- 2. Storage bucket for compressed WebP payment proofs (max 5 MB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'payment-proofs',
  'payment-proofs',
  true,
  5242880,
  ARRAY['image/webp']
)
ON CONFLICT (id) DO UPDATE
  SET public = true,
      file_size_limit = 5242880,
      allowed_mime_types = ARRAY['image/webp'];

DROP POLICY IF EXISTS "Public read payment-proofs" ON storage.objects;
CREATE POLICY "Public read payment-proofs" ON storage.objects
  FOR SELECT USING (bucket_id = 'payment-proofs');

DROP POLICY IF EXISTS "Customer upload own payment-proofs" ON storage.objects;
CREATE POLICY "Customer upload own payment-proofs" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'payment-proofs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Customer update own payment-proofs" ON storage.objects;
CREATE POLICY "Customer update own payment-proofs" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'payment-proofs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 3. Customer RPC: Submit compressed WebP payment proof
CREATE OR REPLACE FUNCTION public.submit_payment_proof(
  p_order_id uuid,
  p_proof_url text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Silakan masuk terlebih dahulu.';
  END IF;

  IF NULLIF(TRIM(p_proof_url), '') IS NULL THEN
    RAISE EXCEPTION 'URL bukti transfer tidak valid.';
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

  IF v_order.status = 'expired' OR (v_order.status = 'pending_payment' AND v_order.payment_status IN ('unpaid', 'rejected') AND v_order.payment_expires_at <= now()) THEN
    RAISE EXCEPTION 'Batas waktu pembayaran 1 jam telah berakhir.';
  END IF;

  IF v_order.payment_status = 'paid' THEN
    RAISE EXCEPTION 'Pesanan ini sudah dikonfirmasi lunas.';
  END IF;

  UPDATE public.orders
  SET payment_proof_url = TRIM(p_proof_url),
      payment_proof_uploaded_at = now(),
      payment_status = 'awaiting_verification',
      payment_rejection_reason = NULL
  WHERE id = v_order.id;

  RETURN jsonb_build_object(
    'paymentStatus', 'awaiting_verification',
    'paymentProofUrl', TRIM(p_proof_url),
    'paymentProofUploadedAt', now()
  );
END;
$$;

-- 4. Admin RPC: Confirm or reject payment proof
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
    UPDATE public.orders
    SET payment_status = 'paid',
        payment_confirmed_at = now(),
        payment_rejection_reason = NULL,
        status = CASE WHEN status IN ('pending_payment', 'expired') THEN 'packed' ELSE status END,
        status_step = CASE WHEN status_step < 1 THEN 1 ELSE status_step END
    WHERE id = v_order.id;

    RETURN jsonb_build_object('paymentStatus', 'paid', 'status', 'packed', 'statusStep', 1);
  ELSE
    UPDATE public.orders
    SET payment_status = 'rejected',
        payment_rejection_reason = COALESCE(NULLIF(TRIM(p_reason), ''), 'Bukti transfer tidak valid atau nominal tidak sesuai.')
    WHERE id = v_order.id;

    RETURN jsonb_build_object('paymentStatus', 'rejected');
  END IF;
END;
$$;

-- 5. Update expire_overdue_order so orders awaiting admin verification do not auto-expire
CREATE OR REPLACE FUNCTION public.expire_overdue_order(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_item record;
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('expired', false, 'reason', 'not_found');
  END IF;

  IF v_order.user_id <> auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF v_order.status = 'pending_payment'
     AND v_order.payment_status IN ('unpaid', 'rejected')
     AND v_order.payment_expires_at <= now() THEN
    UPDATE public.orders
    SET status = 'expired'
    WHERE id = v_order.id;

    FOR v_item IN SELECT product_id, size, quantity FROM public.order_items WHERE order_id = v_order.id
    LOOP
      UPDATE public.product_variants
      SET stock = stock + v_item.quantity
      WHERE product_id = v_item.product_id AND size = v_item.size;

      UPDATE public.products
      SET sold_count = GREATEST(0, sold_count - v_item.quantity)
      WHERE id = v_item.product_id;
    END LOOP;

    RETURN jsonb_build_object('expired', true, 'status', 'expired');
  END IF;

  RETURN jsonb_build_object('expired', v_order.status = 'expired', 'status', v_order.status);
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_payment_proof(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_verify_payment(uuid, boolean, text) TO authenticated;
