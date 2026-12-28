import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  FlaskConical,
  Landmark,
  Loader2,
  QrCode,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { PAYMENT_DESTINATIONS } from '../data/paymentAccounts';
import { useStore } from '../context/StoreContext';
import {
  createMidtransSession,
  extractPaymentInstructionsFromSnapCallback,
  getMidtransSandboxSimulatorMeta,
  loadMidtransSnapScript,
  syncMidtransStatus,
  type MidtransPaymentInstructions,
} from '../services/midtransClient';
import { usePaymentProofUrl } from '../hooks/usePaymentProofUrl';
import { submitPaymentProofRpc } from '../services/supabaseApi';
import { OrderReceipt } from '../types';
import { formatIDR } from '../utils/formatters';
import { MAX_IMAGE_BYTES, uploadPaymentProofWebpImage } from '../utils/imageUpload';
import { sanitizeSafeAssetUrl } from '../utils/security';

interface PaymentProofPanelProps {
  order: OrderReceipt;
  userId?: string;
  autoPay?: boolean;
  onAutoPayConsumed?: () => void;
  onProofSubmitted: (updated: Partial<OrderReceipt>) => void;
  onOpenInvoice: () => void;
}

export function PaymentProofPanel({
  order,
  userId,
  autoPay = false,
  onAutoPayConsumed,
  onProofSubmitted,
  onOpenInvoice,
}: PaymentProofPanelProps) {
  const { storeSettings } = useStore();
  const isGatewayActive = Boolean(storeSettings.orders.paymentGatewayEnabled);
  const gatewayStatusNote = storeSettings.orders.paymentGatewayNote;
  const manualQrisImageUrl = sanitizeSafeAssetUrl(storeSettings.orders.manualQrisImageUrl);
  const hasExistingMidtransSession = Boolean(
    order.midtransOrderId || order.midtransToken || order.midtransTransactionId
  );
  const autoPayTriggeredRef = useRef<string | null>(null);
  const initialSyncTriggeredRef = useRef<string | null>(null);
  const snapEmbedContainerRef = useRef<HTMLDivElement>(null);
  const snapEmbedElementId = 'midtrans-snap-embed-container';
  const [copiedKey, setCopiedKey] = useState<
    'account' | 'code' | 'amount' | 'va' | 'biller' | 'billKey' | 'qrisUrl' | null
  >(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadStats, setUploadStats] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [midtransBusy, setMidtransBusy] = useState(false);
  const [syncingStatus, setSyncingStatus] = useState(false);
  const [midtransNotice, setMidtransNotice] = useState<string | null>(null);
  const [midtransRedirectUrl, setMidtransRedirectUrl] = useState<string | null>(
    sanitizeSafeAssetUrl(order.midtransRedirectUrl)
  );
  const [midtransIsProduction, setMidtransIsProduction] = useState<boolean | null>(() => {
    const raw = (order.midtransRedirectUrl || '').trim();
    if (/^https:\/\/app\.sandbox\.midtrans\.com\//i.test(raw)) return false;
    if (/^https:\/\/app\.midtrans\.com\//i.test(raw)) return true;
    return null;
  });
  const [paymentDetails, setPaymentDetails] = useState<MidtransPaymentInstructions | null>(null);
  const [activeEmbedSession, setActiveEmbedSession] = useState<{
    token: string;
    isProduction: boolean;
    nonce: number;
  } | null>(null);

  // Keep panel state clean when navigating between different orders
  useEffect(() => {
    try {
      window.snap?.hide?.();
    } catch {
      // ignore if Snap was not active
    }
    setActiveEmbedSession(null);
    setPaymentDetails(null);
    setMidtransRedirectUrl(sanitizeSafeAssetUrl(order.midtransRedirectUrl));
    const raw = (order.midtransRedirectUrl || '').trim();
    setMidtransIsProduction(
      /^https:\/\/app\.sandbox\.midtrans\.com\//i.test(raw)
        ? false
        : /^https:\/\/app\.midtrans\.com\//i.test(raw)
          ? true
          : null
    );
    setSelectedFile(null);
    setUploadStats(null);
    setError(null);
    setMidtransNotice(null);
  }, [order.orderNumber, order.midtransRedirectUrl]);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(selectedFile);
    setPreviewUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  const destination = PAYMENT_DESTINATIONS[order.paymentMethod];
  const isPaid = order.paymentStatus === 'paid';
  const isAwaiting = order.paymentStatus === 'awaiting_verification';
  const isRejected = order.paymentStatus === 'rejected';
  const isTimeExpired = Boolean(
    order.status === 'pending_payment' &&
      !isAwaiting &&
      order.paymentExpiresAt &&
      new Date(order.paymentExpiresAt).getTime() <= Date.now()
  );
  const isExpired = order.status === 'expired' || order.status === 'cancelled' || isTimeExpired;
  const isPaidViaMidtrans = Boolean(
    isPaid &&
      (order.midtransTransactionId ||
        order.midtransPaymentType ||
        order.midtransTransactionStatus === 'settlement' ||
        order.midtransTransactionStatus === 'capture')
  );
  const safeProofUrl = usePaymentProofUrl(order.paymentProofUrl);

  const handleCopy = (
    value: string,
    key: 'account' | 'code' | 'amount' | 'va' | 'biller' | 'billKey' | 'qrisUrl'
  ) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleSelectProofFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setError('File harus berupa gambar (JPG, PNG, WebP, dll.).');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(2);
      setError(`Ukuran file ${sizeMb} MB melebihi batas maksimal 5 MB.`);
      return;
    }

    setError(null);
    setUploadStats(null);
    setSelectedFile(file);
  };

  const handleSubmitSelectedProof = async () => {
    if (!selectedFile) return;
    if (!userId || !order.id) {
      setError('Masuk dengan akun Anda terlebih dahulu untuk mengirim bukti transfer.');
      return;
    }

    setError(null);
    setUploadStats(null);
    setUploading(true);
    try {
      const uploaded = await uploadPaymentProofWebpImage(selectedFile, userId, order.orderNumber);
      const result = await submitPaymentProofRpc(order.id, uploaded.publicUrl);
      const beforeKb = (uploaded.originalBytes / 1024).toFixed(0);
      const afterKb = (uploaded.compressedBytes / 1024).toFixed(0);
      setUploadStats(`Bukti terkompresi ke WebP: ${beforeKb} KB -> ${afterKb} KB`);
      setSelectedFile(null);
      onProofSubmitted({
        paymentStatus: result.paymentStatus,
        paymentProofUrl: result.paymentProofUrl,
        paymentProofUploadedAt: result.paymentProofUploadedAt,
        paymentRejectionReason: undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim bukti transfer.');
    } finally {
      setUploading(false);
    }
  };

  const handleSyncMidtrans = useCallback(
    async (silentPendingNotice = false, silentError = false) => {
      if (!silentError) setError(null);
      setSyncingStatus(true);
      try {
        const syncRes = await syncMidtransStatus(order.orderNumber);
        if (typeof syncRes.isProduction === 'boolean') {
          setMidtransIsProduction(syncRes.isProduction);
        }
        if (syncRes.paymentDetails) {
          setPaymentDetails(syncRes.paymentDetails);
        }
        if (syncRes.result) {
          onProofSubmitted({
            paymentStatus: syncRes.result.paymentStatus ?? order.paymentStatus,
            status: syncRes.result.status ?? order.status,
            statusStep: syncRes.result.statusStep ?? order.statusStep,
            midtransTransactionStatus:
              syncRes.result.midtransTransactionStatus ?? syncRes.transactionStatus,
            midtransPaymentType: syncRes.result.midtransPaymentType ?? syncRes.paymentType,
            midtransTransactionId: syncRes.result.midtransTransactionId ?? syncRes.transactionId,
          });
        }
        if (syncRes.outcome === 'paid') {
          try {
            window.snap?.hide?.();
          } catch {
            // ignore
          }
          setActiveEmbedSession(null);
          setMidtransNotice('Pembayaran terkonfirmasi LUNAS secara otomatis oleh Midtrans.');
        } else if (syncRes.outcome === 'refunded') {
          setMidtransNotice('Transaksi Midtrans berstatus refund / pengembalian dana.');
        } else if (syncRes.outcome === 'expired' || syncRes.outcome === 'cancelled') {
          setActiveEmbedSession(null);
          setMidtransNotice('Transaksi Midtrans telah kedaluwarsa atau dibatalkan.');
        } else if (!silentPendingNotice) {
          setMidtransNotice(
            syncRes.message ||
              'Pembayaran masih berstatus pending di Midtrans. Status akan otomatis diperbarui begitu pembayaran diterima.'
          );
        }
      } catch (err) {
        if (!silentError) {
          setError(err instanceof Error ? err.message : 'Gagal memeriksa status Midtrans.');
        }
      } finally {
        setSyncingStatus(false);
      }
    },
    [onProofSubmitted, order.orderNumber, order.paymentStatus, order.status, order.statusStep]
  );

  const handleCloseEmbed = useCallback(() => {
    try {
      window.snap?.hide?.();
    } catch {
      // ignore
    }
    if (snapEmbedContainerRef.current) {
      snapEmbedContainerRef.current.innerHTML = '';
    }
    setActiveEmbedSession(null);
  }, []);

  const handlePayWithMidtrans = useCallback(
    async (forceRefresh = false, displayMode: 'embed' | 'popup' = 'embed') => {
      setError(null);
      setMidtransNotice(null);
      setMidtransBusy(true);
      try {
        const session = await createMidtransSession(order.orderNumber, forceRefresh);
        setMidtransIsProduction(session.isProduction);
        const safeRedirect = sanitizeSafeAssetUrl(session.redirectUrl);
        if (safeRedirect) {
          setMidtransRedirectUrl(safeRedirect);
        }
        onProofSubmitted({
          midtransToken: session.token,
          midtransRedirectUrl: session.redirectUrl,
          midtransOrderId: session.midtransOrderId,
        });

        const snapReady = await loadMidtransSnapScript(session.clientKey, session.isProduction);

        // Per docs.midtrans.com: snap.embed and snap.pay cannot run simultaneously; hide first
        try {
          window.snap?.hide?.();
        } catch {
          // ignore if no previous instance
        }

        if (displayMode === 'embed' && snapReady && window.snap?.embed) {
          setActiveEmbedSession({
            token: session.token,
            isProduction: session.isProduction,
            nonce: Date.now(),
          });
        } else if (snapReady && window.snap?.pay) {
          setActiveEmbedSession(null);
          window.snap.pay(session.token, {
            onSuccess: () => {
              void handleSyncMidtrans(false);
            },
            onPending: (result) => {
              const extracted = extractPaymentInstructionsFromSnapCallback(
                result,
                session.isProduction
              );
              if (extracted) setPaymentDetails(extracted);
              setMidtransNotice(
                'Kode QRIS / Virtual Account sudah aktif. Begitu Anda membayar, halaman ini otomatis berubah menjadi LUNAS.'
              );
              void handleSyncMidtrans(true, true);
            },
            onError: () => {
              setError(
                'Pembayaran gagal diproses di Midtrans. Klik "Buat Ulang Sesi" untuk mencoba lagi.'
              );
            },
            onClose: () => {
              void handleSyncMidtrans(true, true);
            },
          });
        } else if (safeRedirect) {
          const popup = window.open(safeRedirect, '_blank', 'noopener,noreferrer');
          setMidtransNotice(
            popup
              ? 'Halaman pembayaran Midtrans dibuka di tab baru. Status akan otomatis berubah LUNAS setelah pembayaran selesai.'
              : 'Popup diblokir oleh browser Anda. Klik tombol "Buka Tab Midtrans" di bawah untuk melanjutkan pembayaran.'
          );
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal membuka pembayaran Midtrans.');
      } finally {
        setMidtransBusy(false);
      }
    },
    [handleSyncMidtrans, onProofSubmitted, order.orderNumber]
  );

  const handleSyncMidtransRef = useRef(handleSyncMidtrans);
  useEffect(() => {
    handleSyncMidtransRef.current = handleSyncMidtrans;
  }, [handleSyncMidtrans]);

  // Mount Midtrans Snap Embedded inline once the container div is rendered in DOM
  useEffect(() => {
    if (!activeEmbedSession || !window.snap?.embed) return;
    const container = snapEmbedContainerRef.current;
    if (!container) return;

    try {
      window.snap.hide?.();
    } catch {
      // ignore
    }
    container.innerHTML = '';

    window.snap.embed(activeEmbedSession.token, {
      embedId: snapEmbedElementId,
      onSuccess: () => {
        void handleSyncMidtransRef.current(false);
      },
      onPending: (result) => {
        const extracted = extractPaymentInstructionsFromSnapCallback(
          result,
          activeEmbedSession.isProduction
        );
        if (extracted) setPaymentDetails(extracted);
        setMidtransNotice(
          'Kode QRIS / Nomor Virtual Account sudah aktif. Begitu Anda membayar, halaman ini otomatis berubah menjadi LUNAS.'
        );
        void handleSyncMidtransRef.current(true, true);
      },
      onError: () => {
        setError(
          'Pembayaran gagal diproses di Midtrans. Klik "Buat Ulang Sesi" untuk mencoba lagi.'
        );
      },
      onClose: () => {
        void handleSyncMidtransRef.current(true, true);
      },
    });

    // Sync after Snap renders the QRIS / VA number so our inline copyable VA/QRIS card populates automatically
    const quickSyncTimer = window.setTimeout(() => {
      void handleSyncMidtransRef.current(true, true);
    }, 3500);
    const followUpSyncTimer = window.setTimeout(() => {
      void handleSyncMidtransRef.current(true, true);
    }, 8000);

    return () => {
      window.clearTimeout(quickSyncTimer);
      window.clearTimeout(followUpSyncTimer);
      try {
        window.snap?.hide?.();
      } catch {
        // ignore
      }
      if (container) {
        container.innerHTML = '';
      }
    };
  }, [activeEmbedSession]);

  // Immediately fetch existing VA / Mandiri Bill / QRIS instructions on page open
  useEffect(() => {
    if (!isGatewayActive || isPaid || isExpired || isAwaiting || !hasExistingMidtransSession) {
      return;
    }
    if (initialSyncTriggeredRef.current === order.orderNumber) return;
    initialSyncTriggeredRef.current = order.orderNumber;
    void handleSyncMidtrans(true, true);
  }, [
    handleSyncMidtrans,
    hasExistingMidtransSession,
    isAwaiting,
    isExpired,
    isGatewayActive,
    isPaid,
    order.orderNumber,
  ]);

  // Auto-open Midtrans Snap Embedded inline right after checkout (?autopay=1)
  useEffect(() => {
    if (!autoPay || !isGatewayActive || isPaid || isExpired || isAwaiting) return;
    if (autoPayTriggeredRef.current === order.orderNumber) return;
    autoPayTriggeredRef.current = order.orderNumber;
    onAutoPayConsumed?.();
    void handlePayWithMidtrans(false, 'embed');
  }, [
    autoPay,
    handlePayWithMidtrans,
    isAwaiting,
    isExpired,
    isGatewayActive,
    isPaid,
    onAutoPayConsumed,
    order.orderNumber,
  ]);

  // Automatic background status polling (every 10s while tab visible & Midtrans session exists)
  // so QRIS / VA payments flip to LUNAS automatically without manual refresh or proof upload
  useEffect(() => {
    if (!isGatewayActive || isPaid || isExpired || isAwaiting || !hasExistingMidtransSession) {
      return;
    }
    let polls = 0;
    const maxPolls = 30;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible' || midtransBusy || syncingStatus) return;
      polls += 1;
      if (polls > maxPolls) {
        window.clearInterval(timer);
        return;
      }
      void handleSyncMidtrans(true, true);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [
    handleSyncMidtrans,
    hasExistingMidtransSession,
    isAwaiting,
    isExpired,
    isGatewayActive,
    isPaid,
    midtransBusy,
    syncingStatus,
  ]);

  // Paid summary card: hide manual transfer instructions so customer never double-pays
  if (isPaid) {
    return (
      <div className="p-5 rounded-2xl bg-surface-white border border-emerald-primary/30 shadow-xs flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-emerald-primary/15 text-emerald-primary flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-sm font-bold text-on-surface">
                  Pembayaran Terkonfirmasi LUNAS
                </h3>
                <span className="px-2 py-0.5 rounded bg-emerald-primary/15 text-emerald-primary font-mono text-[10px] font-bold uppercase">
                  {isPaidViaMidtrans ? 'Midtrans Otomatis' : 'Verifikasi Admin'}
                </span>
              </div>
              <p className="text-xs text-on-surface-variant mt-0.5">
                {isPaidViaMidtrans
                  ? `Terverifikasi otomatis melalui Midtrans${
                      order.midtransPaymentType
                        ? ` (${order.midtransPaymentType.replace(/_/g, ' ').toUpperCase()})`
                        : ''
                    }. Pesanan Anda sedang diproses.`
                  : 'Bukti transfer Anda sudah dikonfirmasi LUNAS oleh admin. Pesanan sedang diproses.'}
              </p>
              {order.midtransTransactionId && (
                <p className="font-mono text-[11px] text-text-muted mt-1">
                  ID Transaksi: {order.midtransTransactionId}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenInvoice}
            className="h-10 px-4 rounded-xl bg-primary text-white hover:bg-primary-container font-display text-xs font-bold inline-flex items-center gap-1.5"
          >
            <FileText className="w-4 h-4" aria-hidden="true" />
            <span>Lihat Invoice Lunas</span>
          </button>
        </div>

        {safeProofUrl && (
          <div className="flex items-center gap-3 p-2.5 rounded-lg bg-surface-container-low border border-border-subtle/70">
            <a
              href={safeProofUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-12 h-12 rounded-md overflow-hidden bg-surface-container shrink-0 block"
            >
              <img
                src={safeProofUrl}
                alt={`Bukti transfer ${order.orderNumber}`}
                className="w-full h-full object-cover"
              />
            </a>
            <div className="min-w-0 flex-1 text-xs">
              <span className="font-semibold text-on-surface block">Bukti transfer terverifikasi</span>
              <a
                href={safeProofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-[11px] text-primary underline inline-block"
              >
                Buka gambar penuh
              </a>
            </div>
          </div>
        )}
      </div>
    );
  }

  const showManualTransferFlow = !isGatewayActive || isAwaiting || Boolean(safeProofUrl);
  const isSandboxMode = midtransIsProduction === false;
  const safeMidtransQrUrl = sanitizeSafeAssetUrl(paymentDetails?.qrCodeUrl);
  const safeMidtransPdfUrl = sanitizeSafeAssetUrl(paymentDetails?.pdfUrl);
  const sandboxSimulator = getMidtransSandboxSimulatorMeta(
    order.paymentMethod,
    paymentDetails?.paymentType || order.midtransPaymentType
  );

  return (
    <div className="flex flex-col gap-4">
      {/* Midtrans Instant Payment Gateway Panel (automatic QRIS/VA/e-wallet — no manual proof upload required) */}
      {!isExpired && isGatewayActive && (
        <div className="p-4 sm:p-5 rounded-xl bg-surface-white border-2 border-primary/15 shadow-xs flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-primary text-volt-accent flex items-center justify-center shrink-0">
                <CreditCard className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-display text-sm font-bold text-on-surface">
                    Pembayaran Otomatis Midtrans (QRIS, VA &amp; E-Wallet)
                  </h3>
                  <span className="px-2 py-0.5 rounded bg-volt-accent text-primary font-mono text-[10px] font-bold uppercase">
                    Tanpa Upload Bukti
                  </span>
                  {isSandboxMode && (
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 font-mono text-[10px] font-bold uppercase inline-flex items-center gap-1">
                      <FlaskConical className="w-3 h-3" aria-hidden="true" />
                      <span>Sandbox Mode</span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-on-surface-variant mt-0.5">
                  {isAwaiting
                    ? 'Bukti transfer manual Anda sedang diverifikasi admin. Hindari pembayaran ganda via Midtrans.'
                    : 'Barcode QRIS dan Nomor Virtual Account BCA/Mandiri dibuat langsung oleh Midtrans — status pesanan otomatis berubah LUNAS tanpa perlu upload bukti transfer.'}
                </p>
              </div>
            </div>
          </div>

          {midtransNotice && (
            <div
              role="status"
              aria-live="polite"
              className="p-3 rounded-lg bg-emerald-primary/10 border border-emerald-primary/25 text-emerald-primary text-xs font-medium flex items-start gap-2"
            >
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{midtransNotice}</span>
            </div>
          )}

          {/* Real Midtrans Payment Details Card (VA Number / Mandiri Bill / QRIS Image — persists across refreshes) */}
          {paymentDetails &&
            (paymentDetails.vaNumber || paymentDetails.billKey || safeMidtransQrUrl) && (
              <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {safeMidtransQrUrl ? (
                      <QrCode className="w-4 h-4 text-primary" aria-hidden="true" />
                    ) : (
                      <Landmark className="w-4 h-4 text-primary" aria-hidden="true" />
                    )}
                    <span className="font-display text-xs sm:text-sm font-bold text-on-surface">
                      {safeMidtransQrUrl
                        ? 'Barcode QRIS Midtrans Aktif'
                        : paymentDetails.billerCode && paymentDetails.billKey
                          ? 'Mandiri Bill Payment / Virtual Account'
                          : `Virtual Account ${paymentDetails.vaBank || 'Bank'}`}
                    </span>
                  </div>
                  {paymentDetails.expiryTime && (
                    <span className="font-mono text-[10px] text-text-muted">
                      Berlaku s.d. {paymentDetails.expiryTime}
                    </span>
                  )}
                </div>

                {paymentDetails.vaNumber && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3 rounded-lg bg-surface-white border border-border-subtle flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="block font-mono text-[10px] uppercase text-text-muted">
                          Nomor Virtual Account ({paymentDetails.vaBank || 'VA'})
                        </span>
                        <span className="font-mono text-sm sm:text-base font-bold text-on-surface tabular-nums break-all">
                          {paymentDetails.vaNumber}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(paymentDetails.vaNumber!, 'va')}
                        className="h-8 px-2.5 rounded-md bg-surface-container hover:bg-primary hover:text-on-primary font-mono text-[10px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                      >
                        {copiedKey === 'va' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedKey === 'va' ? 'Disalin' : 'Salin VA'}</span>
                      </button>
                    </div>

                    <div className="p-3 rounded-lg bg-surface-white border border-border-subtle flex items-center justify-between gap-2">
                      <div>
                        <span className="block font-mono text-[10px] uppercase text-text-muted">
                          Total Tagihan
                        </span>
                        <span className="font-mono text-sm sm:text-base font-bold text-primary tabular-nums">
                          {formatIDR(order.totalAmount)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(String(order.totalAmount), 'amount')}
                        className="h-8 px-2.5 rounded-md bg-surface-container hover:bg-primary hover:text-on-primary font-mono text-[10px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                      >
                        {copiedKey === 'amount' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedKey === 'amount' ? 'Disalin' : 'Salin'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {paymentDetails.billerCode && paymentDetails.billKey && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <div className="p-3 rounded-lg bg-surface-white border border-border-subtle flex items-center justify-between gap-2">
                      <div>
                        <span className="block font-mono text-[10px] uppercase text-text-muted">
                          Company Code (Biller Code)
                        </span>
                        <span className="font-mono text-sm sm:text-base font-bold text-on-surface tabular-nums">
                          {paymentDetails.billerCode}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(paymentDetails.billerCode!, 'biller')}
                        className="h-8 px-2.5 rounded-md bg-surface-container hover:bg-primary hover:text-on-primary font-mono text-[10px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                      >
                        {copiedKey === 'biller' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedKey === 'biller' ? 'Disalin' : 'Salin'}</span>
                      </button>
                    </div>

                    <div className="p-3 rounded-lg bg-surface-white border border-border-subtle flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="block font-mono text-[10px] uppercase text-text-muted">
                          Bill Key / Virtual Account Mandiri
                        </span>
                        <span className="font-mono text-sm sm:text-base font-bold text-on-surface tabular-nums break-all">
                          {paymentDetails.billKey}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(paymentDetails.billKey!, 'billKey')}
                        className="h-8 px-2.5 rounded-md bg-surface-container hover:bg-primary hover:text-on-primary font-mono text-[10px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                      >
                        {copiedKey === 'billKey' ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{copiedKey === 'billKey' ? 'Disalin' : 'Salin'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {safeMidtransQrUrl && (
                  <div className="flex flex-col sm:flex-row items-center gap-4 p-3 rounded-lg bg-surface-white border border-border-subtle">
                    <img
                      src={safeMidtransQrUrl}
                      alt={`Barcode QRIS Midtrans ${order.orderNumber}`}
                      className="w-44 h-44 rounded-lg border border-border-subtle bg-white p-2 object-contain shrink-0"
                    />
                    <div className="flex flex-col gap-2 text-center sm:text-left">
                      <span className="font-display text-sm font-bold text-on-surface">
                        Scan QRIS senilai {formatIDR(order.totalAmount)}
                      </span>
                      <p className="text-xs text-on-surface-variant leading-relaxed">
                        Scan memakai aplikasi m-banking / e-wallet apa saja, atau gunakan URL gambar
                        QRIS ini di Simulator QRIS Midtrans (mode Sandbox).
                      </p>
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopy(safeMidtransQrUrl, 'qrisUrl')}
                          className="h-8 px-3 rounded-md bg-surface-container hover:bg-primary hover:text-on-primary font-mono text-[10px] font-bold inline-flex items-center gap-1 transition-colors cursor-pointer"
                        >
                          {copiedKey === 'qrisUrl' ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedKey === 'qrisUrl' ? 'URL Disalin' : 'Salin URL QRIS'}</span>
                        </button>
                        <a
                          href={safeMidtransQrUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="h-8 px-3 rounded-md border border-border-subtle bg-surface-container-low hover:bg-surface-container font-mono text-[10px] font-bold text-on-surface inline-flex items-center gap-1"
                        >
                          <span>Buka / Simpan QR</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  </div>
                )}

                {safeMidtransPdfUrl && (
                  <a
                    href={safeMidtransPdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-semibold text-primary underline inline-flex items-center gap-1 self-start"
                  >
                    <span>Unduh Panduan Pembayaran Midtrans (PDF)</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            )}

          {/* Inline Midtrans Snap Embedded Container (per docs.midtrans.com: min 320px x 560px) */}
          {!isAwaiting && activeEmbedSession && (
            <div className="rounded-xl border border-border-subtle bg-surface-container-low overflow-hidden">
              <div className="px-4 py-2.5 bg-surface-white border-b border-border-subtle flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold uppercase text-on-surface">
                  Midtrans Snap Inline · Barcode &amp; Virtual Account
                </span>
                <button
                  type="button"
                  onClick={handleCloseEmbed}
                  className="h-7 px-2.5 rounded-md border border-border-subtle bg-surface-container-low hover:bg-surface-container text-[11px] font-semibold text-on-surface inline-flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Tutup Panel</span>
                </button>
              </div>
              <div className="p-2 sm:p-4 flex justify-center bg-surface-container-low">
                <div
                  id={snapEmbedElementId}
                  ref={snapEmbedContainerRef}
                  className="w-full min-w-[320px] max-w-[440px] min-h-[560px] rounded-lg overflow-hidden bg-white shadow-xs"
                />
              </div>
            </div>
          )}

          {/* Sandbox Payment Simulator Shortcut (Shown ONLY when MIDTRANS_IS_PRODUCTION=false) */}
          {isSandboxMode && !isAwaiting && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <FlaskConical className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="text-xs leading-relaxed">
                  <strong className="font-display block text-amber-950">
                    Simulasi Bayar Midtrans Sandbox (Gratis / Tanpa Uang Asli)
                  </strong>
                  <p className="text-amber-900/90 mt-0.5">{sandboxSimulator.stepHint}</p>
                  <p className="text-[11px] text-amber-800/90 mt-1">
                    Setelah klik <strong>Pay</strong> di Simulator, status pesanan di halaman ini
                    otomatis berubah <strong>LUNAS</strong> dalam &le;10 detik (atau klik{' '}
                    <strong>Cek Status Bayar</strong>).
                  </p>
                </div>
              </div>
              <a
                href={sandboxSimulator.url}
                target="_blank"
                rel="noopener noreferrer"
                className="h-10 px-4 rounded-xl bg-amber-900 text-white hover:bg-amber-950 font-display text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
              >
                <span>{sandboxSimulator.title}</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            {!isAwaiting && (
              <button
                type="button"
                disabled={midtransBusy}
                onClick={() => handlePayWithMidtrans(false, 'embed')}
                className="h-11 px-5 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {midtransBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Menyiapkan Midtrans...</span>
                  </>
                ) : (
                  <>
                    <CreditCard className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {activeEmbedSession
                        ? 'Muat Ulang Barcode / Nomor VA'
                        : 'Tampilkan Barcode / Nomor VA'}
                    </span>
                  </>
                )}
              </button>
            )}

            {!isAwaiting && (
              <button
                type="button"
                disabled={midtransBusy}
                onClick={() => handlePayWithMidtrans(false, 'popup')}
                className="h-11 px-4 rounded-xl border border-border-subtle bg-surface-white hover:bg-surface-container text-on-surface font-display text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
              >
                <span>Buka Popup Snap</span>
              </button>
            )}

            <button
              type="button"
              disabled={syncingStatus}
              onClick={() => handleSyncMidtrans(false)}
              className="h-11 px-4 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface font-display text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${syncingStatus ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{syncingStatus ? 'Mengecek...' : 'Cek Status Bayar'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenInvoice}
              className="h-11 px-4 rounded-xl border border-border-subtle bg-surface-white hover:bg-surface-container text-on-surface font-display text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Lihat Invoice / PDF</span>
            </button>

            {!isAwaiting && midtransRedirectUrl && (
              <>
                <a
                  href={midtransRedirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-11 px-3.5 rounded-xl border border-border-subtle bg-surface-container-low hover:bg-surface-container text-xs font-semibold text-on-surface inline-flex items-center gap-1.5"
                >
                  <span>Buka Tab Midtrans</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
                <button
                  type="button"
                  disabled={midtransBusy}
                  onClick={() => handlePayWithMidtrans(true, 'embed')}
                  className="h-11 px-3.5 rounded-xl border border-border-subtle bg-surface-white hover:bg-surface-container text-xs font-semibold text-on-surface-variant inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Buat Ulang Sesi</span>
                </button>
              </>
            )}
          </div>

          {error && !showManualTransferFlow && (
            <p
              role="alert"
              className="text-xs font-semibold text-crimson-danger bg-crimson-danger/10 p-3 rounded-lg"
            >
              {error}
            </p>
          )}
        </div>
      )}

      {/* Bank / Rekening Tujuan Transfer (Only shown in Manual Mode when gateway is inactive) */}
      {!isExpired && !isGatewayActive && (
        <div
          className={`p-4 sm:p-5 rounded-xl flex flex-col gap-3 ${
            isGatewayActive
              ? 'bg-surface-container-low border border-border-subtle'
              : 'bg-surface-white border-2 border-primary/15 shadow-xs'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="font-mono text-[10px] uppercase text-text-muted">
                {isGatewayActive
                  ? 'Alternatif Transfer Manual'
                  : 'Instruksi Transfer Manual · Verifikasi Admin'}
              </span>
              <h3 className="font-display text-sm font-bold text-on-surface mt-0.5">
                {destination.title}
              </h3>
              <p className="text-xs text-on-surface-variant">{destination.bankOrProvider}</p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-md font-mono text-[10px] font-bold uppercase shrink-0 ${
                isAwaiting
                  ? 'bg-volt-accent text-primary'
                  : 'bg-crimson-danger/10 text-crimson-danger'
              }`}
            >
              {isAwaiting
                ? 'MENUNGGU VERIFIKASI'
                : isRejected
                  ? 'BUKTI DITOLAK'
                  : 'BELUM LUNAS'}
            </span>
          </div>

          {!isGatewayActive && gatewayStatusNote && (
            <div className="p-2.5 rounded-lg bg-surface-container-low border border-border-subtle/70 text-[11px] text-on-surface-variant flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <span>{gatewayStatusNote}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-lg bg-surface-white border border-border-subtle/70 flex items-center justify-between gap-2">
              <div>
                <span className="block font-mono text-[10px] text-text-muted uppercase">
                  No. Rekening / ID Tujuan
                </span>
                <span className="font-mono text-sm font-bold text-on-surface tabular-nums">
                  {destination.accountNumber}
                </span>
                <span className="block text-[11px] text-on-surface-variant">
                  a.n. {destination.accountHolder}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(destination.accountNumber, 'account')}
                className="h-8 px-2.5 rounded-md bg-surface-container hover:bg-primary hover:text-on-primary font-mono text-[10px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors"
              >
                {copiedKey === 'account' ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedKey === 'account' ? 'Disalin' : 'Salin'}</span>
              </button>
            </div>

            <div className="p-3 rounded-lg bg-surface-white border border-border-subtle/70 flex items-center justify-between gap-2">
              <div>
                <span className="block font-mono text-[10px] text-text-muted uppercase">
                  Nominal Transfer
                </span>
                <span className="font-mono text-sm font-bold text-primary tabular-nums">
                  {formatIDR(order.totalAmount)}
                </span>
                <span className="block font-mono text-[10px] text-text-muted">
                  Ref: {order.paymentCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(String(order.totalAmount), 'amount')}
                className="h-8 px-2.5 rounded-md bg-surface-container hover:bg-primary hover:text-on-primary font-mono text-[10px] font-bold inline-flex items-center gap-1 shrink-0 transition-colors"
              >
                {copiedKey === 'amount' ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
                <span>{copiedKey === 'amount' ? 'Disalin' : 'Salin'}</span>
              </button>
            </div>
          </div>

          {!isGatewayActive && order.paymentMethod === 'qris' && (
            <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col items-center gap-2.5 text-center">
              {manualQrisImageUrl ? (
                <>
                  <img
                    src={manualQrisImageUrl}
                    alt={`Barcode QRIS ${destination.accountHolder}`}
                    className="w-56 max-w-full rounded-xl border border-border-subtle bg-white p-2 object-contain"
                  />
                  <span className="text-xs font-semibold text-on-surface">
                    Scan Barcode QRIS di atas senilai {formatIDR(order.totalAmount)}
                  </span>
                  <a
                    href={manualQrisImageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-primary underline inline-flex items-center gap-1"
                  >
                    <span>Buka / Simpan Gambar QRIS</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </a>
                </>
              ) : (
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Gambar barcode QRIS statis toko belum diunggah di Pengaturan Admin. Silakan
                  hubungi admin atau transfer ke rekening <strong>BCA / Mandiri</strong>, lalu
                  unggah bukti transaksi di bawah.
                </p>
              )}
            </div>
          )}

          <p className="text-xs text-on-surface-variant">{destination.instruction}</p>
        </div>
      )}

      {/* Upload Bukti Transfer (Hidden in automatic gateway mode unless order is expired or already has a manual proof) */}
      {(showManualTransferFlow || isExpired) && (
      <div className="p-4 rounded-xl bg-surface-white border border-border-subtle flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h3 className="font-display text-sm font-bold text-on-surface">
              {isExpired
                ? 'Status Pembayaran Ditutup'
                : isGatewayActive
                  ? 'Upload Bukti Transfer (Manual)'
                  : 'Upload Bukti Pembayaran'}
            </h3>
            <p className="text-[11px] text-on-surface-variant">
              {isExpired
                ? isGatewayActive || hasExistingMidtransSession
                  ? 'Pesanan ini sudah kedaluwarsa atau dibatalkan. Jika Anda sudah terlanjur membayar via Midtrans, klik Cek Status Midtrans.'
                  : 'Pesanan ini sudah kedaluwarsa atau dibatalkan. Silakan buat pesanan baru jika ingin melanjutkan belanja.'
                : isGatewayActive
                  ? 'Hanya diperlukan jika Anda transfer manual (bukan via Midtrans). Otomatis dikompresi ke WebP (maks 5 MB).'
                  : 'Unggah foto atau screenshot bukti transfer agar pesanan segera diverifikasi admin. Otomatis dikompresi ke WebP (maks 5 MB).'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isExpired && (isGatewayActive || hasExistingMidtransSession) && (
              <button
                type="button"
                disabled={syncingStatus}
                onClick={() => handleSyncMidtrans(false)}
                className="h-9 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high font-display text-xs font-bold text-on-surface inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncingStatus ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{syncingStatus ? 'Mengecek...' : 'Cek Status Midtrans'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenInvoice}
              className="h-9 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high font-display text-xs font-bold text-on-surface inline-flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Lihat Invoice / PDF</span>
            </button>
          </div>
        </div>

        {isRejected && order.paymentRejectionReason && (
          <div className="p-3 rounded-lg bg-crimson-danger/10 text-crimson-danger text-xs font-medium flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Bukti ditolak admin: {order.paymentRejectionReason}. Silakan unggah ulang bukti transfer yang valid
              {isGatewayActive ? ' atau bayar instan via Midtrans.' : '.'}
            </span>
          </div>
        )}

        {safeProofUrl && (
          <div className="flex items-center gap-3 p-2.5 rounded-lg bg-surface-container-low border border-border-subtle/70">
            <a
              href={safeProofUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-14 h-14 rounded-md overflow-hidden bg-surface-container shrink-0 block"
            >
              <img
                src={safeProofUrl}
                alt={`Bukti transfer ${order.orderNumber}`}
                className="w-full h-full object-cover"
              />
            </a>
            <div className="min-w-0 flex-1 text-xs">
              <span className="font-semibold text-on-surface block">
                {isAwaiting
                  ? 'Bukti transfer terkirim — menunggu konfirmasi admin'
                  : 'Bukti transfer sebelumnya'}
              </span>
              {uploadStats && (
                <span className="font-mono text-[10px] text-secondary block mt-0.5">
                  {uploadStats}
                </span>
              )}
              <a
                href={safeProofUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-[11px] text-primary underline mt-0.5 inline-block"
              >
                Buka gambar penuh
              </a>
            </div>
          </div>
        )}

        {!isExpired && (
          <div className="flex flex-col gap-3">
            {selectedFile && previewUrl ? (
              <div className="p-3 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-16 h-16 rounded-lg overflow-hidden bg-surface-white border border-border-subtle shrink-0">
                    <img
                      src={previewUrl}
                      alt="Preview bukti transfer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1 text-xs">
                    <span className="font-semibold text-on-surface block truncate">
                      {selectedFile.name}
                    </span>
                    <span className="font-mono text-[11px] text-text-muted block">
                      {(selectedFile.size / 1024).toFixed(0)} KB · Siap dikompres ke WebP &amp;
                      dikirim
                    </span>
                    <div className="flex items-center gap-3 mt-1.5">
                      <label className="font-display text-[11px] font-bold text-primary underline cursor-pointer">
                        Ganti Gambar
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploading}
                          onChange={handleSelectProofFile}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={uploading}
                        onClick={() => setSelectedFile(null)}
                        className="font-display text-[11px] font-bold text-crimson-danger hover:underline inline-flex items-center gap-0.5 disabled:opacity-50"
                      >
                        <X className="w-3 h-3" />
                        Batal
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={uploading}
                  onClick={handleSubmitSelectedProof}
                  className="h-11 px-4 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Mengompres ke WebP &amp; Mengirim...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Kirim Bukti Pembayaran</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <label className="h-11 px-4 rounded-xl border border-dashed border-border-strong bg-surface-container-low hover:bg-surface-container text-on-surface font-display text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-all">
                <Upload className="w-4 h-4" />
                <span>
                  {safeProofUrl
                    ? 'Pilih Gambar Baru (Ganti Bukti Transfer)'
                    : 'Pilih Foto Bukti Transfer'}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  disabled={uploading}
                  onChange={handleSelectProofFile}
                  className="sr-only"
                />
              </label>
            )}
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="text-xs font-semibold text-crimson-danger bg-crimson-danger/10 p-3 rounded-lg"
          >
            {error}
          </p>
        )}
      </div>
      )}
    </div>
  );
}
