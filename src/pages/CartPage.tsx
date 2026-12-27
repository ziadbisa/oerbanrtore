import { useNavigate } from 'react-router-dom';
import { CartView } from '../components/CartView';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { validatePromoViaRpc } from '../services/supabaseApi';

export function CartPage() {
  const navigate = useNavigate();
  const { isConfigured } = useAuth();

  const {
    products,
    cartItems,
    promoCode,
    setPromoCode,
    storeSettings,
    toggleCartSelect,
    toggleCartSelectAll,
    updateCartQuantity,
    removeCartItem,
    setCheckoutMode,
    setDirectBuyItem,
  } = useStore();

  return (
    <>
      <SeoHead title="Keranjang Belanja — OerbanStore" noindex />
      <CartView
        products={products}
        items={cartItems}
        promoCode={promoCode}
        freeShippingThreshold={storeSettings.orders.freeShippingMinSubtotal}
        maxQtyPerItem={storeSettings.products.maxQtyPerItem}
        onApplyPromoCode={setPromoCode}
        onValidatePromo={isConfigured ? validatePromoViaRpc : undefined}
        onToggleSelect={toggleCartSelect}
        onToggleSelectAll={toggleCartSelectAll}
        onUpdateQuantity={updateCartQuantity}
        onRemoveItem={removeCartItem}
        onProceedToPay={() => {
          setCheckoutMode('cart');
          setDirectBuyItem(null);
          navigate('/checkout');
        }}
        onBrowseCatalog={() => navigate('/koleksi')}
        onBack={() => navigate(-1)}
      />
    </>
  );
}
