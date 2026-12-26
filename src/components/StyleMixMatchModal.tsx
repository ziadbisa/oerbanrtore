import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowLeftRight,
  ArrowUpRight,
  Check,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { LOOK_MODEL_PRIA_IMAGE, LOOK_MODEL_WANITA_IMAGE, formatIDR } from '../data/catalog';
import { useAuth } from '../context/AuthContext';
import { useStore } from '../context/StoreContext';
import { getSupabaseAccessToken } from '../lib/supabase';
import { fetchStoreSettingsDb } from '../services/supabaseApi';
import {
  GarmentSize,
  LookStylistCatalogItem,
  LookStylistResult,
  LookVisualReferenceItem,
  Product,
} from '../types';
import { DEFAULT_ADMIN_SETTINGS, mergeAdminSettings } from '../utils/adminSettings';
import { calculateRecommendedSize } from '../utils/formatters';
import { loadSavedOrchestraProfile } from '../utils/orchestraProfile';
import {
  calculateMixMatchPricing,
  computeDynamicHotspots,
  filterCartOptionsBySameCategory,
  getProductSwapCategory,
  getProductSwapCategoryLabel,
  hasSavedShippingAddress,
  resolveLookVisualComposition,
} from '../utils/styleMixMatch';
import { ResilientImage } from './ResilientImage';

interface StyleMixMatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product;
  products: Product[];
  selectedSize: GarmentSize;
}

const PRODUCT_REF_MAX_DIM = 384;
const productRefImageCache = new Map<string, string>();

async function loadProductImageAsDataUrl(url: string): Promise<string | undefined> {
  if (!url) return undefined;
  if (url.startsWith('data:image/')) return url;
  const cached = productRefImageCache.get(url);
  if (cached) return cached;

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      if (/^https?:\/\//i.test(url)) {
        el.crossOrigin = 'anonymous';
      }
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat gambar referensi produk'));
      el.src = url;
    });

    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return undefined;

    const scale = Math.min(1, PRODUCT_REF_MAX_DIM / Math.max(w, h));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, targetW, targetH);

    let dataUrl = canvas.toDataURL('image/webp', 0.72);
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.74);
    }
    productRefImageCache.set(url, dataUrl);
    return dataUrl;
  } catch {
    return undefined;
  }
}

function inferCategoryBadge(product: Product): string {
  const cat = getProductSwapCategory(product);
  switch (cat) {
    case 'headwear':
      return 'HEADWEAR';
    case 'bag':
      return 'TAS';
    case 'jewelry':
      return 'PERHIASAN';
    case 'watch':
      return 'JAM TANGAN';
    case 'top':
      return 'BAJU';
    case 'bottom':
      return 'CELANA';
    case 'shoes':
      return 'SEPATU';
    case 'skincare':
      return 'SKINCARE';
    case 'tools':
      return 'TOOLS';
    default:
      return 'AKSESORI';
  }
}

function getInitialLookGender(
  product: Product,
  savedPref?: 'pria' | 'wanita' | 'unisex'
): 'pria' | 'wanita' {
  if (savedPref === 'pria' || savedPref === 'wanita') return savedPref;
  return product.category === 'WANITA' ? 'wanita' : 'pria';
}

export function StyleMixMatchModal({
  isOpen,
  onClose,
  product,
  products,
  selectedSize,
}: StyleMixMatchModalProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const {
    cartItems,
    addToCart,
    toggleCartSelect,
    showToast,
    setSelectedSize,
    buyerProfile,
    defaultAddress,
  } = useStore();

  const savedOrchestra = useMemo(
    () => (isOpen ? loadSavedOrchestraProfile(user?.id) : null),
    [user?.id, isOpen]
  );

  const isMember = Boolean(user);
  const memberPhoto = savedOrchestra?.photoDataUrl || null;

  const [gender, setGender] = useState<'pria' | 'wanita'>(() =>
    getInitialLookGender(product, savedOrchestra?.genderPreference)
  );
  const [heightCm, setHeightCm] = useState<string>(() =>
    String(
      savedOrchestra?.heightCm ||
        (getInitialLookGender(product, savedOrchestra?.genderPreference) === 'wanita' ? 162 : 173)
    )
  );
  const [weightKg, setWeightKg] = useState<string>(() =>
    String(
      savedOrchestra?.weightKg ||
        (getInitialLookGender(product, savedOrchestra?.genderPreference) === 'wanita' ? 53 : 66)
    )
  );

  const [loading, setLoading] = useState(false);
  const [renderingPhoto, setRenderingPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lookResult, setLookResult] = useState<LookStylistResult | null>(null);
  const [renderedLookImageUrl, setRenderedLookImageUrl] = useState<string | null>(null);
  const [activeSlot, setActiveSlot] = useState<number | null>(null);
  const [cartPickerSlot, setCartPickerSlot] = useState<number | null>(null);
  const [slotOverrides, setSlotOverrides] = useState<Record<number, string>>({});
  const [checkedSlotIndices, setCheckedSlotIndices] = useState<Set<number>>(
    () => new Set([0, 1, 2, 3])
  );
  const [orderSettings, setOrderSettings] = useState(DEFAULT_ADMIN_SETTINGS.orders);

  const lastAutoKeyRef = useRef<string>('');
  const visualCacheRef = useRef<Map<string, string | null>>(new Map());
  const visualReqSeqRef = useRef<number>(0);

  const productsById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const parsedHeight = Math.min(220, Math.max(130, Math.round(Number(heightCm) || 170)));
  const parsedWeight = Math.min(180, Math.max(30, Math.round(Number(weightKg) || 64)));
  const liveTbBb = useMemo(
    () => calculateRecommendedSize(parsedHeight, parsedWeight),
    [parsedHeight, parsedWeight]
  );

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    fetchStoreSettingsDb()
      .then((raw) => {
        if (!active || !raw) return;
        const merged = mergeAdminSettings(raw as Partial<typeof DEFAULT_ADMIN_SETTINGS>);
        setOrderSettings(merged.orders);
      })
      .catch(() => {
        // Fallback safely to DEFAULT_ADMIN_SETTINGS.orders
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  const runLookGeneration = useCallback(
    async (
      targetGender: 'pria' | 'wanita',
      targetH: number,
      targetW: number,
      overrideMemberPhoto?: string | null
    ) => {
      setLoading(true);
      setError(null);
      setCartPickerSlot(null);
      setRenderedLookImageUrl(null);

      try {
        const token = await getSupabaseAccessToken();
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }

        const sanitizedCatalog: LookStylistCatalogItem[] = products.map((p) => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          category: p.category,
          filterTags: p.filterTags,
          price: p.price,
          colorway: p.colorway,
          fabricSpec: p.fabricSpec,
          fitSilhouette: p.fitSilhouette,
          soldOut: p.soldOut,
        }));

        const res = await fetch('/api/ai-look-stylist', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            targetProductId: product.id,
            gender: targetGender,
            heightCm: targetH,
            weightKg: targetW,
            memberPhotoDataUrl: overrideMemberPhoto || undefined,
            orchestraTheme: savedOrchestra?.harmonyTheme,
            catalog: sanitizedCatalog,
            skipImageGeneration: true,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as Partial<LookStylistResult> & {
          error?: string;
        };

        if (!res.ok || !Array.isArray(data.recommendedProductIds)) {
          setError(data.error || 'Gagal menyusun padu padan AI.');
          return;
        }

        setLookResult(data as LookStylistResult);
        setSlotOverrides({});
        setActiveSlot(null);
      } catch {
        setError('Koneksi ke fitur Padu Padan AI terputus. Coba ulang sebentar lagi.');
      } finally {
        setLoading(false);
      }
    },
    [product.id, products, savedOrchestra?.harmonyTheme]
  );

  // Sync defaults & run initial AI Look when modal opens for a product
  useEffect(() => {
    if (!isOpen) return;
    const initialGender = getInitialLookGender(product, savedOrchestra?.genderPreference);
    const initialH =
      savedOrchestra?.heightCm || (initialGender === 'wanita' ? 162 : 173);
    const initialW =
      savedOrchestra?.weightKg || (initialGender === 'wanita' ? 53 : 66);

    setGender(initialGender);
    setHeightCm(String(initialH));
    setWeightKg(String(initialW));
    setSlotOverrides({});
    setCartPickerSlot(null);
    setActiveSlot(null);

    const openKey = `${product.id}::${user?.id || 'guest'}::${Boolean(memberPhoto)}`;
    if (lastAutoKeyRef.current !== openKey) {
      lastAutoKeyRef.current = openKey;
      void runLookGeneration(initialGender, initialH, initialW, memberPhoto);
    }
  }, [isOpen, product, savedOrchestra, user?.id, memberPhoto, runLookGeneration]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const baseRecommendedIds = useMemo(() => {
    if (lookResult?.recommendedProductIds?.length) {
      return lookResult.recommendedProductIds;
    }
    const targetSegment = gender === 'wanita' ? 'WANITA' : 'PRIA';
    const peers = products
      .filter(
        (p) =>
          p.id !== product.id &&
          !p.soldOut &&
          (p.category === targetSegment || p.category === 'UNISEX')
      )
      .slice(0, 3)
      .map((p) => p.id);
    return [product.id, ...peers];
  }, [lookResult?.recommendedProductIds, gender, products, product.id]);

  const recommendedSignature = baseRecommendedIds.slice(0, 4).join('|');
  useEffect(() => {
    const count = Math.min(4, baseRecommendedIds.length);
    setCheckedSlotIndices(new Set(Array.from({ length: count }, (_, idx) => idx)));
    setActiveSlot(null);
  }, [recommendedSignature, baseRecommendedIds.length]);

  const displaySlots = useMemo(() => {
    return baseRecommendedIds
      .slice(0, 4)
      .map((aiId, idx) => {
        const overrideId = slotOverrides[idx];
        const resolved = productsById.get(overrideId || aiId) || productsById.get(aiId);
        if (!resolved) return null;
        return {
          slotIndex: idx,
          product: resolved,
          isTargetProduct: resolved.id === product.id && !overrideId,
          isSwappedFromCart: Boolean(overrideId),
        };
      })
      .filter((item): item is NonNullable<typeof item> => Boolean(item));
  }, [baseRecommendedIds, slotOverrides, productsById, product.id]);

  const checkedSlots = useMemo(
    () => displaySlots.filter((slot) => checkedSlotIndices.has(slot.slotIndex)),
    [displaySlots, checkedSlotIndices]
  );

  // Visual composition: checked products + auto modesty base garment for top/bottom if unchecked
  const visualComposition = useMemo(
    () =>
      resolveLookVisualComposition({
        checkedProducts: checkedSlots.map((s) => s.product),
        allProducts: products,
        gender,
      }),
    [checkedSlots, products, gender]
  );

  const visualSyncKey = useMemo(() => {
    const wornSig = visualComposition.wornItems
      .map((w) => `${w.product.id}:${w.isModestyFallback ? 'm' : 'c'}`)
      .join(',');
    const exclSig = visualComposition.excludedCategories.join(',');
    return `${gender}|${parsedHeight}|${parsedWeight}|${Boolean(memberPhoto)}|${wornSig}|${exclSig}`;
  }, [gender, parsedHeight, parsedWeight, memberPhoto, visualComposition]);

  // Re-render photo whenever checked products, cart swap, or gender/TB/BB change
  useEffect(() => {
    if (!isOpen || loading) return;

    if (visualCacheRef.current.has(visualSyncKey)) {
      setRenderedLookImageUrl(visualCacheRef.current.get(visualSyncKey) || null);
      setRenderingPhoto(false);
      return;
    }

    const reqSeq = ++visualReqSeqRef.current;
    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      void (async () => {
        setRenderingPhoto(true);
        try {
          const wornItemsPayload: LookVisualReferenceItem[] = await Promise.all(
            visualComposition.wornItems.map(async (item) => {
              const imageDataUrl = await loadProductImageAsDataUrl(item.product.image);
              return {
                productId: item.product.id,
                name: item.product.name,
                categoryRole: item.category,
                colorway: item.product.colorway,
                imageDataUrl,
                isModestyFallback: item.isModestyFallback,
              };
            })
          );

          if (controller.signal.aborted || visualReqSeqRef.current !== reqSeq) return;

          const token = await getSupabaseAccessToken();
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (token) {
            headers.Authorization = `Bearer ${token}`;
          }

          const res = await fetch('/api/ai-look-stylist', {
            method: 'POST',
            headers,
            signal: controller.signal,
            body: JSON.stringify({
              targetProductId: product.id,
              gender,
              heightCm: parsedHeight,
              weightKg: parsedWeight,
              memberPhotoDataUrl: memberPhoto || undefined,
              renderOnly: true,
              wornItems: wornItemsPayload,
              excludedCategories: visualComposition.excludedCategories,
            }),
          });

          if (controller.signal.aborted || visualReqSeqRef.current !== reqSeq) return;

          const data = (await res.json().catch(() => ({}))) as Partial<LookStylistResult>;
          const generatedUrl =
            res.ok && typeof data.generatedImageDataUrl === 'string'
              ? data.generatedImageDataUrl
              : null;

          visualCacheRef.current.set(visualSyncKey, generatedUrl);
          setRenderedLookImageUrl(generatedUrl);
        } catch {
          // Aborted or network issue — keep fallback visual seamlessly
        } finally {
          if (!controller.signal.aborted && visualReqSeqRef.current === reqSeq) {
            setRenderingPhoto(false);
          }
        }
      })();
    }, 520);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    isOpen,
    loading,
    visualSyncKey,
    visualComposition,
    product.id,
    gender,
    parsedHeight,
    parsedWeight,
    memberPhoto,
  ]);

  // Unique cart products available for swapping
  const cartSwapOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: Array<{ product: Product; size: GarmentSize; color?: string }> = [];
    for (const item of cartItems) {
      if (seen.has(item.productId)) continue;
      const p = productsById.get(item.productId);
      if (!p) continue;
      seen.add(item.productId);
      options.push({ product: p, size: item.size, color: item.selectedColor });
    }
    return options;
  }, [cartItems, productsById]);

  const savedAddress = useMemo(
    () => defaultAddress || (buyerProfile && buyerProfile.address ? buyerProfile : null),
    [defaultAddress, buyerProfile]
  );
  const hasSavedAddress = hasSavedShippingAddress(defaultAddress, buyerProfile);

  const pricing = useMemo(
    () =>
      calculateMixMatchPricing({
        checkedProducts: checkedSlots.map((s) => s.product),
        hasSavedAddress,
        shippingConfig: orderSettings,
      }),
    [checkedSlots, hasSavedAddress, orderSettings]
  );

  // Dynamic product-link coordinates synced strictly to checked items & product categories
  const dynamicHotspotMap = useMemo(
    () =>
      computeDynamicHotspots(
        checkedSlots.map((slot) => ({ slotIndex: slot.slotIndex, product: slot.product }))
      ),
    [checkedSlots]
  );

  const handleToggleSlotCheck = (slotIndex: number) => {
    setCheckedSlotIndices((prev) => {
      const next = new Set(prev);
      if (next.has(slotIndex)) {
        next.delete(slotIndex);
        if (activeSlot === slotIndex) {
          setActiveSlot(null);
        }
        if (cartPickerSlot === slotIndex) {
          setCartPickerSlot(null);
        }
      } else {
        next.add(slotIndex);
      }
      return next;
    });
  };

  // Left panel hero visual:
  // 1) Gemini AI generated look matching exact checked product photos (+ modesty fallback if needed)
  // 2) Logged-in member's Orkestra AI photo
  // 3) Gender-matched studio full-body lookbook photo
  const leftLookImageSrc = useMemo(() => {
    if (renderedLookImageUrl) return renderedLookImageUrl;
    if (lookResult?.generatedImageDataUrl) return lookResult.generatedImageDataUrl;
    if (memberPhoto) return memberPhoto;
    return gender === 'wanita' ? LOOK_MODEL_WANITA_IMAGE : LOOK_MODEL_PRIA_IMAGE;
  }, [renderedLookImageUrl, lookResult?.generatedImageDataUrl, memberPhoto, gender]);

  const handleProceedSelectedLook = () => {
    if (checkedSlots.length === 0) {
      showToast('Pilih minimal 1 produk untuk melanjutkan.');
      return;
    }

    const preferredSize = (lookResult?.recommendedSize || liveTbBb.size || selectedSize) as GarmentSize;
    if (['S', 'M', 'L', 'XL'].includes(preferredSize)) {
      setSelectedSize(preferredSize);
    }

    let addedCount = 0;
    const existingCartByProduct = new Map(cartItems.map((c) => [c.productId, c]));

    for (const slot of checkedSlots) {
      if (slot.product.soldOut) continue;
      const existing = existingCartByProduct.get(slot.product.id);
      if (!existing) {
        addToCart(slot.product, preferredSize, 1, slot.product.colorway);
        addedCount++;
      } else if (!existing.selected) {
        toggleCartSelect(existing.productId, existing.size, existing.selectedColor);
      }
    }

    if (addedCount > 0) {
      showToast(`${addedCount} produk pilihan ditambahkan ke keranjang.`);
    } else {
      showToast('Produk yang dipilih sudah siap di keranjang Anda.');
    }
    onClose();
    navigate('/keranjang');
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Padu Padan AI"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl bg-surface-white rounded-2xl shadow-2xl border border-border-subtle overflow-hidden my-auto flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Clean Compact Control Bar */}
        <div className="px-4 sm:px-6 py-3 border-b border-border-subtle bg-surface-container-low/70 flex items-center justify-between gap-3 flex-wrap shrink-0">
          <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
            <div className="inline-flex rounded-lg bg-surface-white border border-border-subtle p-0.5">
              {(['pria', 'wanita'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={gender === g}
                  onClick={() => setGender(g)}
                  className={`px-3 h-8 rounded-md font-display text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    gender === g
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-1.5 text-xs bg-surface-white border border-border-subtle rounded-lg px-2.5 h-9">
              <span className="font-mono text-[10px] uppercase text-text-muted">TB</span>
              <input
                type="number"
                min={130}
                max={220}
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                className="w-12 font-mono text-xs font-bold text-on-surface bg-transparent focus:outline-none tabular-nums"
              />
              <span className="font-mono text-[10px] text-text-muted">cm</span>
            </label>

            <label className="inline-flex items-center gap-1.5 text-xs bg-surface-white border border-border-subtle rounded-lg px-2.5 h-9">
              <span className="font-mono text-[10px] uppercase text-text-muted">BB</span>
              <input
                type="number"
                min={30}
                max={180}
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="w-10 font-mono text-xs font-bold text-on-surface bg-transparent focus:outline-none tabular-nums"
              />
              <span className="font-mono text-[10px] text-text-muted">kg</span>
            </label>

            <button
              type="button"
              disabled={loading}
              onClick={() => void runLookGeneration(gender, parsedHeight, parsedWeight, memberPhoto)}
              className="h-9 px-3.5 rounded-lg bg-primary text-on-primary hover:bg-primary-container font-display text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-volt-accent" aria-hidden="true" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-volt-accent" aria-hidden="true" />
              )}
              <span>{isMember && memberPhoto ? 'Sesuaikan Look' : 'Generate AI'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            {isMember && (
              <Link
                to="/orkestra-gaya"
                onClick={onClose}
                className="font-mono text-[11px] font-bold text-secondary hover:underline inline-flex items-center gap-1"
              >
                <span>{memberPhoto ? 'Perbarui Foto' : 'Foto Orkestra AI'}</span>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </Link>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup Padu Padan AI"
              className="w-9 h-9 rounded-xl bg-surface-white border border-border-subtle flex items-center justify-center text-on-surface hover:bg-surface-container shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Two-Column Editorial Layout */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1">
          {error && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-xl bg-crimson-danger/10 border border-crimson-danger/25 text-crimson-danger text-xs font-semibold"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* LEFT PANEL: Full-Body Look Photo synced with Checked Products + Direct Product Links (no +) */}
            <div className="lg:col-span-7 flex flex-col gap-3">
              <div
                onClick={() => setActiveSlot(null)}
                className="relative w-full aspect-[4/3] sm:aspect-[4/4] lg:aspect-[10/9] rounded-xl overflow-hidden bg-[#EAE8E3] border border-border-subtle/70"
              >
                <ResilientImage
                  src={leftLookImageSrc}
                  alt={`Visual padu padan AI untuk ${gender} ${parsedHeight} cm ${parsedWeight} kg`}
                  className="w-full h-full object-cover object-top"
                  fallbackLabel="OerbanStore Look"
                />

                {loading && (
                  <div className="absolute inset-0 bg-surface-white/65 backdrop-blur-xs flex flex-col items-center justify-center gap-2 z-30">
                    <Loader2 className="w-7 h-7 animate-spin text-primary" />
                    <span className="font-mono text-xs font-bold uppercase tracking-wider text-primary">
                      Meracik Padu Padan AI...
                    </span>
                  </div>
                )}

                {!loading && renderingPhoto && (
                  <div className="absolute top-3 left-3 z-30 px-3 py-1.5 rounded-full bg-primary/90 text-surface-white backdrop-blur-md shadow-md inline-flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-volt-accent" aria-hidden="true" />
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider">
                      Menyesuaikan foto...
                    </span>
                  </div>
                )}

                {/* Direct clickable Product Links positioned dynamically by product category (no + button) */}
                {!loading &&
                  checkedSlots.map((slot) => {
                    const isHighlighted = activeSlot === slot.slotIndex;
                    const pos = dynamicHotspotMap.get(slot.slotIndex) || {
                      top: 42,
                      left: 50,
                      zone: 'top',
                    };
                    const xShift =
                      pos.left <= 34
                        ? '-translate-x-[16%]'
                        : pos.left >= 66
                          ? '-translate-x-[84%]'
                          : '-translate-x-1/2';
                    const yShift =
                      pos.top <= 16
                        ? '-translate-y-[18%]'
                        : pos.top >= 84
                          ? '-translate-y-[82%]'
                          : '-translate-y-1/2';

                    return (
                      <Link
                        key={`product-pin-${slot.slotIndex}-${slot.product.id}`}
                        to={`/produk/${slot.product.slug}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onClose();
                        }}
                        style={{ top: `${pos.top}%`, left: `${pos.left}%` }}
                        aria-label={`Buka halaman produk ${slot.product.name}`}
                        title={`${slot.product.name} · ${formatIDR(slot.product.price)}`}
                        className={`${xShift} ${yShift} absolute max-w-[185px] sm:max-w-[210px] pl-1 pr-2 py-1 rounded-full transition-all duration-200 flex items-center gap-1.5 group ${
                          isHighlighted
                            ? 'z-20 bg-primary/95 text-surface-white ring-2 ring-volt-accent shadow-xl scale-105'
                            : 'z-10 bg-surface-white/92 backdrop-blur-md text-on-surface border border-border-subtle/80 shadow-md hover:z-20 hover:bg-primary hover:text-surface-white hover:ring-2 hover:ring-volt-accent hover:scale-105'
                        }`}
                      >
                        <img
                          src={slot.product.image}
                          alt={slot.product.imageAlt}
                          className={`w-6 h-6 rounded-full object-cover shrink-0 border ${
                            isHighlighted
                              ? 'border-volt-accent/90'
                              : 'border-border-subtle group-hover:border-volt-accent/90'
                          }`}
                        />
                        <span className="font-display text-[11px] font-bold leading-tight truncate">
                          {slot.product.name}
                        </span>
                        <ArrowUpRight
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isHighlighted
                              ? 'text-volt-accent'
                              : 'text-text-muted group-hover:text-volt-accent'
                          }`}
                          aria-hidden="true"
                        />
                      </Link>
                    );
                  })}
              </div>
            </div>

            {/* RIGHT PANEL: Rekomendasi Produk (Checklist + Scrollable + Category-Matched Swap) + Stylist Note + Dynamic Price + Lanjutkan */}
            <div className="lg:col-span-5 flex flex-col justify-between gap-4 min-h-0">
              <div className="flex flex-col min-h-0">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-border-subtle">
                  <h3 className="font-display text-sm font-bold uppercase tracking-wider text-on-surface">
                    Rekomendasi Produk
                  </h3>
                  <span className="font-mono text-[11px] font-semibold text-text-muted tabular-nums">
                    {checkedSlots.length}/{displaySlots.length} dipilih
                  </span>
                </div>

                <div className="max-h-[250px] sm:max-h-[290px] overflow-y-auto pr-1 border-b border-border-subtle divide-y divide-border-subtle">
                  {displaySlots.map((slot) => {
                    const isChecked = checkedSlotIndices.has(slot.slotIndex);
                    const isActive = isChecked && activeSlot === slot.slotIndex;
                    const isPickingCart = cartPickerSlot === slot.slotIndex;
                    const slotCategory = getProductSwapCategory(slot.product);
                    const slotCategoryLabel = getProductSwapCategoryLabel(slotCategory);
                    const matchingCartOptions = filterCartOptionsBySameCategory(
                      slot.product,
                      cartSwapOptions
                    );

                    return (
                      <div
                        key={`slot-${slot.slotIndex}-${slot.product.id}`}
                        className={`transition-colors ${
                          isActive
                            ? 'bg-volt-accent/55'
                            : isChecked
                              ? 'bg-surface-white hover:bg-surface-container-low/60'
                              : 'bg-surface-container-low/40 opacity-65 hover:opacity-90'
                        }`}
                      >
                        <div
                          role="button"
                          tabIndex={0}
                          onClick={() => {
                            if (!isChecked) {
                              handleToggleSlotCheck(slot.slotIndex);
                            }
                            setActiveSlot(slot.slotIndex);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              if (!isChecked) {
                                handleToggleSlotCheck(slot.slotIndex);
                              }
                              setActiveSlot(slot.slotIndex);
                            }
                          }}
                          className="p-3 flex items-center gap-3 cursor-pointer"
                        >
                          <label
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center justify-center min-w-[24px] min-h-[24px] cursor-pointer shrink-0"
                            aria-label={`${isChecked ? 'Batalkan pilihan' : 'Pilih'} ${slot.product.name}`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleToggleSlotCheck(slot.slotIndex)}
                              className="sr-only peer"
                            />
                            <span
                              aria-hidden="true"
                              className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary ${
                                isChecked
                                  ? 'bg-primary border-primary text-volt-accent'
                                  : 'bg-surface-white border-on-surface-variant hover:border-primary'
                              }`}
                            >
                              {isChecked && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                            </span>
                          </label>

                          <div className="w-12 h-14 rounded-lg overflow-hidden bg-surface-container border border-border-subtle/60 shrink-0">
                            <ResilientImage
                              src={slot.product.image}
                              alt={slot.product.imageAlt}
                              className="w-full h-full object-cover"
                              fallbackLabel={slot.product.name}
                            />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">
                                {inferCategoryBadge(slot.product)}
                              </span>
                              {slot.isTargetProduct && (
                                <span className="px-1.5 py-0.2 rounded bg-primary text-volt-accent font-mono text-[9px] font-bold uppercase">
                                  Dilihat
                                </span>
                              )}
                              {slot.isSwappedFromCart && (
                                <span className="px-1.5 py-0.2 rounded bg-secondary text-on-primary font-mono text-[9px] font-bold uppercase">
                                  Keranjang
                                </span>
                              )}
                            </div>

                            <p className="font-display text-xs sm:text-sm font-bold text-on-surface truncate mt-0.5">
                              {slot.product.name}
                            </p>
                            <p className="font-mono text-xs font-semibold text-on-surface-variant tabular-nums">
                              {formatIDR(slot.product.price)}
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {slot.isSwappedFromCart && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSlotOverrides((prev) => {
                                    const next = { ...prev };
                                    delete next[slot.slotIndex];
                                    return next;
                                  });
                                  setCartPickerSlot(null);
                                }}
                                title="Kembalikan pilihan AI"
                                aria-label="Kembalikan rekomendasi AI"
                                className="w-8 h-8 rounded-lg bg-surface-white/90 border border-border-subtle flex items-center justify-center text-on-surface-variant hover:text-primary cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!isChecked) {
                                  handleToggleSlotCheck(slot.slotIndex);
                                }
                                setActiveSlot(slot.slotIndex);
                                setCartPickerSlot((prev) =>
                                  prev === slot.slotIndex ? null : slot.slotIndex
                                );
                              }}
                              title={`Ganti ${slotCategoryLabel} dari keranjang belanja`}
                              aria-label={`Ganti ${slot.product.name} dengan produk kategori ${slotCategoryLabel} dari keranjang`}
                              className={`h-8 px-2.5 rounded-lg border font-mono text-[10px] font-bold uppercase inline-flex items-center gap-1 transition-colors cursor-pointer ${
                                isPickingCart
                                  ? 'bg-primary text-on-primary border-primary'
                                  : 'bg-surface-white text-on-surface border-border-subtle hover:border-primary'
                              }`}
                            >
                              <ArrowLeftRight className="w-3 h-3" aria-hidden="true" />
                              <span>Ganti</span>
                            </button>

                            <Link
                              to={`/produk/${slot.product.slug}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                onClose();
                              }}
                              aria-label={`Buka halaman ${slot.product.name}`}
                              title="Lihat Produk"
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-on-surface hover:bg-surface-white/80"
                            >
                              <ArrowRight className="w-4 h-4" />
                            </Link>
                          </div>
                        </div>

                        {/* Inline Cart Replacement Picker — strictly filtered to matching product category */}
                        {isPickingCart && (
                          <div className="px-3 pb-3 pt-1">
                            <div className="p-2.5 rounded-xl bg-surface-white border border-border-subtle shadow-xs flex flex-col gap-2">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-on-surface">
                                  Pilih {slotCategoryLabel} dari Keranjang
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setCartPickerSlot(null)}
                                  className="text-[10px] font-mono text-text-muted hover:text-primary cursor-pointer"
                                >
                                  Tutup
                                </button>
                              </div>

                              {matchingCartOptions.length === 0 ? (
                                <p className="text-[11px] text-on-surface-variant leading-relaxed">
                                  {cartSwapOptions.length === 0
                                    ? `Keranjang belanja masih kosong. Tambahkan produk kategori ${slotCategoryLabel} ke keranjang terlebih dahulu untuk mengganti item ini.`
                                    : `Belum ada produk kategori ${slotCategoryLabel} di keranjang belanja Anda.`}
                                </p>
                              ) : (
                                <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
                                  {matchingCartOptions.map((opt) => {
                                    const isCurrentInSlot = slot.product.id === opt.product.id;
                                    return (
                                      <button
                                        key={opt.product.id}
                                        type="button"
                                        onClick={() => {
                                          setSlotOverrides((prev) => ({
                                            ...prev,
                                            [slot.slotIndex]: opt.product.id,
                                          }));
                                          setCartPickerSlot(null);
                                        }}
                                        className={`w-full p-2 rounded-lg border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                                          isCurrentInSlot
                                            ? 'bg-volt-accent/35 border-primary/40'
                                            : 'bg-surface-container-low/70 border-border-subtle/70 hover:bg-surface-container'
                                        }`}
                                      >
                                        <img
                                          src={opt.product.image}
                                          alt={opt.product.imageAlt}
                                          className="w-9 h-9 rounded-md object-cover shrink-0"
                                        />
                                        <div className="min-w-0 flex-1">
                                          <p className="font-display text-xs font-bold text-on-surface truncate">
                                            {opt.product.name}
                                          </p>
                                          <p className="font-mono text-[10px] text-text-muted">
                                            Size {opt.size}
                                            {opt.color ? ` · ${opt.color}` : ''} ·{' '}
                                            {formatIDR(opt.product.price)}
                                          </p>
                                        </div>
                                        {isCurrentInSlot && (
                                          <Check className="w-3.5 h-3.5 text-primary shrink-0" />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Stylist Note + Price + Lanjutkan Footer */}
              <div className="flex flex-col gap-3">
                {lookResult?.stylistNote && !loading && (
                  <div className="p-3 rounded-xl bg-surface-container-low border border-border-subtle/80">
                    <p className="text-[11px] sm:text-xs text-on-surface leading-relaxed">
                      <span className="font-mono font-bold uppercase text-secondary mr-1.5">
                        Stylist Note:
                      </span>
                      {lookResult.stylistNote}
                    </p>
                  </div>
                )}

                <div className="pt-1 flex items-center justify-between gap-4 flex-wrap">
                  <div className="flex flex-col">
                    <span className="font-display text-2xl font-bold text-on-surface tabular-nums leading-tight">
                      {formatIDR(pricing.total)}
                    </span>
                    <span className="font-mono text-[10px] text-text-muted mt-0.5">
                      {checkedSlots.length === 0
                        ? 'Pilih minimal 1 produk'
                        : pricing.shippingApplied
                          ? pricing.isFreeShipping
                            ? `Gratis ongkir${savedAddress?.city ? ` · ${savedAddress.city}` : ''}`
                            : `Termasuk ongkir ${formatIDR(pricing.shippingCost)}${savedAddress?.city ? ` · ${savedAddress.city}` : ''}`
                          : `${checkedSlots.length} produk dipilih`}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={checkedSlots.length === 0}
                    onClick={handleProceedSelectedLook}
                    className="h-12 px-6 rounded-xl bg-primary text-on-primary hover:bg-primary-container font-display text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-md active:scale-95 transition-all cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <span>Lanjutkan</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
