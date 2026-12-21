import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { LookbookView } from '../components/LookbookView';
import { SeoHead } from '../components/SeoHead';
import { useStore } from '../context/StoreContext';
import { GarmentSize, Product } from '../types';
import { buildHomeJsonLd } from '../utils/seo';

export function LookbookPage() {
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

  return (
    <>
      <SeoHead
        title="OerbanStore — Streetwear Heavyweight & Ukuran Presisi 1:1"
        description="Belanja streetwear pria & wanita terkurasi dengan panduan ukuran visual presisi 1:1, kalkulator fit BB/TB, dan garansi tukar size gratis 7 hari."
        canonicalPath="/"
        jsonLd={homeJsonLd}
      />
      <LookbookView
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
