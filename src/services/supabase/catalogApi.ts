import { CATALOG_PRODUCTS } from '../../data/catalog';
import { supabase } from '../../lib/supabase';
import type {
  CatalogCategory,
  GarmentSize,
  Product,
  SizeMeasurement,
} from '../../types';

const SIZES: GarmentSize[] = ['S', 'M', 'L', 'XL'];

const LOCAL_IMAGE_MAP: Record<string, string> = Object.fromEntries(
  CATALOG_PRODUCTS.map((p) => [p.id, p.image])
);

export function resolveProductImage(imageUrl: string, productId?: string): string {
  if (!imageUrl) {
    return (productId && LOCAL_IMAGE_MAP[productId]) || CATALOG_PRODUCTS[0].image;
  }
  if (imageUrl.startsWith('local:')) {
    const key = imageUrl.slice('local:'.length);
    return (
      LOCAL_IMAGE_MAP[key] ||
      (productId && LOCAL_IMAGE_MAP[productId]) ||
      CATALOG_PRODUCTS[0].image
    );
  }
  return imageUrl;
}

interface DbVariantRow {
  product_id: string;
  size: GarmentSize;
  stock: number;
  chest: number;
  length: number;
  shoulder: number;
  sleeve: number;
}

interface DbProductRow {
  id: string;
  slug: string;
  name: string;
  short_tag: string | null;
  tag_variant: 'volt' | 'primary' | 'secondary' | 'danger' | null;
  category: 'PRIA' | 'WANITA' | 'UNISEX';
  filter_tags: string[];
  price: number;
  cost_price?: number | null;
  rating: number | null;
  sold_count: number;
  batch_label: string | null;
  image_url: string;
  image_alt: string;
  fabric_spec: string;
  fit_silhouette: string;
  description: string;
  colorway: string;
  color_options?: string[] | null;
  is_active: boolean;
  product_variants?: DbVariantRow[];
}

function mapDbProduct(row: DbProductRow): Product {
  const variants = row.product_variants || [];
  const defaultMeasurements = CATALOG_PRODUCTS[0].measurements;

  const measurements = { ...defaultMeasurements } as Record<GarmentSize, SizeMeasurement>;
  const stockBySize: Record<GarmentSize, number> = { S: 0, M: 0, L: 0, XL: 0 };

  for (const sz of SIZES) {
    const v = variants.find((item) => item.size === sz);
    if (v) {
      stockBySize[sz] = v.stock;
      measurements[sz] = {
        size: sz,
        chest: v.chest,
        length: v.length,
        shoulder: v.shoulder,
        sleeve: v.sleeve,
      };
    }
  }

  const totalStock = SIZES.reduce((sum, sz) => sum + stockBySize[sz], 0);
  const soldOut = variants.length > 0 ? totalStock === 0 : false;
  const colorOptions =
    row.color_options && row.color_options.length > 0 ? row.color_options : [row.colorway];

  const rawTags =
    Array.isArray(row.filter_tags) && row.filter_tags.length > 0 ? row.filter_tags : ['Semua'];
  const mappedTags = rawTags.map((t) =>
    t === 'Head' || t === 'Perhiasan' || t === 'Asesoris' ? 'Aksesori' : t
  );
  const normalizedTags = Array.from(new Set(mappedTags)) as CatalogCategory[];
  if (
    (normalizedTags.includes('Outerwear') || normalizedTags.includes('Tees')) &&
    !normalizedTags.includes('Baju')
  ) {
    normalizedTags.push('Baju');
  }
  if (normalizedTags.includes('Bottoms') && !normalizedTags.includes('Celana')) {
    normalizedTags.push('Celana');
  }

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    shortTag: soldOut ? 'HABIS' : row.short_tag || undefined,
    tagVariant: soldOut ? 'danger' : row.tag_variant || 'primary',
    category: row.category,
    filterTags: normalizedTags,
    price: row.price,
    costPrice: typeof row.cost_price === 'number' ? Math.max(0, row.cost_price) : 0,
    rating: row.rating !== null ? Number(row.rating) : null,
    soldCount: row.sold_count,
    batchLabel: row.batch_label || undefined,
    soldOut,
    isActive: row.is_active,
    stockBySize,
    image: resolveProductImage(row.image_url, row.id),
    imageAlt: row.image_alt,
    fabricSpec: row.fabric_spec,
    fitSilhouette: row.fit_silhouette,
    description: row.description,
    colorway: row.colorway,
    colorOptions,
    measurements,
  };
}

export async function fetchCatalogProducts(): Promise<{
  products: Product[];
  source: 'supabase' | 'fallback';
}> {
  if (!supabase) {
    return { products: CATALOG_PRODUCTS, source: 'fallback' };
  }

  const { data, error } = await supabase
    .from('products')
    .select('*, product_variants(*)')
    .eq('is_active', true)
    .order('sold_count', { ascending: false });

  if (error || !data || data.length === 0) {
    return { products: CATALOG_PRODUCTS, source: 'fallback' };
  }

  return {
    products: (data as DbProductRow[]).map(mapDbProduct),
    source: 'supabase',
  };
}

export async function fetchAllProductsAdmin(): Promise<Product[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from('products')
    .select('*, product_variants(*)')
    .order('created_at', { ascending: false });

  if (error || !data) return [];
  return (data as DbProductRow[]).map(mapDbProduct);
}

export async function fetchProductByIdAdmin(productId: string): Promise<Product | null> {
  if (!supabase || !productId.trim()) return null;
  const { data, error } = await supabase
    .from('products')
    .select('*, product_variants(*)')
    .eq('id', productId.trim())
    .maybeSingle();

  if (error || !data) return null;
  return mapDbProduct(data as DbProductRow);
}

export async function updateVariantStockAdmin(
  productId: string,
  size: GarmentSize,
  stock: number
): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { error } = await supabase
    .from('product_variants')
    .update({ stock: Math.max(0, stock) })
    .eq('product_id', productId)
    .eq('size', size);

  if (error) throw error;
}

export async function updateProductAdmin(
  productId: string,
  patch: { price?: number; is_active?: boolean; short_tag?: string | null }
): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { error } = await supabase.from('products').update(patch).eq('id', productId);
  if (error) throw error;
}

export interface ProductUpsertPayload {
  id: string;
  slug: string;
  name: string;
  shortTag?: string;
  tagVariant: 'volt' | 'primary' | 'secondary' | 'danger';
  category: 'PRIA' | 'WANITA' | 'UNISEX';
  filterTags: CatalogCategory[];
  price: number;
  costPrice?: number;
  batchLabel?: string;
  image: string;
  imageAlt: string;
  fabricSpec: string;
  fitSilhouette: string;
  description: string;
  colorway: string;
  colorOptions?: string[];
  isActive: boolean;
  stockBySize: Record<GarmentSize, number>;
  measurements: Record<GarmentSize, SizeMeasurement>;
}

function buildProductRecordFields(payload: ProductUpsertPayload) {
  const colorOptions =
    payload.colorOptions && payload.colorOptions.length > 0
      ? payload.colorOptions
      : [payload.colorway];

  return {
    slug: payload.slug,
    name: payload.name,
    short_tag: payload.shortTag?.trim() || null,
    tag_variant: payload.tagVariant,
    category: payload.category,
    filter_tags: payload.filterTags,
    price: payload.price,
    cost_price: Math.max(0, Math.round(Number(payload.costPrice) || 0)),
    batch_label: payload.batchLabel?.trim() || null,
    image_url: payload.image,
    image_alt: payload.imageAlt || payload.name,
    fabric_spec: payload.fabricSpec,
    fit_silhouette: payload.fitSilhouette,
    description: payload.description,
    colorway: payload.colorway,
    color_options: colorOptions,
    is_active: payload.isActive,
  };
}

function buildProductVariantRows(payload: ProductUpsertPayload) {
  return SIZES.map((sz) => ({
    product_id: payload.id,
    size: sz,
    stock: Math.max(0, payload.stockBySize[sz] ?? 0),
    chest: payload.measurements[sz].chest,
    length: payload.measurements[sz].length,
    shoulder: payload.measurements[sz].shoulder,
    sleeve: payload.measurements[sz].sleeve,
  }));
}

export async function createProductAdmin(payload: ProductUpsertPayload): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');

  const fields = buildProductRecordFields(payload);
  let { error: prodErr } = await supabase.from('products').insert({
    id: payload.id,
    ...fields,
    rating: 5.0,
    sold_count: 0,
  });

  // Backward-compatible fallback if migration 021 (cost_price) is not yet applied
  if (prodErr && /cost_price/i.test(prodErr.message)) {
    const { cost_price: _omit, ...legacyFields } = fields;
    const retry = await supabase.from('products').insert({
      id: payload.id,
      ...legacyFields,
      rating: 5.0,
      sold_count: 0,
    });
    prodErr = retry.error;
  }

  if (prodErr) {
    throw new Error(prodErr.message);
  }

  const { error: varErr } = await supabase
    .from('product_variants')
    .insert(buildProductVariantRows(payload));
  if (varErr) {
    throw new Error(varErr.message);
  }
}

export async function updateProductFullAdmin(payload: ProductUpsertPayload): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');

  const fields = buildProductRecordFields(payload);
  let [prodRes, varRes] = await Promise.all([
    supabase.from('products').update(fields).eq('id', payload.id),
    supabase
      .from('product_variants')
      .upsert(buildProductVariantRows(payload), { onConflict: 'product_id,size' }),
  ]);

  if (prodRes.error && /cost_price/i.test(prodRes.error.message)) {
    const { cost_price: _omit, ...legacyFields } = fields;
    prodRes = await supabase.from('products').update(legacyFields).eq('id', payload.id);
  }

  if (prodRes.error) {
    throw new Error(prodRes.error.message);
  }
  if (varRes.error) {
    throw new Error(varRes.error.message);
  }
}

export async function deleteProductAdmin(productId: string): Promise<void> {
  if (!supabase) throw new Error('Supabase tidak aktif.');
  const { error } = await supabase.from('products').delete().eq('id', productId);
  if (error) {
    if (error.code === '23503' || error.message.toLowerCase().includes('foreign key')) {
      throw new Error(
        'Produk sudah memiliki riwayat pesanan sehingga tidak bisa dihapus. Ubah status menjadi Nonaktif saja.'
      );
    }
    throw new Error(error.message);
  }
}
