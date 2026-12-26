import type { GarmentSize, Product } from '../types.ts';

export type ProductSizingMode = 'apparel' | 'shoes' | 'one_size';

const APPAREL_TAGS = new Set(['Baju', 'Outerwear', 'Tees', 'Celana', 'Bottoms']);
const ONE_SIZE_TAGS = new Set(['Skincare', 'Parfum', 'Tools', 'Aksesori']);
const DEFAULT_SHOE_EU: Record<GarmentSize, number> = {
  S: 39,
  M: 41,
  L: 42,
  XL: 44,
};

const ONE_SIZE_PRIORITY: readonly GarmentSize[] = ['M', 'L', 'S', 'XL'];

export function getProductSizingMode(product?: Pick<Product, 'filterTags'> | null): ProductSizingMode {
  const tags = product?.filterTags || [];
  if (tags.includes('Sepatu')) return 'shoes';
  if (tags.some((t) => APPAREL_TAGS.has(t))) return 'apparel';
  if (tags.some((t) => ONE_SIZE_TAGS.has(t))) return 'one_size';
  return 'apparel';
}

export function isOneSizeProduct(product?: Pick<Product, 'filterTags'> | null): boolean {
  return getProductSizingMode(product) === 'one_size';
}

export function getShoeEuSize(product: Pick<Product, 'measurements'>, size: GarmentSize): number {
  const raw = product.measurements?.[size]?.sleeve;
  if (typeof raw === 'number' && raw >= 34 && raw <= 48) {
    return raw;
  }
  return DEFAULT_SHOE_EU[size];
}

/**
 * Resolves the underlying DB variant key (`S|M|L|XL`) for a product.
 * For `one_size` items (Skincare, Parfum, Tools, Accessories), automatically picks
 * an in-stock variant row so stock validation & checkout never fail on a specific garment size.
 */
export function resolveVariantSizeForProduct(
  product: Pick<Product, 'filterTags' | 'stockBySize'>,
  preferredSize: GarmentSize
): GarmentSize {
  if (!isOneSizeProduct(product)) {
    return preferredSize;
  }
  if (!product.stockBySize) {
    return 'M';
  }
  for (const candidate of ONE_SIZE_PRIORITY) {
    if ((product.stockBySize[candidate] ?? 0) > 0) {
      return candidate;
    }
  }
  return 'M';
}

export function formatVariantSizeLabel(
  product: Pick<Product, 'filterTags' | 'measurements'> | undefined | null,
  size: GarmentSize
): string {
  const mode = getProductSizingMode(product);
  if (mode === 'one_size') return 'One Size';
  if (mode === 'shoes' && product) {
    return `EU ${getShoeEuSize(product, size)}`;
  }
  return `Size ${size}`;
}

export function getQuickAddButtonLabel(
  product: Pick<Product, 'filterTags' | 'measurements'>,
  size: GarmentSize
): string {
  const mode = getProductSizingMode(product);
  if (mode === 'one_size') return 'Tambah';
  if (mode === 'shoes') return `EU ${getShoeEuSize(product, size)}`;
  return size;
}
