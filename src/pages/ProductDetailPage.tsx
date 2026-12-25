import { useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { GarmentView } from '../components/GarmentView';
import { SeoHead } from '../components/SeoHead';
import { useStore } from '../context/StoreContext';
import { GarmentSize } from '../types';
import { buildProductJsonLd } from '../utils/seo';
import { formatIDR } from '../utils/formatters';

const VALID_SIZES: GarmentSize[] = ['S', 'M', 'L', 'XL'];

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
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
    startBuyNow,
  } = useStore();

  const sizeParam = searchParams.get('size')?.toUpperCase() as GarmentSize | undefined;

  useEffect(() => {
    if (sizeParam && VALID_SIZES.includes(sizeParam) && sizeParam !== selectedSize) {
      setSelectedSize(sizeParam);
    }
  }, [sizeParam, selectedSize, setSelectedSize]);

  const product = products.find((p) => p.slug === slug || p.id === slug);
  const productJsonLd = useMemo(
    () => (product ? buildProductJsonLd(product) : null),
    [product]
  );

  if (!product) {
    return (
      <section className="w-full px-4 sm:px-6 lg:px-10 py-14 bg-surface">
        <SeoHead
          title="Produk Tidak Ditemukan — OerbanStore"
          description="Produk yang Anda cari tidak tersedia atau sudah habis. Jelajahi koleksi streetwear terbaru OerbanStore."
          noindex
        />
        <div className="max-w-lg mx-auto bg-surface-white rounded-3xl p-8 text-center border border-border-subtle/60 flex flex-col items-center gap-4">
          <h1 className="font-display text-xl font-bold text-on-surface">
            Produk Tidak Ditemukan
          </h1>
          <p className="text-sm text-on-surface-variant">
            Silakan kembali ke katalog untuk melihat koleksi terbaru kami.
          </p>
          <Link
            to="/koleksi"
            className="h-11 px-5 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider inline-flex items-center"
          >
            Lihat Semua Koleksi
          </Link>
        </div>
      </section>
    );
  }

  return (
    <>
      <SeoHead
        title={`${product.name} — ${formatIDR(product.price)} | OerbanStore`}
        description={`${formatIDR(product.price)} · ${product.fabricSpec}, fit ${product.fitSilhouette}. ${product.description} Garansi tukar size gratis 7 hari.`}
        canonicalPath={`/produk/${product.slug}`}
        ogType="product"
        ogImage={product.image}
        ogImageAlt={product.imageAlt}
        productPrice={product.price}
        productCurrency="IDR"
        productAvailability={product.soldOut ? 'oos' : 'instock'}
        productCategory={product.category}
        jsonLd={productJsonLd}
      />
      <GarmentView
      products={products}
      product={product}
      selectedSize={selectedSize}
      onSelectProduct={(p) => navigate(`/produk/${p.slug}?size=${selectedSize}`)}
      onSelectSize={(size) => {
        setSelectedSize(size);
        setSearchParams({ size }, { replace: true });
      }}
      wishlistIds={wishlistIds}
      onToggleWishlist={toggleWishlist}
      restockAlertIds={restockAlertIds}
      onToggleRestockAlert={toggleRestockAlert}
      onAddToCart={addToCart}
      onBuyNow={(p, size, quantity, selectedColor) => {
        startBuyNow(p, size, quantity, selectedColor);
        navigate('/checkout');
      }}
      onBackToLookbook={() => navigate('/koleksi')}
      />
    </>
  );
}
