import type { BuyerProfile, Product, SavedAddress } from '../types.ts';
import {
  FREE_SHIPPING_THRESHOLD,
  INSTANT_SHIPPING_COST,
  REGULER_SHIPPING_COST,
  calculateRegulerShippingCost,
} from './checkout.ts';

export interface HotspotPosition {
  top: number;
  left: number;
  zone: string;
}

export type ProductSwapCategory =
  | 'headwear'
  | 'top'
  | 'bottom'
  | 'shoes'
  | 'bag'
  | 'watch'
  | 'jewelry'
  | 'skincare'
  | 'perfume'
  | 'tools'
  | 'accessory';

export interface MixMatchShippingConfig {
  regulerEnabled?: boolean;
  regulerCost?: number;
  instantEnabled?: boolean;
  instantCost?: number;
  freeShippingMinSubtotal?: number;
}

export interface MixMatchPricingSummary {
  subtotal: number;
  shippingCost: number;
  total: number;
  shippingApplied: boolean;
  isFreeShipping: boolean;
}

export interface ResolvedVisualItem<T extends Pick<Product, 'id' | 'name' | 'slug' | 'filterTags' | 'category' | 'colorway'>> {
  product: T;
  category: ProductSwapCategory;
  isModestyFallback: boolean;
}

export interface LookVisualComposition<T extends Pick<Product, 'id' | 'name' | 'slug' | 'filterTags' | 'category' | 'colorway'>> {
  wornItems: Array<ResolvedVisualItem<T>>;
  excludedCategories: ProductSwapCategory[];
  modestyFallbackTop: T | null;
  modestyFallbackBottom: T | null;
}

const OPTIONAL_VISUAL_CATEGORIES: ReadonlyArray<ProductSwapCategory> = [
  'headwear',
  'shoes',
  'bag',
  'watch',
  'jewelry',
  'skincare',
  'perfume',
  'tools',
];

const SWAP_CATEGORY_LABELS: Record<ProductSwapCategory, string> = {
  headwear: 'Topi / Headwear',
  top: 'Baju / Atasan',
  bottom: 'Celana / Bawahan',
  shoes: 'Sepatu',
  bag: 'Tas',
  watch: 'Jam Tangan',
  jewelry: 'Perhiasan',
  skincare: 'Skincare',
  perfume: 'Parfum',
  tools: 'Tools',
  accessory: 'Aksesori',
};

const FALLBACK_COORDS: ReadonlyArray<{ top: number; left: number; zone: string }> = [
  { top: 14, left: 50, zone: 'fallback-1' },
  { top: 39, left: 53, zone: 'fallback-2' },
  { top: 55, left: 36, zone: 'fallback-3' },
  { top: 72, left: 49, zone: 'fallback-4' },
];

const COLLISION_OFFSETS: ReadonlyArray<{ dTop: number; dLeft: number }> = [
  { dTop: 0, dLeft: 14 },
  { dTop: 0, dLeft: -14 },
  { dTop: 10, dLeft: 10 },
  { dTop: -10, dLeft: -10 },
  { dTop: 12, dLeft: 0 },
  { dTop: -12, dLeft: 0 },
  { dTop: 10, dLeft: -14 },
  { dTop: -10, dLeft: 14 },
];

function clampPercent(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Mengklasifikasikan kategori spesifik produk untuk pencocokan fitur Ganti
 * dan sinkronisasi visual pakaian/aksesoris.
 */
export function getProductSwapCategory(
  product: Pick<Product, 'name' | 'slug' | 'filterTags'>
): ProductSwapCategory {
  const text = `${product.name} ${product.slug}`.toLowerCase();
  const tags = product.filterTags || [];

  if (
    text.includes('cap') ||
    text.includes('bucket') ||
    text.includes('hat') ||
    text.includes('topi') ||
    text.includes('beanie')
  ) {
    return 'headwear';
  }

  if (
    tags.includes('Parfum') ||
    text.includes('parfum') ||
    text.includes('perfume') ||
    text.includes('extrait') ||
    text.includes('cologne')
  ) {
    return 'perfume';
  }

  if (
    tags.includes('Skincare') ||
    text.includes('serum') ||
    text.includes('sunscreen') ||
    text.includes('facewash') ||
    text.includes('facial wash')
  ) {
    return 'skincare';
  }

  if (
    tags.includes('Tools') ||
    text.includes('guasha') ||
    text.includes('gua sha') ||
    text.includes('roller') ||
    text.includes('brush') ||
    text.includes('trimmer') ||
    text.includes('steamer')
  ) {
    return 'tools';
  }

  if (
    text.includes('necklace') ||
    text.includes('kalung') ||
    text.includes('pendant') ||
    text.includes('chain') ||
    text.includes('earring') ||
    text.includes('ring')
  ) {
    return 'jewelry';
  }

  if (
    tags.includes('Sepatu') ||
    text.includes('sneaker') ||
    text.includes('shoe') ||
    text.includes('sepatu') ||
    text.includes('loafer') ||
    text.includes('boots')
  ) {
    return 'shoes';
  }

  if (
    tags.includes('Celana') ||
    tags.includes('Bottoms') ||
    text.includes('cargo') ||
    text.includes('pants') ||
    text.includes('trouser') ||
    text.includes('celana') ||
    text.includes('jeans')
  ) {
    return 'bottom';
  }

  if (
    text.includes('bag') ||
    text.includes('sling') ||
    text.includes('tote') ||
    text.includes('satchel') ||
    text.includes('backpack') ||
    text.includes('tas')
  ) {
    return 'bag';
  }

  if (text.includes('watch') || text.includes('jam')) {
    return 'watch';
  }

  if (
    tags.includes('Baju') ||
    tags.includes('Outerwear') ||
    tags.includes('Tees') ||
    text.includes('tee') ||
    text.includes('shirt') ||
    text.includes('jacket') ||
    text.includes('hoodie') ||
    text.includes('baju') ||
    text.includes('kaos')
  ) {
    return 'top';
  }

  return 'accessory';
}

export function getProductSwapCategoryLabel(category: ProductSwapCategory): string {
  return SWAP_CATEGORY_LABELS[category];
}

/**
 * Menyaring opsi pengganti dari keranjang agar HANYA menampilkan produk
 * dengan kategori yang sama persis dengan barang yang hendak diganti.
 */
export function filterCartOptionsBySameCategory<
  T extends { product: Pick<Product, 'name' | 'slug' | 'filterTags'> },
>(slotProduct: Pick<Product, 'name' | 'slug' | 'filterTags'>, cartOptions: T[]): T[] {
  const targetCategory = getProductSwapCategory(slotProduct);
  return cartOptions.filter((opt) => getProductSwapCategory(opt.product) === targetCategory);
}

/**
 * Memilih pakaian dasar (base layer) yang cocok dari daftar katalog hanya untuk
 * menghindari sensor ketika baju atau celana tidak sedang diceklist.
 */
function pickModestyBaseGarment<
  T extends Pick<Product, 'id' | 'name' | 'slug' | 'filterTags' | 'category' | 'colorway'> & {
    soldOut?: boolean;
  },
>(allProducts: T[], category: 'top' | 'bottom', gender: 'pria' | 'wanita'): T | null {
  const targetSegment = gender === 'wanita' ? 'WANITA' : 'PRIA';
  const matchingCategory = allProducts.filter((p) => getProductSwapCategory(p) === category);
  if (matchingCategory.length === 0) return null;

  const scoreCandidate = (p: T): number => {
    let score = 0;
    if (!p.soldOut) score += 100;
    if (p.category === targetSegment) score += 50;
    else if (p.category === 'UNISEX') score += 30;
    const text = `${p.name} ${p.slug}`.toLowerCase();
    if (category === 'top') {
      // Utamakan kaos/kemeja dasar sebagai lapisan dalam dibanding jaket/hoodie berat
      if (p.filterTags.includes('Tees') || text.includes('tee') || text.includes('kaos')) {
        score += 25;
      } else if (text.includes('shirt') || text.includes('poplin')) {
        score += 18;
      } else if (text.includes('jacket') || text.includes('hoodie')) {
        score -= 10;
      }
    }
    return score;
  };

  return [...matchingCategory].sort((a, b) => scoreCandidate(b) - scoreCandidate(a))[0] || null;
}

/**
 * Menyusun daftar produk yang wajib dipakai pada visual model:
 * - Semua produk yang diceklist dipakai persis sesuai produknya.
 * - Produk lain yang tidak diceklist tidak dipakai (masuk excludedCategories).
 * - Khusus baju & celana: jika tidak diceklist, otomatis mencari pakaian dasar
 *   dari katalog yang cocok semata-mata untuk menghindari sensor.
 */
export function resolveLookVisualComposition<
  T extends Pick<Product, 'id' | 'name' | 'slug' | 'filterTags' | 'category' | 'colorway'> & {
    soldOut?: boolean;
  },
>(params: {
  checkedProducts: T[];
  allProducts: T[];
  gender: 'pria' | 'wanita';
}): LookVisualComposition<T> {
  const { checkedProducts, allProducts, gender } = params;
  const wornItems: Array<ResolvedVisualItem<T>> = [];
  const presentCategories = new Set<ProductSwapCategory>();

  for (const prod of checkedProducts) {
    const category = getProductSwapCategory(prod);
    presentCategories.add(category);
    wornItems.push({
      product: prod,
      category,
      isModestyFallback: false,
    });
  }

  let modestyFallbackTop: T | null = null;
  if (!presentCategories.has('top')) {
    modestyFallbackTop = pickModestyBaseGarment(allProducts, 'top', gender);
    if (modestyFallbackTop) {
      presentCategories.add('top');
      wornItems.push({
        product: modestyFallbackTop,
        category: 'top',
        isModestyFallback: true,
      });
    }
  }

  let modestyFallbackBottom: T | null = null;
  if (!presentCategories.has('bottom')) {
    modestyFallbackBottom = pickModestyBaseGarment(allProducts, 'bottom', gender);
    if (modestyFallbackBottom) {
      presentCategories.add('bottom');
      wornItems.push({
        product: modestyFallbackBottom,
        category: 'bottom',
        isModestyFallback: true,
      });
    }
  }

  const excludedCategories = OPTIONAL_VISUAL_CATEGORIES.filter(
    (cat) => !presentCategories.has(cat)
  );

  return {
    wornItems,
    excludedCategories,
    modestyFallbackTop,
    modestyFallbackBottom,
  };
}

/**
 * Menentukan koordinat hotspot dasar secara dinamis berdasarkan kategori & jenis produk.
 */
export function getBaseHotspotForProduct(
  product: Pick<Product, 'name' | 'slug' | 'filterTags'>,
  fallbackIndex = 0
): HotspotPosition {
  const text = `${product.name} ${product.slug}`.toLowerCase();
  const category = getProductSwapCategory(product);

  switch (category) {
    case 'headwear':
      return { top: 12, left: 50, zone: 'headwear' };
    case 'skincare':
      return { top: 20, left: 47, zone: 'skincare' };
    case 'perfume':
      return { top: 32, left: 66, zone: 'perfume' };
    case 'tools':
      if (
        text.includes('guasha') ||
        text.includes('gua sha') ||
        text.includes('roller') ||
        text.includes('brush') ||
        text.includes('trimmer')
      ) {
        return { top: 23, left: 59, zone: 'grooming-tools' };
      }
      return { top: 46, left: 73, zone: 'tools' };
    case 'jewelry':
      return { top: 28, left: 50, zone: 'jewelry' };
    case 'shoes':
      return { top: 88, left: 49, zone: 'footwear' };
    case 'bottom':
      return { top: 70, left: 50, zone: 'bottoms' };
    case 'bag':
      return { top: 53, left: 33, zone: 'bag' };
    case 'watch':
      return { top: 54, left: 67, zone: 'watch' };
    case 'top':
      if (
        product.filterTags?.includes('Outerwear') ||
        text.includes('jacket') ||
        text.includes('hoodie') ||
        text.includes('coat')
      ) {
        return { top: 38, left: 46, zone: 'outerwear' };
      }
      return { top: 41, left: 54, zone: 'top' };
    case 'accessory':
      return { top: 48, left: 36, zone: 'accessory' };
    default:
      return FALLBACK_COORDS[fallbackIndex % FALLBACK_COORDS.length];
  }
}

/**
 * Menghitung posisi dinamis untuk daftar item yang sedang diceklist,
 * sembari mencegah hotspot saling bertumpuk di sekitar zona kategorinya.
 */
export function computeDynamicHotspots(
  checkedItems: Array<{ slotIndex: number; product: Pick<Product, 'name' | 'slug' | 'filterTags'> }>
): Map<number, HotspotPosition> {
  const result = new Map<number, HotspotPosition>();
  const used: Array<{ top: number; left: number }> = [];

  checkedItems.forEach((item, idx) => {
    const base = getBaseHotspotForProduct(item.product, idx);
    let top = base.top;
    let left = base.left;

    const hasCollision = (t: number, l: number) =>
      used.some((u) => Math.abs(u.top - t) < 12 && Math.abs(u.left - l) < 16);

    if (hasCollision(top, left)) {
      let resolved = false;
      for (const offset of COLLISION_OFFSETS) {
        const candidateTop = clampPercent(base.top + offset.dTop, 10, 90);
        const candidateLeft = clampPercent(base.left + offset.dLeft, 16, 84);
        if (!hasCollision(candidateTop, candidateLeft)) {
          top = candidateTop;
          left = candidateLeft;
          resolved = true;
          break;
        }
      }
      if (!resolved) {
        const fallback = FALLBACK_COORDS[idx % FALLBACK_COORDS.length];
        top = fallback.top;
        left = fallback.left;
      }
    }

    used.push({ top, left });
    result.set(item.slotIndex, { top, left, zone: base.zone });
  });

  return result;
}

/**
 * Memeriksa apakah pembeli sudah memiliki alamat pengiriman tersimpan.
 */
export function hasSavedShippingAddress(
  defaultAddress?: SavedAddress | null,
  buyerProfile?: BuyerProfile | null
): boolean {
  const target = defaultAddress || buyerProfile;
  return Boolean(target && target.address && target.address.trim().length > 0);
}

/**
 * Menghitung harga total AI Look Stylist mengikuti item yang diceklist
 * dan menambahkan ongkos kirim jika alamat telah disimpan.
 */
export function calculateMixMatchPricing(params: {
  checkedProducts: Array<Pick<Product, 'price'>>;
  hasSavedAddress: boolean;
  shippingConfig?: MixMatchShippingConfig;
}): MixMatchPricingSummary {
  const { checkedProducts, hasSavedAddress, shippingConfig } = params;
  const subtotal = checkedProducts.reduce((sum, item) => sum + Math.max(0, item.price), 0);
  const shippingApplied = hasSavedAddress && checkedProducts.length > 0;

  if (!shippingApplied) {
    return {
      subtotal,
      shippingCost: 0,
      total: subtotal,
      shippingApplied: false,
      isFreeShipping: false,
    };
  }

  const regulerEnabled = shippingConfig?.regulerEnabled ?? true;
  const instantEnabled = shippingConfig?.instantEnabled ?? true;

  let shippingCost = 0;
  if (regulerEnabled) {
    shippingCost = calculateRegulerShippingCost(subtotal, {
      regulerCost: shippingConfig?.regulerCost ?? REGULER_SHIPPING_COST,
      freeShippingMinSubtotal:
        shippingConfig?.freeShippingMinSubtotal ?? FREE_SHIPPING_THRESHOLD,
    });
  } else if (instantEnabled) {
    shippingCost = shippingConfig?.instantCost ?? INSTANT_SHIPPING_COST;
  }

  return {
    subtotal,
    shippingCost,
    total: subtotal + shippingCost,
    shippingApplied: true,
    isFreeShipping: shippingCost === 0,
  };
}
