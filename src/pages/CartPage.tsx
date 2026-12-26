import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CartView } from '../components/CartView';
import { SeoHead } from '../components/SeoHead';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { fetchStoreSettingsDb, validatePromoViaRpc } from '../services/supabaseApi';
import { DEFAULT_ADMIN_SETTINGS, mergeAdminSettings } from '../utils/adminSettings';

export function CartPage() {
  const navigate = useNavigate();
  const { isConfigured } = useAuth();
  const [freeShippingThreshold, setFreeShippingThreshold] = useState<number>(
    DEFAULT_ADMIN_SETTINGS.orders.freeShippingMinSubtotal
  );

  useEffect(() => {
    let active = true;
    fetchStoreSettingsDb()
      .then((raw) => {
        if (!active || !raw) return;
        const merged = mergeAdminSettings(raw as Partial<typeof DEFAULT_ADMIN_SETTINGS>);
        setFreeShippingThreshold(merged.orders.freeShippingMinSubtotal);
      })
      .catch(() => {
        // fallback safely to DEFAULT_ADMIN_SETTINGS
      });
    return () => {
      active = false;
    };
  }, []);

  const {
    products,
    cartItems,
    promoCode,
    setPromoCode,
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
        freeShippingThreshold={freeShippingThreshold}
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
