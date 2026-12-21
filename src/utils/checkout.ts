import type { BuyerProfile } from '../types';

export const FREE_SHIPPING_THRESHOLD = 500000;
export const REGULER_SHIPPING_COST = 20000;
export const INSTANT_SHIPPING_COST = 35000;

const VALID_PROMO_CODES = new Set(['OERBAN10', 'URBAN10']);

export function isValidPromoCode(code: string): boolean {
  return VALID_PROMO_CODES.has(code.trim().toUpperCase());
}

export function calculatePromoDiscount(subtotal: number, promoCode: string): number {
  if (subtotal <= 0 || !isValidPromoCode(promoCode)) {
    return 0;
  }
  return Math.round(subtotal * 0.1);
}

export function calculateRegulerShippingCost(
  subtotal: number,
  config?: { regulerCost?: number; freeShippingMinSubtotal?: number }
): number {
  const threshold = config?.freeShippingMinSubtotal ?? FREE_SHIPPING_THRESHOLD;
  const cost = config?.regulerCost ?? REGULER_SHIPPING_COST;
  return subtotal >= threshold ? 0 : cost;
}

export function validateBuyerProfileInput(input: {
  customerName: string;
  phone: string;
  email?: string;
  address: string;
  province: string;
  city: string;
  district: string;
  postalCode: string;
}): { valid: true; profile: Omit<BuyerProfile, 'notes'> } | { valid: false; error: string } {
  const customerName = input.customerName.trim();
  const phone = input.phone.trim();
  const email = input.email?.trim() || '';
  const address = input.address.trim();
  const province = input.province.trim();
  const city = input.city.trim();
  const district = input.district.trim();
  const postalCode = input.postalCode.trim();

  if (!customerName || !phone || !address || !province || !city || !district || !postalCode) {
    return {
      valid: false,
      error: 'Lengkapi nama, WhatsApp, provinsi, kota, kecamatan, alamat lengkap, dan kode pos.',
    };
  }

  const normalizedPhone = phone.replace(/[\s-]/g, '');
  if (!/^(\+62|62|0)8[0-9]{7,12}$/.test(normalizedPhone)) {
    return {
      valid: false,
      error: 'Nomor WhatsApp tidak valid (contoh: 081234567890).',
    };
  }

  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      valid: false,
      error: 'Format email tidak valid.',
    };
  }

  if (!/^\d{5}$/.test(postalCode)) {
    return {
      valid: false,
      error: 'Kode pos harus terdiri dari 5 digit angka.',
    };
  }

  return {
    valid: true,
    profile: {
      customerName,
      phone,
      email: email || undefined,
      address,
      province,
      city,
      district,
      postalCode,
    },
  };
}
