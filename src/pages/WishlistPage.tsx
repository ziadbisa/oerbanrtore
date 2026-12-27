import { useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Heart, ShoppingBag } from 'lucide-react';
import { ProductCard } from '../components/ProductCard';
import { SeoHead } from '../components/SeoHead';
import { useStore } from '../context/StoreContext';
import { GarmentSize, Product } from '../types';

export function WishlistPage() {
  const navigate = useNavigate();
  const {
    products,
    selectedSize,
    setSelectedSize,
    wishlistIds,
    toggleWishlist,
    restockAlertIds,
    toggleRestockAlert,
    addToCart,
  } = useStore();

  const wishlistProducts = useMemo(() => {
    const idSet = new Set(wishlistIds);
    return products.filter((p) => idSet.has(p.id) && p.isActive !== false);
  }, [products, wishlistIds]);

  const restockSet = useMemo(() => new Set(restockAlertIds), [restockAlertIds]);

  const handleInspect = useCallback(
    (p: Product, sz: GarmentSize) => {
      setSelectedSize(sz);
      navigate(`/produk/${p.slug}?size=${sz}`);
    },
    [navigate, setSelectedSize]
  );

  const handleQuickAdd = useCallback(
    (p: Product, sz: GarmentSize) => {
      addToCart(p, sz, 1, p.colorway);
    },
    [addToCart]
  );

  return (
    <section className="w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-12 bg-surface">
      <SeoHead title="Daftar Favorit — OerbanStore" noindex />
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label="Kembali"
              className="w-10 h-10 rounded-xl bg-surface-white border border-border-subtle/80 flex items-center justify-center text-on-surface hover:bg-surface-container transition-colors shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-on-surface tracking-tight">
                Daftar Favorit ({wishlistProducts.length})
              </h1>
              <p className="text-xs sm:text-sm text-on-surface-variant">
                Simpan produk incaran Anda lintas kategori agar mudah dicek dan ditambahkan ke keranjang.
              </p>
            </div>
          </div>

          <Link
            to="/store"
            className="h-10 px-4 rounded-xl bg-surface-white border border-border-subtle font-display text-xs font-bold text-on-surface hover:bg-surface-container inline-flex items-center gap-1.5"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden="true" />
            <span>Jelajah Store</span>
          </Link>
        </div>

        {wishlistProducts.length === 0 ? (
          <div className="bg-surface-white rounded-3xl p-10 text-center border border-border-subtle/60 flex flex-col items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-surface-container flex items-center justify-center text-on-surface-variant">
              <Heart className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-on-surface">
                Belum Ada Produk Favorit
              </h2>
              <p className="text-sm text-on-surface-variant mt-1 max-w-sm mx-auto">
                Tekan ikon hati pada produk di halaman Store atau detail produk untuk menyimpannya di sini.
              </p>
            </div>
            <Link
              to="/store"
              className="h-11 px-6 rounded-xl bg-primary text-on-primary font-display text-xs font-bold uppercase tracking-wider inline-flex items-center hover:bg-primary-container transition-colors"
            >
              Mulai Jelajah Katalog
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
            {wishlistProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                selectedSize={selectedSize}
                isFavorite
                hasRestockAlert={restockSet.has(product.id)}
                onInspect={handleInspect}
                onToggleWishlist={toggleWishlist}
                onQuickAdd={handleQuickAdd}
                onToggleRestockAlert={toggleRestockAlert}
                showBatchLabel
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
