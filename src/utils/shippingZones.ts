export type ShippingZoneId = 'jabodetabek' | 'jawa' | 'sumatera_bali' | 'kalimantan_sulawesi_nt' | 'maluku_papua';

export interface RegionalShippingQuote {
  zoneId: ShippingZoneId;
  zoneLabel: string;
  baseRegulerCost: number;
  weightGrams: number;
  billableKg: number;
  rawRegulerCost: number;
  freeShippingSubsidy: number;
  regulerCost: number;
  instantAvailable: boolean;
  instantCost: number;
  instantUnavailableReason?: string;
  estimatedDays: string;
  source: 'zone_matrix' | 'biteship';
  courierLabel?: string;
}

export interface LiveCourierRateOption {
  courierCode: string;
  courierName: string;
  serviceName: string;
  serviceType: 'reguler' | 'instant';
  price: number;
  estimatedDays: string;
}

const JABODETABEK_CITY_KEYWORDS = [
  'jakarta',
  'bogor',
  'depok',
  'tangerang',
  'bekasi',
];

const JAWA_PROVINCES = new Set([
  'dki jakarta',
  'jawa barat',
  'banten',
  'jawa tengah',
  'di yogyakarta',
  'yogyakarta',
  'jawa timur',
]);

const SUMATERA_BALI_PROVINCES = new Set([
  'bali',
  'aceh',
  'sumatera utara',
  'sumatera barat',
  'riau',
  'kepulauan riau',
  'jambi',
  'sumatera selatan',
  'kepulauan bangka belitung',
  'bengkulu',
  'lampung',
]);

const MALUKU_PAPUA_PREFIXES = ['maluku', 'papua'];

export const DEFAULT_ITEM_WEIGHT_GRAMS = 350;

export function estimatePackageWeightGrams(itemCount: number): number {
  const safeCount = Math.max(1, Math.round(Number(itemCount) || 1));
  return Math.max(DEFAULT_ITEM_WEIGHT_GRAMS, safeCount * DEFAULT_ITEM_WEIGHT_GRAMS);
}

export function classifyIndonesiaShippingZone(province?: string | null, city?: string | null): {
  zoneId: ShippingZoneId;
  zoneLabel: string;
  surchargePerKg: number;
  estimatedDays: string;
  instantAvailable: boolean;
} {
  const normProv = (province || '').trim().toLowerCase();
  const normCity = (city || '').trim().toLowerCase();

  if (!normProv && !normCity) {
    return {
      zoneId: 'jabodetabek',
      zoneLabel: 'Jabodetabek',
      surchargePerKg: 0,
      estimatedDays: '1–2 hari kerja',
      instantAvailable: true,
    };
  }

  const isJabodetabek =
    normProv === 'dki jakarta' ||
    ((normProv === 'jawa barat' || normProv === 'banten' || !normProv) &&
      JABODETABEK_CITY_KEYWORDS.some((kw) => normCity.includes(kw)));

  if (isJabodetabek) {
    return {
      zoneId: 'jabodetabek',
      zoneLabel: 'Jabodetabek',
      surchargePerKg: 0,
      estimatedDays: '1–2 hari kerja',
      instantAvailable: true,
    };
  }

  if (JAWA_PROVINCES.has(normProv)) {
    return {
      zoneId: 'jawa',
      zoneLabel: 'Pulau Jawa',
      surchargePerKg: 5000,
      estimatedDays: '2–3 hari kerja',
      instantAvailable: false,
    };
  }

  if (SUMATERA_BALI_PROVINCES.has(normProv)) {
    return {
      zoneId: 'sumatera_bali',
      zoneLabel: 'Sumatera & Bali',
      surchargePerKg: 18000,
      estimatedDays: '3–5 hari kerja',
      instantAvailable: false,
    };
  }

  if (MALUKU_PAPUA_PREFIXES.some((prefix) => normProv.startsWith(prefix))) {
    return {
      zoneId: 'maluku_papua',
      zoneLabel: 'Maluku & Papua',
      surchargePerKg: 48000,
      estimatedDays: '5–8 hari kerja',
      instantAvailable: false,
    };
  }

  return {
    zoneId: 'kalimantan_sulawesi_nt',
    zoneLabel: 'Kalimantan, Sulawesi & Nusa Tenggara',
    surchargePerKg: 28000,
    estimatedDays: '4–6 hari kerja',
    instantAvailable: false,
  };
}

/**
 * Deterministic regional shipping cost calculator mirrored identically in PostgreSQL RPC
 * `public.calculate_regional_shipping_cost` so client estimate and authoritative server total always match.
 */
export function calculateRegionalShippingQuote(params: {
  province?: string | null;
  city?: string | null;
  subtotal: number;
  itemCount?: number;
  regulerBaseCost?: number;
  instantBaseCost?: number;
  freeShippingMinSubtotal?: number;
}): RegionalShippingQuote {
  const baseReguler = Math.max(0, Math.round(params.regulerBaseCost ?? 20000));
  const baseInstant = Math.max(0, Math.round(params.instantBaseCost ?? 35000));
  const freeShipMin = Math.max(0, Math.round(params.freeShippingMinSubtotal ?? 500000));
  const subtotal = Math.max(0, Math.round(params.subtotal || 0));

  const zone = classifyIndonesiaShippingZone(params.province, params.city);
  const weightGrams = estimatePackageWeightGrams(params.itemCount ?? 1);
  const billableKg = Math.max(1, Math.ceil(weightGrams / 1000));

  const firstKgRate = baseReguler + zone.surchargePerKg;
  const extraKgRate = Math.round(firstKgRate * 0.65);
  const rawRegulerCost = firstKgRate + (billableKg - 1) * extraKgRate;

  // Free shipping covers full cost in Jabodetabek & Java (1 kg base) and capped subsidy outside Java
  let freeShippingSubsidy = 0;
  if (subtotal >= freeShipMin && rawRegulerCost > 0) {
    const isJavaOrJabodetabek = zone.zoneId === 'jabodetabek' || zone.zoneId === 'jawa';
    const maxSubsidy = isJavaOrJabodetabek ? rawRegulerCost : baseReguler + 5000;
    freeShippingSubsidy = Math.min(rawRegulerCost, maxSubsidy);
  }

  const regulerCost = Math.max(0, rawRegulerCost - freeShippingSubsidy);

  return {
    zoneId: zone.zoneId,
    zoneLabel: zone.zoneLabel,
    baseRegulerCost: baseReguler,
    weightGrams,
    billableKg,
    rawRegulerCost,
    freeShippingSubsidy,
    regulerCost,
    instantAvailable: zone.instantAvailable,
    instantCost: baseInstant,
    instantUnavailableReason: zone.instantAvailable
      ? undefined
      : 'Pengiriman Instant Same-Day khusus wilayah Jabodetabek (dari gudang Jakarta).',
    estimatedDays: zone.estimatedDays,
    source: 'zone_matrix',
  };
}
