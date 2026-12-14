import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit3, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { ResilientImage } from '../../components/ResilientImage';
import { useStore } from '../../context/StoreContext';
import { formatIDR } from '../../data/catalog';
import {
  deleteProductAdmin,
  fetchAllProductsAdmin,
  updateProductAdmin,
  updateVariantStockAdmin,
} from '../../services/supabaseApi';
import { GarmentSize, Product } from '../../types';

const SIZES: GarmentSize[] = ['S', 'M', 'L', 'XL'];

export function AdminProductsPage() {
  const { loadCatalog, showToast } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const data = await fetchAllProductsAdmin();
      setProducts(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleStockChange = (productId: string, size: GarmentSize, value: number) => {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              stockBySize: {
                S: p.stockBySize?.S ?? 0,
                M: p.stockBySize?.M ?? 0,
                L: p.stockBySize?.L ?? 0,
                XL: p.stockBySize?.XL ?? 0,
                [size]: Math.max(0, value),
              },
            }
          : p
      )
    );
  };

  const handlePriceChange = (productId: string, value: number) => {
    setProducts((prev) =>
      prev.map((p) => (p.id === productId ? { ...p, price: Math.max(0, value) } : p))
    );
  };

  const handleQuickSave = async (product: Product) => {
    setSavingId(product.id);
    try {
      await updateProductAdmin(product.id, {
        price: product.price,
        is_active: product.isActive !== false,
      });
      if (product.stockBySize) {
        await Promise.all(
          SIZES.map((sz) => updateVariantStockAdmin(product.id, sz, product.stockBySize?.[sz] ?? 0))
        );
      }
      await loadCatalog();
      showToast(`Stok & harga ${product.name} disimpan.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (product: Product) => {
    if (!window.confirm(`Hapus produk "${product.name}"?`)) return;
    setSavingId(product.id);
    try {
      await deleteProductAdmin(product.id);
      setProducts((prev) => prev.filter((p) => p.id !== product.id));
      await loadCatalog();
      showToast(`${product.name} dihapus.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus produk.');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-on-surface tracking-tight">
            Manajemen Katalog Produk ({products.length})
          </h1>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            Ubah stok per ukuran secara cepat atau buka halaman edit lengkap.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fetchProducts}
            disabled={loading}
            className="h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-surface-container"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            to="/admin/produk/baru"
            className="h-10 px-4 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 hover:bg-primary-container"
          >
            <Plus className="w-4 h-4" />
            Tambah Produk
          </Link>
        </div>
      </div>

      {products.length === 0 ? (
        <div className="bg-surface-white rounded-2xl p-10 text-center border border-border-subtle/60 text-sm text-on-surface-variant">
          {loading ? 'Memuat produk...' : 'Belum ada produk di database.'}
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {products.map((product) => (
            <div
              key={product.id}
              className="bg-surface-white rounded-2xl p-4 sm:p-5 border border-border-subtle/60 shadow-xs flex flex-col gap-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-14 h-16 rounded-xl overflow-hidden bg-surface-container shrink-0">
                    <ResilientImage
                      src={product.image}
                      alt={product.imageAlt}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-base font-bold text-on-surface truncate">
                        {product.name}
                      </h2>
                      {product.isActive === false && (
                        <span className="px-2 py-0.5 rounded-full bg-surface-container text-text-muted text-[10px] font-bold uppercase">
                          Nonaktif
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-on-surface-variant">
                      {product.category} · {product.colorway} · {formatIDR(product.price)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    to={`/admin/produk/${product.id}/edit`}
                    className="h-9 px-3.5 rounded-xl border border-border-subtle font-display text-xs font-bold text-on-surface hover:bg-surface-container inline-flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Lengkap
                  </Link>
                  <button
                    type="button"
                    disabled={savingId === product.id}
                    onClick={() => handleQuickSave(product)}
                    className="h-9 px-3.5 rounded-xl bg-primary text-white font-display text-xs font-bold inline-flex items-center gap-1.5 hover:bg-primary-container"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Simpan Stok
                  </button>
                  <button
                    type="button"
                    disabled={savingId === product.id}
                    onClick={() => handleDelete(product)}
                    aria-label={`Hapus ${product.name}`}
                    className="h-9 w-9 rounded-xl border border-crimson-danger/40 text-crimson-danger hover:bg-crimson-danger/5 inline-flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Quick Edit Bar */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-3 border-t border-border-subtle/60">
                <div>
                  <label className="text-[10px] font-bold uppercase text-text-muted block mb-1">
                    Harga (IDR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={product.price}
                    onChange={(e) => handlePriceChange(product.id, Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-lg bg-surface-container-low border border-border-subtle font-mono text-xs"
                  />
                </div>
                {SIZES.map((sz) => (
                  <div key={sz}>
                    <label className="text-[10px] font-bold uppercase text-text-muted block mb-1">
                      Stok Size {sz}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={product.stockBySize?.[sz] ?? 0}
                      onChange={(e) => handleStockChange(product.id, sz, Number(e.target.value))}
                      className="w-full h-9 px-3 rounded-lg bg-surface-container-low border border-border-subtle font-mono text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
