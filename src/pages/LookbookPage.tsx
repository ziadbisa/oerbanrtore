import { useNavigate } from 'react-router-dom';
import { LookbookView } from '../components/LookbookView';
import { useStore } from '../context/StoreContext';
import { GarmentSize, Product } from '../types';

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

  return (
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
  );
}
