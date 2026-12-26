import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { LookbookView } from '../components/LookbookView';
import { SeoHead } from '../components/SeoHead';
import { useStore } from '../context/StoreContext';
import { GarmentSize, Product } from '../types';
import { DEFAULT_SITE_DESCRIPTION, DEFAULT_SITE_TITLE, buildHomeJsonLd } from '../utils/seo';

interface LookbookPageProps {
  segment?: 'WANITA' | 'PRIA';
}

export function LookbookPage({ segment = 'WANITA' }: LookbookPageProps) {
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
    showToast,
  } = useStore();

  const handleInspectProduct = (product: Product, preferredSize?: GarmentSize) => {
    const sizeToUse = preferredSize || selectedSize;
    if (preferredSize) {
      setSelectedSize(preferredSize);
    }
    navigate(`/produk/${product.slug}?size=${sizeToUse}`);
  };

  const homeJsonLd = useMemo(() => buildHomeJsonLd(), []);

  const isPria = segment === 'PRIA';
  const seoTitle = isPria
    ? 'Koleksi Pria Best Seller — Head, Baju, Celana, Sepatu & Skincare | OerbanStore'
    : DEFAULT_SITE_TITLE;
  const seoCanonical = isPria ? '/pria' : '/';

  return (
    <>
      <SeoHead
        title={seoTitle}
        description={DEFAULT_SITE_DESCRIPTION}
        canonicalPath={seoCanonical}
        jsonLd={homeJsonLd}
      />
      <LookbookView
        segment={segment}
        products={products}
        selectedSize={selectedSize}
        onSelectSize={setSelectedSize}
        wishlistIds={wishlistIds}
        onToggleWishlist={toggleWishlist}
        restockAlertIds={restockAlertIds}
        onToggleRestockAlert={toggleRestockAlert}
        onInspectProduct={handleInspectProduct}
        onQuickAdd={(product, size) => addToCart(product, size, 1, product.colorway)}
        onNotify={showToast}
      />
    </>
  );
}
