import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { LookbookView } from '../components/LookbookView';
import { SeoHead } from '../components/SeoHead';
import { useStore } from '../context/StoreContext';
import { GarmentSize, Product } from '../types';
import { DEFAULT_SITE_DESCRIPTION, DEFAULT_SITE_TITLE, buildHomeJsonLd } from '../utils/seo';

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
    storeSettings,
  } = useStore();

  const visibleProducts = useMemo(
    () =>
      storeSettings.products.hideOutOfStock ? products.filter((p) => !p.soldOut) : products,
    [products, storeSettings.products.hideOutOfStock]
  );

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
        title={DEFAULT_SITE_TITLE}
        description={DEFAULT_SITE_DESCRIPTION}
        canonicalPath="/"
        jsonLd={homeJsonLd}
      />
      <LookbookView
        products={visibleProducts}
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
