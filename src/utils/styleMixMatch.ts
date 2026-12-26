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
 * Menentukan koordinat hotspot dasar secara dinamis berdasarkan kategori & jenis produk.
 */
export function getBaseHotspotForProduct(
  product: Pick<Product, 'name' | 'slug' | 'filterTags'>,
  fallbackIndex = 0
): HotspotPosition {
  const text = `${product.name} ${product.slug}`.toLowerCase();
  const tags = product.filterTags || [];

  // 1. Headwear / Topi -> area kepala
  if (
    text.includes('cap') ||
    text.includes('bucket') ||
    text.includes('hat') ||
    text.includes('topi') ||
    text.includes('beanie')
  ) {
    return { top: 12, left: 50, zone: 'headwear' };
  }

  // 2. Perawatan wajah / Skincare -> area wajah
  if (
    tags.includes('Skincare') ||
    text.includes('serum') ||
    text.includes('sunscreen') ||
    text.includes('facewash') ||
    text.includes('facial')
  ) {
    return { top: 20, left: 47, zone: 'skincare' };
  }

  // 3. Tools perawatan wajah / grooming -> sisi wajah
  if (
    text.includes('guasha') ||
    text.includes('gua sha') ||
    text.includes('roller') ||
    text.includes('brush') ||
    text.includes('trimmer')
  ) {
    return { top: 23, left: 59, zone: 'grooming-tools' };
  }

  // 4. Perhiasan / Kalung -> area leher
  if (
    text.includes('necklace') ||
    text.includes('kalung') ||
    text.includes('pendant') ||
    text.includes('chain')
  ) {
    return { top: 28, left: 50, zone: 'jewelry' };
  }

  // 5. Sepatu -> area kaki paling bawah
  if (
    tags.includes('Sepatu') ||
    text.includes('sneaker') ||
    text.includes('shoe') ||
    text.includes('sepatu') ||
    text.includes('loafer') ||
    text.includes('boots')
  ) {
    return { top: 88, left: 49, zone: 'footwear' };
  }

  // 6. Celana / Bawahan -> area paha / celana
  if (
    tags.includes('Celana') ||
    tags.includes('Bottoms') ||
    text.includes('cargo') ||
    text.includes('pants') ||
    text.includes('trouser') ||
    text.includes('celana') ||
    text.includes('jeans')
  ) {
    return { top: 70, left: 50, zone: 'bottoms' };
  }

  // 7. Tas -> area samping pinggang
  if (
    text.includes('bag') ||
    text.includes('sling') ||
    text.includes('tote') ||
    text.includes('satchel') ||
    text.includes('tas')
  ) {
    return { top: 53, left: 33, zone: 'bag' };
  }

  // 8. Jam tangan -> area pergelangan tangan
  if (text.includes('watch') || text.includes('jam')) {
    return { top: 54, left: 67, zone: 'watch' };
  }

  // 9. Baju / Outerwear / Tees -> area dada / torso
  if (
    tags.includes('Outerwear') ||
    text.includes('jacket') ||
    text.includes('hoodie') ||
    text.includes('coat')
  ) {
    return { top: 38, left: 46, zone: 'outerwear' };
  }

  if (
    tags.includes('Baju') ||
    tags.includes('Tees') ||
    text.includes('tee') ||
    text.includes('shirt') ||
    text.includes('baju') ||
    text.includes('kaos')
  ) {
    return { top: 41, left: 54, zone: 'top' };
  }

  // 10. Tools umum (steamer, dll) -> sisi samping
  if (tags.includes('Tools') || text.includes('steamer')) {
    return { top: 46, left: 73, zone: 'tools' };
  }

  // 11. Aksesori lain -> area samping torso
  if (tags.includes('Aksesori')) {
    return { top: 48, left: 36, zone: 'accessory' };
  }

  return FALLBACK_COORDS[fallbackIndex % FALLBACK_COORDS.length];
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
      used.some((u) => Math.abs(u.top - t) < 11 && Math.abs(u.left - l) < 12);

    if (hasCollision(top, left)) {
      let resolved = false;
      for (const offset of COLLISION_OFFSETS) {
        const candidateTop = clampPercent(base.top + offset.dTop, 10, 90);
        const candidateLeft = clampPercent(base.left + offset.dLeft, 15, 85);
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
 * Menghitung harga total Padu Padan AI mengikuti item yang diceklist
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
