import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  FileText,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  ShoppingBag,
  Tag,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatIDR } from '../data/catalog';
import { useAuth } from '../context/AuthContext';
import {
  ProductUpsertPayload,
  adminVerifyPaymentRpc,
  createProductAdmin,
  deleteOrderAdmin,
  deleteProductAdmin,
  deletePromoCodeAdmin,
  fetchAllOrdersAdmin,
  fetchAllProductsAdmin,
  fetchPromoCodesAdmin,
  updateOrderStatusAdmin,
  updateProductAdmin,
  updateProductFullAdmin,
  updateVariantStockAdmin,
  upsertPromoCodeAdmin,
} from '../services/supabaseApi';
import { GarmentSize, OrderReceipt, OrderStatus, Product, PromoCodeRecord } from '../types';
import { AdminProductModal } from './AdminProductModal';
import { InvoiceModal } from './InvoiceModal';

interface AdminViewProps {
  onBack: () => void;
  onGoAuth: () => void;
  onCatalogUpdated: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const SIZES: GarmentSize[] = ['S', 'M', 'L', 'XL'];

const ORDER_STATUS_OPTIONS: Array<{ value: OrderStatus; label: string; step: number }> = [
  { value: 'pending_payment', label: 'Menunggu Pembayaran', step: 0 },
  { value: 'packed', label: 'Dikemas Gudang JKT', step: 1 },
  { value: 'shipped', label: 'Dalam Pengiriman', step: 2 },
  { value: 'completed', label: 'Selesai', step: 3 },
  { value: 'cancelled', label: 'Dibatalkan', step: 0 },
  { value: 'expired', label: 'Kedaluwarsa', step: 0 },
];

export function AdminView({
  onBack,
  onGoAuth,
  onCatalogUpdated,
  onNotify,
}: AdminViewProps) {
  const { user, profile, isAdmin, loading: authLoading } = useAuth();
  const [activeSection, setActiveSection] = useState<'orders' | 'products' | 'promos'>('orders');
  const [orders, setOrders] = useState<OrderReceipt[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [promos, setPromos] = useState<PromoCodeRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [stockDrafts, setStockDrafts] = useState<Record<string, Record<GarmentSize, number>>>({});
  const [priceDrafts, setPriceDrafts] = useState<Record<string, number>>({});
  const [savingProductId, setSavingProductId] = useState<string | null>(null);

  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoPercent, setNewPromoPercent] = useState(10);
  const [newPromoMinSubtotal, setNewPromoMinSubtotal] = useState(0);

  const [productModal, setProductModal] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    product?: Product;
  }>({ open: false, mode: 'create' });
  const [invoiceOrder, setInvoiceOrder] = useState<OrderReceipt | null>(null);
  const [verifyingOrderId, setVerifyingOrderId] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [ordList, prodList, promoList] = await Promise.all([
        fetchAllOrdersAdmin(),
        fetchAllProductsAdmin(),
        fetchPromoCodesAdmin(),
      ]);
      setOrders(ordList);
      setProducts(prodList);
      setPromos(promoList);

      const stocks: Record<string, Record<GarmentSize, number>> = {};
      const prices: Record<string, number> = {};
      for (const p of prodList) {
        stocks[p.id] = p.stockBySize || { S: 0, M: 0, L: 0, XL: 0 };
        prices[p.id] = p.price;
      }
      setStockDrafts(stocks);
      setPriceDrafts(prices);
    } catch {
      onNotify('Gagal memuat data admin dari Supabase.');
    } finally {
      setLoadingData(false);
    }
  }, [onNotify]);

  useEffect(() => {
    if (isAdmin) {
      loadAdminData();
    }
  }, [isAdmin, loadAdminData]);

  if (authLoading) {
    return (
      <section className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-12">
        <p className="text-sm text-on-surface-variant">Memeriksa hak akses admin...</p>
      </section>
    );
  }

  if (!user || !isAdmin) {
    return (
      <section className="w-full px-4 sm:px-6 lg:px-10 py-12 bg-surface">
        <div className="max-w-lg mx-auto bg-surface-white rounded-2xl p-6 sm:p-8 shadow-sm border border-border-subtle/60 text-center flex flex-col items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-crimson-danger/10 text-crimson-danger flex items-center justify-center">
            <Shield className="w-7 h-7" />
          </div>
          <h1 className="font-display text-xl font-bold text-on-surface">
            Akses Khusus Admin
          </h1>
          <p className="text-sm text-on-surface-variant">
            {!user
              ? 'Silakan masuk menggunakan akun ber-role admin untuk membuka dashboard ini.'
              : `Akun Anda (${profile?.email}) saat ini memiliki role "${profile?.role}". Hanya role admin yang diizinkan mengakses halaman ini.`}
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="h-11 px-5 rounded-xl bg-surface-container text-on-surface font-display text-xs font-bold uppercase tracking-wider"
            >
              Kembali
            </button>
            <button
              type="button"
              onClick={onGoAuth}
              className="h-11 px-5 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider"
            >
              {user ? 'Ganti Akun' : 'Masuk Admin'}
            </button>
          </div>
        </div>
      </section>
    );
  }

  const totalRevenue = orders
    .filter((o) => o.status !== 'cancelled' && o.status !== 'expired')
    .reduce((sum, o) => sum + o.totalAmount, 0);
  const pendingOrdersCount = orders.filter((o) => o.status === 'pending_payment').length;
  const soldOutCount = products.filter((p) => p.soldOut).length;

  const handleUpdateOrderStatus = async (order: OrderReceipt, nextStatus: OrderStatus) => {
    if (!order.id) return;
    const option = ORDER_STATUS_OPTIONS.find((opt) => opt.value === nextStatus);
    const nextStep = option ? option.step : 0;
    try {
      await updateOrderStatusAdmin(order.id, nextStatus, nextStep);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id ? { ...o, status: nextStatus, statusStep: nextStep } : o
        )
      );
      onNotify(`Status #${order.orderNumber} diperbarui ke ${option?.label || nextStatus}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memperbarui status pesanan.');
    }
  };

  const handleSaveProduct = async (product: Product) => {
    setSavingProductId(product.id);
    try {
      const drafts = stockDrafts[product.id] || { S: 0, M: 0, L: 0, XL: 0 };
      const nextPrice = priceDrafts[product.id] ?? product.price;
      const totalStock = SIZES.reduce((sum, sz) => sum + (drafts[sz] || 0), 0);

      await Promise.all([
        ...SIZES.map((sz) => updateVariantStockAdmin(product.id, sz, drafts[sz] || 0)),
        updateProductAdmin(product.id, {
          price: nextPrice,
          short_tag: totalStock === 0 ? 'HABIS' : product.shortTag === 'HABIS' ? null : product.shortTag || null,
        }),
      ]);

      await Promise.all([loadAdminData(), onCatalogUpdated()]);
      onNotify(`Stok & harga "${product.name}" disimpan.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan perubahan produk.');
    } finally {
      setSavingProductId(null);
    }
  };

  const handleToggleProductActive = async (product: Product) => {
    try {
      await updateProductAdmin(product.id, { is_active: !product.isActive });
      await Promise.all([loadAdminData(), onCatalogUpdated()]);
      onNotify(`${product.name} ${!product.isActive ? 'diaktifkan' : 'dinonaktifkan'}.`);
    } catch {
      onNotify('Gagal mengubah status aktif produk.');
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newPromoCode.trim().toUpperCase();
    if (!clean) {
      onNotify('Masukkan kode promo terlebih dahulu.');
      return;
    }
    try {
      await upsertPromoCodeAdmin({
        code: clean,
        discountPercent: newPromoPercent,
        minSubtotal: newPromoMinSubtotal,
        isActive: true,
      });
      setNewPromoCode('');
      await loadAdminData();
      onNotify(`Kode promo ${clean} disimpan.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menyimpan kode promo.');
    }
  };

  const handleTogglePromo = async (promo: PromoCodeRecord) => {
    try {
      await upsertPromoCodeAdmin({ ...promo, isActive: !promo.isActive });
      await loadAdminData();
      onNotify(`Promo ${promo.code} ${!promo.isActive ? 'diaktifkan' : 'dinonaktifkan'}.`);
    } catch {
      onNotify('Gagal mengubah status promo.');
    }
  };

  const handleDeletePromo = async (code: string) => {
    if (!window.confirm(`Hapus kode promo ${code}?`)) return;
    try {
      await deletePromoCodeAdmin(code);
      await loadAdminData();
      onNotify(`Promo ${code} dihapus.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus promo.');
    }
  };

  const handleVerifyPayment = async (order: OrderReceipt, approved: boolean) => {
    if (!order.id) return;
    let reason: string | undefined;
    if (!approved) {
      const input = window.prompt(
        `Masukkan alasan penolakan bukti transfer #${order.orderNumber}:`,
        'Nominal atau bukti transfer tidak sesuai.'
      );
      if (input === null) return;
      reason = input;
    }

    setVerifyingOrderId(order.id);
    try {
      await adminVerifyPaymentRpc(order.id, approved, reason);
      await loadAdminData();
      onNotify(
        approved
          ? `Pembayaran #${order.orderNumber} dikonfirmasi LUNAS & masuk tahap Dikemas.`
          : `Bukti transfer #${order.orderNumber} ditolak.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran.');
    } finally {
      setVerifyingOrderId(null);
    }
  };

  const handleDeleteOrder = async (order: OrderReceipt) => {
    if (!order.id) return;
    if (!window.confirm(`Hapus pesanan #${order.orderNumber}?`)) return;
    try {
      await deleteOrderAdmin(order.id);
      await loadAdminData();
      onNotify(`Pesanan #${order.orderNumber} dihapus.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus pesanan.');
    }
  };

  const handleSaveProductModal = async (payload: ProductUpsertPayload) => {
    if (productModal.mode === 'create') {
      await createProductAdmin(payload);
      onNotify(`Produk "${payload.name}" berhasil ditambahkan.`);
    } else {
      await updateProductFullAdmin(payload);
      onNotify(`Produk "${payload.name}" berhasil diperbarui.`);
    }
    await Promise.all([loadAdminData(), onCatalogUpdated()]);
  };

  const handleDeleteProduct = async (product: Product) => {
    if (!window.confirm(`Hapus produk "${product.name}"?`)) return;
    try {
      await deleteProductAdmin(product.id);
      await Promise.all([loadAdminData(), onCatalogUpdated()]);
      onNotify(`Produk "${product.name}" dihapus.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Gagal menghapus produk.');
    }
  };

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-10 bg-surface">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Kembali"
              className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
                  Dashboard Admin
                </h1>
                <span className="px-2.5 py-0.5 rounded-full bg-volt-accent text-primary font-mono text-[10px] font-bold uppercase">
                  ADMIN
                </span>
              </div>
              <p className="text-xs sm:text-sm text-on-surface-variant">
                Kelola pesanan masuk, stok varian S/M/L/XL, harga, dan kode promo secara real-time.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadAdminData}
            disabled={loadingData}
            className="self-start sm:self-auto h-10 px-4 rounded-xl bg-surface-white border border-border-subtle text-xs font-display font-bold uppercase tracking-wider inline-flex items-center gap-2 hover:bg-surface-container"
          >
            <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
            <span>Refresh Data</span>
          </button>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="p-4 rounded-xl bg-surface-white border border-border-subtle/60 shadow-sm">
            <span className="font-mono text-[10px] uppercase text-text-muted">Total Pesanan</span>
            <p className="font-display text-2xl font-bold text-on-surface mt-1 tabular-nums">
              {orders.length}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-surface-white border border-border-subtle/60 shadow-sm">
            <span className="font-mono text-[10px] uppercase text-text-muted">Omzet Aktif</span>
            <p className="font-mono text-xl font-bold text-secondary mt-1 tabular-nums">
              {formatIDR(totalRevenue)}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-surface-white border border-border-subtle/60 shadow-sm">
            <span className="font-mono text-[10px] uppercase text-text-muted">Perlu Diproses</span>
            <p className="font-display text-2xl font-bold text-on-surface mt-1 tabular-nums">
              {pendingOrdersCount}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-surface-white border border-border-subtle/60 shadow-sm">
            <span className="font-mono text-[10px] uppercase text-text-muted">Produk Habis</span>
            <p className="font-display text-2xl font-bold text-crimson-danger mt-1 tabular-nums">
              {soldOutCount}
            </p>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: 'orders' as const, label: `Pesanan (${orders.length})`, Icon: Package },
            { id: 'products' as const, label: `Produk & Stok (${products.length})`, Icon: ShoppingBag },
            { id: 'promos' as const, label: `Kode Promo (${promos.length})`, Icon: Tag },
          ].map(({ id, label, Icon }) => {
            const active = activeSection === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveSection(id)}
                className={`h-10 px-4 rounded-xl font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-2 shrink-0 transition-colors ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-white border border-border-subtle text-on-surface hover:bg-surface-container'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Section 1: Orders */}
        {activeSection === 'orders' && (
          <div className="flex flex-col gap-3">
            {orders.length === 0 ? (
              <div className="p-10 text-center bg-surface-white rounded-2xl border border-border-subtle/60 text-sm text-text-muted">
                Belum ada pesanan di database.
              </div>
            ) : (
              orders.map((order) => (
                <div
                  key={order.id || order.orderNumber}
                  className="bg-surface-white rounded-2xl p-4 sm:p-5 border border-border-subtle/60 shadow-sm flex flex-col gap-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border-subtle pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-primary">
                          #{order.orderNumber}
                        </span>
                        <span className="font-mono text-[11px] text-text-muted">
                          {order.createdAt}
                        </span>
                      </div>
                      <p className="text-xs text-on-surface-variant mt-0.5">
                        <strong className="text-on-surface">{order.customerName}</strong> · {order.phone} ·{' '}
                        {order.district ? `Kec. ${order.district}, ` : ''}
                        {order.city}
                        {order.province ? `, ${order.province}` : ''} ({order.postalCode})
                      </p>
                      {order.notes && (
                        <p className="text-[11px] text-text-muted mt-0.5">
                          Catatan: {order.notes}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2.5 py-1 rounded-md font-mono text-[10px] font-bold uppercase ${
                          order.paymentStatus === 'paid'
                            ? 'bg-secondary/15 text-secondary'
                            : order.paymentStatus === 'awaiting_verification'
                              ? 'bg-volt-accent text-primary'
                              : 'bg-crimson-danger/10 text-crimson-danger'
                        }`}
                      >
                        {order.paymentStatus === 'paid'
                          ? 'LUNAS'
                          : order.paymentStatus === 'awaiting_verification'
                            ? 'PERLU VERIFIKASI'
                            : order.paymentStatus === 'rejected'
                              ? 'BUKTI DITOLAK'
                              : 'BELUM LUNAS'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setInvoiceOrder(order)}
                        className="h-9 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high font-display text-xs font-bold inline-flex items-center gap-1"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>Invoice</span>
                      </button>
                      <select
                        value={order.status || 'pending_payment'}
                        onChange={(e) =>
                          handleUpdateOrderStatus(order, e.target.value as OrderStatus)
                        }
                        aria-label={`Ubah status pesanan ${order.orderNumber}`}
                        className="h-9 px-3 rounded-lg bg-surface-container font-mono text-xs font-semibold text-on-surface border border-border-subtle focus:outline-2 focus:outline-primary"
                      >
                        {ORDER_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleDeleteOrder(order)}
                        aria-label={`Hapus pesanan ${order.orderNumber}`}
                        className="w-9 h-9 rounded-lg bg-surface-container text-text-muted hover:text-crimson-danger flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Bukti Transfer & Konfirmasi Pembayaran */}
                  {(order.paymentProofUrl || order.paymentStatus !== 'paid') && (
                    <div className="p-3 rounded-xl bg-surface-container-low border border-border-subtle/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {order.paymentProofUrl ? (
                          <a
                            href={order.paymentProofUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="w-12 h-12 rounded-lg overflow-hidden bg-surface-container shrink-0 block border border-border-subtle"
                          >
                            <img
                              src={order.paymentProofUrl}
                              alt={`Bukti transfer ${order.orderNumber}`}
                              className="w-full h-full object-cover"
                            />
                          </a>
                        ) : null}
                        <div className="text-xs">
                          <span className="font-semibold text-on-surface block">
                            {order.paymentProofUrl
                              ? 'Bukti transfer diunggah oleh customer'
                              : 'Customer belum mengunggah bukti transfer'}
                          </span>
                          {order.paymentProofUrl && (
                            <a
                              href={order.paymentProofUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono text-[11px] text-primary underline"
                            >
                              Buka gambar bukti transfer
                            </a>
                          )}
                        </div>
                      </div>

                      {order.paymentStatus !== 'paid' && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={verifyingOrderId === order.id}
                            onClick={() => handleVerifyPayment(order, true)}
                            className="h-9 px-3 rounded-lg bg-secondary text-on-primary font-display text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-95 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Konfirmasi Lunas</span>
                          </button>
                          {order.paymentProofUrl && (
                            <button
                              type="button"
                              disabled={verifyingOrderId === order.id}
                              onClick={() => handleVerifyPayment(order, false)}
                              className="h-9 px-3 rounded-lg bg-crimson-danger/10 text-crimson-danger font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-crimson-danger/20 disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Tolak</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 text-xs">
                    <div className="flex flex-col gap-1 text-on-surface-variant">
                      {order.items.map((item) => (
                        <span key={`${order.orderNumber}-${item.productId}-${item.size}-${item.variantColor || ''}`}>
                          {item.quantity}x {item.name} ({item.variantColor ? `${item.variantColor}, ` : ''}Size {item.size}) —{' '}
                          <span className="font-mono">{formatIDR(item.unitPrice * item.quantity)}</span>
                        </span>
                      ))}
                    </div>
                    <div className="text-left sm:text-right shrink-0">
                      <span className="block font-mono text-[10px] text-text-muted uppercase">
                        {order.paymentMethod.toUpperCase()} · {order.shippingMethod}
                      </span>
                      <span className="font-mono text-base font-bold text-on-surface tabular-nums">
                        {formatIDR(order.totalAmount)}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Section 2: Products & Variant Stock */}
        {activeSection === 'products' && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <p className="text-xs text-on-surface-variant">
                Kelola katalog, upload foto (otomatis WebP maks 5 MB), harga, dan stok S/M/L/XL.
              </p>
              <button
                type="button"
                onClick={() => setProductModal({ open: true, mode: 'create' })}
                className="h-10 px-4 rounded-xl bg-primary text-on-primary font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-primary-container shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Produk</span>
              </button>
            </div>
            {products.map((product) => {
              const drafts = stockDrafts[product.id] || { S: 0, M: 0, L: 0, XL: 0 };
              const totalStock = SIZES.reduce((sum, sz) => sum + (drafts[sz] || 0), 0);

              return (
                <div
                  key={product.id}
                  className="bg-surface-white rounded-2xl p-4 sm:p-5 border border-border-subtle/60 shadow-sm flex flex-col gap-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={product.image}
                        alt={product.imageAlt}
                        className="w-14 aspect-[3/4] rounded-lg object-cover bg-surface-container shrink-0"
                      />
                      <div>
                        <h2 className="font-display text-base font-bold text-on-surface">
                          {product.name}
                        </h2>
                        <p className="font-mono text-xs text-text-muted">
                          {product.category} · Total Stok: {totalStock} · Terjual: {product.soldCount}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleToggleProductActive(product)}
                        className={`h-9 px-3 rounded-lg font-mono text-[11px] font-bold uppercase ${
                          product.isActive !== false
                            ? 'bg-secondary/15 text-secondary'
                            : 'bg-surface-container text-text-muted'
                        }`}
                      >
                        {product.isActive !== false ? 'Aktif' : 'Nonaktif'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setProductModal({ open: true, mode: 'edit', product })}
                        className="h-9 px-3 rounded-lg bg-surface-container text-on-surface font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-surface-container-high"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        disabled={savingProductId === product.id}
                        onClick={() => handleSaveProduct(product)}
                        className="h-9 px-4 rounded-lg bg-primary text-on-primary font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-primary-container disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{savingProductId === product.id ? 'Menyimpan...' : 'Simpan'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteProduct(product)}
                        aria-label={`Hapus ${product.name}`}
                        className="w-9 h-9 rounded-lg bg-surface-container text-text-muted hover:text-crimson-danger flex items-center justify-center transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-border-subtle">
                    <div className="flex flex-col gap-1 col-span-2 sm:col-span-1">
                      <label className="font-mono text-[10px] uppercase text-text-muted">
                        Harga (IDR)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={priceDrafts[product.id] ?? product.price}
                        onChange={(e) =>
                          setPriceDrafts((prev) => ({
                            ...prev,
                            [product.id]: Math.max(0, Number(e.target.value)),
                          }))
                        }
                        className="h-10 px-3 rounded-lg bg-surface-container font-mono text-xs font-bold text-on-surface focus:outline-2 focus:outline-primary"
                      />
                    </div>

                    {SIZES.map((sz) => (
                      <div key={sz} className="flex flex-col gap-1">
                        <label className="font-mono text-[10px] uppercase text-text-muted">
                          Stok Size {sz}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={drafts[sz] ?? 0}
                          onChange={(e) =>
                            setStockDrafts((prev) => ({
                              ...prev,
                              [product.id]: {
                                ...drafts,
                                [sz]: Math.max(0, Number(e.target.value)),
                              },
                            }))
                          }
                          className="h-10 px-3 rounded-lg bg-surface-container font-mono text-xs font-bold text-on-surface focus:outline-2 focus:outline-primary"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Section 3: Promo Codes */}
        {activeSection === 'promos' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleCreatePromo}
              className="lg:col-span-5 bg-surface-white rounded-2xl p-5 border border-border-subtle/60 shadow-sm flex flex-col gap-4"
            >
              <h2 className="font-display text-base font-bold text-on-surface">
                Tambah / Perbarui Promo
              </h2>
              <div className="flex flex-col gap-1.5">
                <label className="font-mono text-[11px] uppercase text-text-muted">Kode Promo</label>
                <input
                  type="text"
                  value={newPromoCode}
                  onChange={(e) => setNewPromoCode(e.target.value)}
                  placeholder="OERBAN20"
                  className="h-10 px-3 rounded-lg bg-surface-container font-mono text-xs uppercase text-on-surface focus:outline-2 focus:outline-primary"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <label className="font-mono text-[11px] uppercase text-text-muted">
                    Diskon (%)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={newPromoPercent}
                    onChange={(e) => setNewPromoPercent(Number(e.target.value))}
                    className="h-10 px-3 rounded-lg bg-surface-container font-mono text-xs text-on-surface focus:outline-2 focus:outline-primary"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="font-mono text-[11px] uppercase text-text-muted">
                    Min Subtotal
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={10000}
                    value={newPromoMinSubtotal}
                    onChange={(e) => setNewPromoMinSubtotal(Number(e.target.value))}
                    className="h-10 px-3 rounded-lg bg-surface-container font-mono text-xs text-on-surface focus:outline-2 focus:outline-primary"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="h-11 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider hover:bg-primary-container"
              >
                Simpan Promo
              </button>
            </form>

            <div className="lg:col-span-7 flex flex-col gap-2.5">
              {promos.map((promo) => (
                <div
                  key={promo.code}
                  className="bg-surface-white rounded-xl p-4 border border-border-subtle/60 flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="font-mono text-sm font-bold text-primary">{promo.code}</span>
                    <p className="font-mono text-xs text-text-muted mt-0.5">
                      Diskon {promo.discountPercent}% · Min {formatIDR(promo.minSubtotal)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTogglePromo(promo)}
                      className={`h-9 px-3 rounded-lg font-mono text-[11px] font-bold uppercase ${
                        promo.isActive
                          ? 'bg-secondary/15 text-secondary'
                          : 'bg-surface-container text-text-muted'
                      }`}
                    >
                      {promo.isActive ? 'Aktif' : 'Nonaktif'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePromo(promo.code)}
                      aria-label={`Hapus promo ${promo.code}`}
                      className="w-9 h-9 rounded-lg bg-surface-container text-text-muted hover:text-crimson-danger flex items-center justify-center transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {productModal.open && (
        <AdminProductModal
          mode={productModal.mode}
          initialProduct={productModal.product}
          onClose={() => setProductModal({ open: false, mode: 'create' })}
          onSave={handleSaveProductModal}
        />
      )}

      {invoiceOrder && (
        <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
      )}
    </section>
  );
}
