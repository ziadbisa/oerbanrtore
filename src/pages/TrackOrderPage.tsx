import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Package, Search } from 'lucide-react';
import { PaymentCountdown } from '../components/PaymentCountdown';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { trackOrderByNumberDb } from '../services/supabaseApi';
import { OrderReceipt } from '../types';
import { formatIDR } from '../utils/formatters';
import { getOrderStatusMeta } from '../utils/orderStatus';

export function TrackOrderPage() {
  const { orderNumber } = useParams<{ orderNumber?: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { userOrders, latestOrder } = useStore();

  const [inputNumber, setInputNumber] = useState(
    orderNumber || latestOrder?.orderNumber || userOrders[0]?.orderNumber || ''
  );
  const [lookedUpOrder, setLookedUpOrder] = useState<OrderReceipt | null>(null);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!orderNumber) return;
    const normalized = orderNumber.trim().toUpperCase();
    setInputNumber(normalized);

    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        let found: OrderReceipt | null = null;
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
        if (!cancelled) {
          setLookedUpOrder(found);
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = inputNumber.trim().toUpperCase();
    if (!clean) return;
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
                Lacak Status Pesanan
              </h1>
              <p className="text-xs sm:text-sm text-on-surface-variant">
                Masukkan nomor order Anda (contoh: OER-2026-8412).
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Nomor pesanan"
                value={inputNumber}
                onChange={(e) => setInputNumber(e.target.value)}
                placeholder="OER-2026-XXXX"
                className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-surface-container font-mono text-xs text-on-surface uppercase focus:outline-2 focus:outline-primary"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="h-11 px-5 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider shrink-0"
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
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-primary">
                      #{lookedUpOrder.orderNumber}
                    </span>
                    <span className="font-mono text-[11px] font-bold uppercase text-secondary">
                      {getOrderStatusMeta(lookedUpOrder.status).label}
                    </span>
                  </div>
                <p className="text-xs text-on-surface-variant">
                  Penerima: <strong className="text-on-surface">{lookedUpOrder.customerName}</strong>{' '}
                  ({lookedUpOrder.city}) · Total{' '}
                  <span className="font-mono font-semibold text-on-surface">
                    {formatIDR(lookedUpOrder.totalAmount)}
                  </span>
                </p>
                <PaymentCountdown
                  expiresAt={lookedUpOrder.paymentExpiresAt}
                  status={lookedUpOrder.status}
                />
                <div className="flex items-center gap-2 pt-1">
                  <Link
                    to={`/pesanan/${lookedUpOrder.orderNumber}`}
                    className="h-9 px-4 rounded-lg bg-primary text-on-primary font-display text-xs font-bold inline-flex items-center"
                  >
                    Detail &amp; Upload Bukti
                  </Link>
                  <Link
                    to={`/pesanan/${lookedUpOrder.orderNumber}/invoice`}
                    className="h-9 px-4 rounded-lg bg-surface-white border border-border-subtle font-display text-xs font-bold inline-flex items-center"
                  >
                    Lihat Invoice
                  </Link>
                </div>
              </div>
              ) : (
                <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle text-xs text-on-surface-variant">
                  Nomor order <strong className="font-mono text-on-surface">{orderNumber}</strong>{' '}
                  tidak ditemukan. Pastikan Anda sudah masuk menggunakan akun pemesan.
                </div>
              ))}
          </div>
        </div>
      </div>
    </section>
  );
}
