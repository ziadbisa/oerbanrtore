import { Product } from '../types';
import heroLookbookImg from '../assets/images/hero_lookbook_streetwear_1795796291745.webp';
import boxyTeeImg from '../assets/images/product_boxy_tee_charcoal_1795796292462.webp';
import utilityJacketImg from '../assets/images/product_utility_jacket_stone_1795796292982.webp';
import cargoPantsImg from '../assets/images/product_cargo_pants_olive_1795796294006.webp';
import acidHoodieImg from '../assets/images/product_acid_hoodie_sand_1795796293523.webp';
import workshirtObsidianImg from '../assets/images/product_workshirt_obsidian_1795796294376.webp';

export const HERO_LOOKBOOK_IMAGE = heroLookbookImg;

export const CATALOG_PRODUCTS: Product[] = [
  {
    id: 'boxy-tee-charcoal',
    slug: 'heavyweight-boxy-tee-charcoal',
    name: 'Heavyweight Boxy Tee - Charcoal',
    shortTag: '24s Heavy',
    tagVariant: 'volt',
    category: 'PRIA',
    filterTags: ['Semua', 'Pria', 'Tees'],
    price: 189000,
    rating: 4.9,
    soldCount: 78,
    image: boxyTeeImg,
    imageAlt: 'Flatlay studio kaos boxy heavyweight warna charcoal dengan kerah tebal dan potongan presisi',
    fabricSpec: '100% Heavy Combed Cotton 24s',
    fitSilhouette: 'Boxy Oversized',
    colorway: 'Washed Charcoal',
    description:
      'Kaos boxy berstruktur dengan bahan katun tebal yang jatuh tegas tanpa menerawang. Dilengkapi kerah rib 3cm anti-melar dan jahitan rantai bahu berstandar ekspor.',
    measurements: {
      S: { size: 'S', chest: 52, length: 68, shoulder: 50, sleeve: 22 },
      M: { size: 'M', chest: 55, length: 71, shoulder: 53, sleeve: 23 },
      L: { size: 'L', chest: 58, length: 74, shoulder: 56, sleeve: 24 },
      XL: { size: 'XL', chest: 62, length: 77, shoulder: 59, sleeve: 25 },
    },
  },
  {
    id: 'utility-jacket-stone',
    slug: 'cropped-utility-jacket-stone-grey',
    name: 'Cropped Utility Jacket - Stone Grey',
    shortTag: 'Best Seller',
    tagVariant: 'primary',
    category: 'WANITA',
    filterTags: ['Semua', 'Wanita', 'Outerwear'],
    price: 349000,
    rating: 5.0,
    soldCount: 142,
    image: utilityJacketImg,
    imageAlt: 'Jaket utilitas potongan crop warna abu batu dengan resleting hitam matte dan saku kargo simetris',
    fabricSpec: 'Water-Repellent Cotton Twill',
    fitSilhouette: 'Cropped Boxy',
    colorway: 'Stone Grey',
    description:
      'Jaket utilitas berpotongan cropped di pinggang dengan dua saku dada bervolume, resleting YKK two-way matte black, dan lapisan dalam breathable untuk komuter perkotaan.',
    measurements: {
      S: { size: 'S', chest: 54, length: 58, shoulder: 48, sleeve: 59 },
      M: { size: 'M', chest: 57, length: 61, shoulder: 50, sleeve: 61 },
      L: { size: 'L', chest: 60, length: 64, shoulder: 53, sleeve: 63 },
      XL: { size: 'XL', chest: 63, length: 66, shoulder: 55, sleeve: 64 },
    },
  },
  {
    id: 'cargo-pants-olive',
    slug: 'relaxed-cargo-pants-olive-drab',
    name: 'Relaxed Cargo Pants - Olive Drab',
    shortTag: 'Limited',
    tagVariant: 'secondary',
    category: 'PRIA',
    filterTags: ['Semua', 'Pria', 'Bottoms'],
    price: 279000,
    rating: 4.8,
    soldCount: 64,
    image: cargoPantsImg,
    imageAlt: 'Celana kargo relaxed fit warna olive drab dengan lipatan lutut ergonomis dan belt webbing',
    fabricSpec: 'Heavy Ripstop Cotton',
    fitSilhouette: 'Relaxed Wide Straight',
    colorway: 'Olive Drab',
    description:
      'Celana kargo siluet lurus lebar dengan lipatan artikulasi pada lutut untuk mobilitas penuh. Dilengkapi sabuk webbing terintegrasi dan saku samping gusseted.',
    measurements: {
      S: { size: 'S', chest: 38, length: 98, shoulder: 30, sleeve: 22 },
      M: { size: 'M', chest: 40, length: 100, shoulder: 31, sleeve: 23 },
      L: { size: 'L', chest: 43, length: 102, shoulder: 33, sleeve: 24 },
      XL: { size: 'XL', chest: 46, length: 104, shoulder: 35, sleeve: 25 },
    },
  },
  {
    id: 'acid-hoodie-sand',
    slug: 'acid-wash-hoodie-vintage-sand',
    name: 'Acid-Wash Hoodie - Vintage Sand',
    shortTag: 'HABIS',
    tagVariant: 'danger',
    category: 'UNISEX',
    filterTags: ['Semua', 'Pria', 'Wanita', 'Outerwear'],
    price: 319000,
    rating: null,
    soldCount: 210,
    batchLabel: 'Batch 03',
    soldOut: true,
    image: acidHoodieImg,
    imageAlt: 'Hoodie oversized acid wash warna pasir antik dengan detail raw hem',
    fabricSpec: 'Heavyweight Fleece Terry',
    fitSilhouette: 'Drop-Shoulder Oversized',
    colorway: 'Vintage Sand',
    description:
      'Hoodie fleece tebal dengan proses enzyme acid-wash eksklusif dan detail raw hem pada bagian pinggang serta manset.',
    measurements: {
      S: { size: 'S', chest: 56, length: 67, shoulder: 54, sleeve: 58 },
      M: { size: 'M', chest: 59, length: 70, shoulder: 57, sleeve: 60 },
      L: { size: 'L', chest: 62, length: 73, shoulder: 60, sleeve: 62 },
      XL: { size: 'XL', chest: 65, length: 76, shoulder: 63, sleeve: 64 },
    },
  },
  {
    id: 'ripstop-workshirt-obsidian',
    slug: 'boxy-ripstop-workshirt-obsidian',
    name: 'Boxy Ripstop Workshirt - Obsidian',
    shortTag: 'Ripstop',
    tagVariant: 'volt',
    category: 'UNISEX',
    filterTags: ['Semua', 'Pria', 'Wanita', 'Tees', 'Outerwear'],
    price: 249000,
    rating: 4.9,
    soldCount: 41,
    image: workshirtObsidianImg,
    imageAlt: 'Kemeja kerja boxy lengan pendek bahan ripstop hitam obsidian dengan saku dada utilitas',
    fabricSpec: 'Micro-Grid Cotton Ripstop',
    fitSilhouette: 'Boxy Camp Collar',
    colorway: 'Obsidian Black',
    description:
      'Kemeja kerja lengan pendek dari tenunan micro-grid ripstop yang ringan namun tahan sobek. Kancing snap matte tersembunyi dan dua saku utilitas simetris.',
    measurements: {
      S: { size: 'S', chest: 53, length: 67, shoulder: 49, sleeve: 23 },
      M: { size: 'M', chest: 56, length: 70, shoulder: 52, sleeve: 24 },
      L: { size: 'L', chest: 59, length: 73, shoulder: 55, sleeve: 25 },
      XL: { size: 'XL', chest: 62, length: 75, shoulder: 58, sleeve: 26 },
    },
  },
];

export const BEST_SELLER_SORTED_PRODUCTS: Product[] = [...CATALOG_PRODUCTS].sort((a, b) => {
  const aBest = a.shortTag === 'Best Seller' ? 1 : 0;
  const bBest = b.shortTag === 'Best Seller' ? 1 : 0;
  if (aBest !== bBest) return bBest - aBest;
  const aSold = a.soldOut ? 1 : 0;
  const bSold = b.soldOut ? 1 : 0;
  if (aSold !== bSold) return aSold - bSold;
  return b.soldCount - a.soldCount;
});

export const SIZE_SPOTLIGHT_CHART = {
  S: { chest: 52, length: 68, sleeve: 22, shoulder: 50, fitLabel: 'Boxy Tailored' },
  M: { chest: 55, length: 71, sleeve: 23, shoulder: 53, fitLabel: 'Boxy Standard' },
  L: { chest: 58, length: 74, sleeve: 24, shoulder: 56, fitLabel: 'Boxy Oversized' },
  XL: { chest: 62, length: 77, sleeve: 25, shoulder: 59, fitLabel: 'Loose Street Fit' },
} as const;

export function formatIDR(amount: number): string {
  return 'Rp ' + amount.toLocaleString('id-ID');
}

export function calculateRecommendedSize(heightCm: number, weightKg: number): {
  size: 'S' | 'M' | 'L' | 'XL';
  accuracy: number;
  silhouette: string;
} {
  // Balanced BMI + frame index tuned for Indonesian streetwear sizing
  const score = heightCm * 0.45 + weightKg * 0.95;
  if (score < 126) {
    return { size: 'S', accuracy: 97, silhouette: 'Boxy Tailored' };
  }
  if (score < 138) {
    return { size: 'M', accuracy: 98, silhouette: 'Boxy Standard' };
  }
  if (score < 152) {
    return { size: 'L', accuracy: 98, silhouette: 'Boxy Oversized' };
  }
  return { size: 'XL', accuracy: 96, silhouette: 'Loose Street Fit' };
}
