import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, Package, Search, Truck } from 'lucide-react';
import { PaymentCountdown } from '../components/PaymentCountdown';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { trackOrderByNumberDb, trackOrderPublicRpc } from '../services/supabaseApi';
import { OrderReceipt, PublicTrackedOrder } from '../types';
import { formatIDR } from '../utils/formatters';
import { getOrderStatusMeta, getPaymentStatusMeta } from '../utils/orderStatus';

export function TrackOrderPage() {
  const { orderNumber } = useParams<{ orderNumber?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { userOrders, latestOrder } = useStore();

  const [inputNumber, setInputNumber] = useState(
    orderNumber || latestOrder?.orderNumber || userOrders[0]?.orderNumber || ''
  );
  const [phoneLast4, setPhoneLast4] = useState('');
  const [lookedUpOrder, setLookedUpOrder] = useState<OrderReceipt | PublicTrackedOrder | null>(null);
  const [isPublicResult, setIsPublicResult] = useState(false);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [copiedTracking, setCopiedTracking] = useState(false);

  useEffect(() => {
    if (!orderNumber) return;
    const normalized = orderNumber.trim().toUpperCase();
    setInputNumber(normalized);

    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        let found: OrderReceipt | PublicTrackedOrder | null = null;
        let fromPublic = false;

        if (user) {
          found = await trackOrderByNumberDb(normalized);
        }
        if (!found) {
          found =
            userOrders.find((o) => o.orderNumber.toUpperCase() === normalized) ||
            (latestOrder && latestOrder.orderNumber.toUpperCase() === normalized
              ? latestOrder
              : null);
        }
        if (!found && /^\d{4}$/.test(phoneLast4.trim())) {
          found = await trackOrderPublicRpc(normalized, phoneLast4.trim());
          fromPublic = Boolean(found);
        }

        if (!cancelled) {
          setLookedUpOrder(found);
          setIsPublicResult(fromPublic);
          setSearched(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [orderNumber, user?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputNumber.trim().toUpperCase();
    if (!clean) return;

    if (!user && /^\d{4}$/.test(phoneLast4.trim())) {
      setLoading(true);
      try {
        const pub = await trackOrderPublicRpc(clean, phoneLast4.trim());
        setLookedUpOrder(pub);
        setIsPublicResult(Boolean(pub));
        setSearched(true);
      } finally {
        setLoading(false);
      }
      if (orderNumber?.toUpperCase() !== clean) {
        navigate(`/lacak-pesanan/${encodeURIComponent(clean)}`, { replace: true });
      }
      return;
    }

    navigate(`/lacak-pesanan/${encodeURIComponent(clean)}`);
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-12 bg-surface">
      <SeoHead title="Lacak Status Pesanan — OerbanStore" noindex />
      <div className="max-w-2xl mx-auto flex flex-col gap-5">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Kembali"
          className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors self-start"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <div className="bg-surface-white rounded-2xl p-6 sm:p-8 shadow-sm border border-border-subtle/60 flex flex-col gap-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Package className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-on-surface">
                Lacak Status &amp; Resi Pesanan
              </h1>
              <p className="text-xs sm:text-sm text-on-surface-variant">
                {user
                  ? 'Masukkan nomor order Anda (contoh: OER-2026-A9F3C102).'
                  : 'Masukkan nomor order & 4 digit terakhir nomor WhatsApp pemesan.'}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Nomor pesanan"
                value={inputNumber}
                onChange={(e) => setInputNumber(e.target.value)}
                placeholder="OER-2026-XXXXXXXX"
                className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-surface-container font-mono text-xs text-on-surface uppercase focus:outline-2 focus:outline-primary"
              />
            </div>
            {!user && (
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                aria-label="4 digit terakhir nomor WhatsApp"
                value={phoneLast4}
                onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="4 digit akhir WA"
                className="w-full sm:w-40 h-11 px-3.5 rounded-xl bg-surface-container font-mono text-xs text-on-surface focus:outline-2 focus:outline-primary"
              />
            )}
            <button
              type="submit"
              disabled={loading || (!user && phoneLast4.trim().length !== 4)}
              className="h-11 px-5 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider shrink-0 disabled:opacity-50"
            >
              {loading ? '...' : 'Lacak'}
            </button>
          </form>

          {userOrders.length > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono text-[10px] uppercase text-text-muted">Order Anda:</span>
              {userOrders.slice(0, 5).map((ord) => (
                <Link
                  key={ord.orderNumber}
                  to={`/lacak-pesanan/${ord.orderNumber}`}
                  className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-volt-accent font-mono text-[11px] font-bold text-on-surface transition-colors"
                >
                  {ord.orderNumber}
                </Link>
              ))}
            </div>
          )}

          <div aria-live="polite">
            {searched &&
              (lookedUpOrder ? (
                <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-primary">
                      #{lookedUpOrder.orderNumber}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full border font-mono text-[10px] font-bold uppercase ${
                          getPaymentStatusMeta(lookedUpOrder.paymentStatus).badgeClass
                        }`}
                      >
                        {getPaymentStatusMeta(lookedUpOrder.paymentStatus).label}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full border font-mono text-[10px] font-bold uppercase ${
                          getOrderStatusMeta(lookedUpOrder.status).badgeClass
                        }`}
                      >
                        {getOrderStatusMeta(lookedUpOrder.status).shortLabel}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    Penerima: <strong className="text-on-surface">{lookedUpOrder.customerName}</strong>{' '}
                    ({lookedUpOrder.city}) · Total{' '}
                    <span className="font-mono font-semibold text-on-surface">
                      {formatIDR(lookedUpOrder.totalAmount)}
                    </span>
                  </p>

                  {lookedUpOrder.courierName && lookedUpOrder.trackingNumber && (
                    <div className="p-3 rounded-lg bg-surface-white border border-border-subtle flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <Truck className="w-4 h-4 text-emerald-primary shrink-0" aria-hidden="true" />
                        <div>
                          <span className="block font-mono text-[10px] uppercase text-text-muted">
                            Kurir: {lookedUpOrder.courierName}
                          </span>
                          <span className="font-mono text-xs font-bold text-on-surface">
                            Resi: {lookedUpOrder.trackingNumber}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(lookedUpOrder.trackingNumber || '');
                          setCopiedTracking(true);
                          window.setTimeout(() => setCopiedTracking(false), 1500);
                        }}
                        className="h-8 px-2.5 rounded-md bg-surface-container hover:bg-primary hover:text-on-primary font-mono text-[10px] font-bold inline-flex items-center gap-1 transition-colors"
                      >
                        {copiedTracking ? (
                          <Check className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{copiedTracking ? 'Disalin' : 'Salin'}</span>
                      </button>
                    </div>
                  )}

                  {lookedUpOrder.status === 'pending_payment' && (
                    <PaymentCountdown
                      expiresAt={lookedUpOrder.paymentExpiresAt}
                      status={lookedUpOrder.status}
                      paymentStatus={lookedUpOrder.paymentStatus}
                    />
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {user && !isPublicResult ? (
                      <>
                        <Link
                          to={`/pesanan/${lookedUpOrder.orderNumber}`}
                          className="h-9 px-4 rounded-lg bg-primary text-on-primary font-display text-xs font-bold inline-flex items-center"
                        >
                          Detail &amp; Pembayaran
                        </Link>
                        <Link
                          to={`/pesanan/${lookedUpOrder.orderNumber}/invoice`}
                          className="h-9 px-4 rounded-lg bg-surface-white border border-border-subtle font-display text-xs font-bold inline-flex items-center"
                        >
                          Lihat Invoice
                        </Link>
                      </>
                    ) : (
                      <Link
                        to="/login"
                        state={{ from: `/pesanan/${lookedUpOrder.orderNumber}` }}
                        className="h-9 px-4 rounded-lg bg-primary text-on-primary font-display text-xs font-bold inline-flex items-center"
                      >
                        Masuk untuk Invoice &amp; Pembayaran
                      </Link>
                    )}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle text-xs text-on-surface-variant flex flex-col gap-2">
                  <p>
                    Nomor order <strong className="font-mono text-on-surface">{inputNumber || orderNumber}</strong>{' '}
                    tidak ditemukan atau 4 digit terakhir nomor WhatsApp tidak cocok.
                  </p>
                  {!user && (
                    <Link
                      to="/login"
                      state={{ from: `/lacak-pesanan/${inputNumber || orderNumber || ''}` }}
                      className="self-start text-xs font-bold text-primary underline"
                    >
                      Atau masuk dengan akun pemesan →
                    </Link>
                  )}
                </div>
              ))}
          </div>
        </div>
      </div>
    </section>
  );
}
