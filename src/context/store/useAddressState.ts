import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  deleteUserAddressDb,
  saveUserBuyerProfile,
  setDefaultUserAddressDb,
  upsertUserAddressDb,
} from '../../services/supabaseApi';
import type { BuyerProfile, SavedAddress, UserProfile } from '../../types';
import {
  ADDRESSES_STORAGE_PREFIX,
  SAVED_ADDRESS_KEY,
  createAddressId,
  loadStoredAddresses,
  loadStoredBuyerProfile,
  safeRemoveStorageKeys,
  safeSetStorageJson,
} from './storePersistence';

interface UseAddressStateParams {
  userId?: string;
  profile: UserProfile | null;
  refreshProfile: () => Promise<void>;
  showToast: (msg: string) => void;
}

export function useAddressState({
  userId,
  profile,
  refreshProfile,
  showToast,
}: UseAddressStateParams) {
  const [buyerProfile, setBuyerProfile] = useState<BuyerProfile | null>(loadStoredBuyerProfile);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>(() =>
    loadStoredAddresses(userId, buyerProfile)
  );

  useEffect(() => {
    const storageKey = `${ADDRESSES_STORAGE_PREFIX}${userId || 'guest'}`;
    safeSetStorageJson(storageKey, savedAddresses);
  }, [savedAddresses, userId]);

  const defaultAddress = useMemo(() => {
    if (savedAddresses.length === 0) return null;
    return savedAddresses.find((a) => a.isDefault) || savedAddresses[0];
  }, [savedAddresses]);

  useEffect(() => {
    if (defaultAddress) {
      setBuyerProfile({
        customerName: defaultAddress.customerName,
        phone: defaultAddress.phone,
        email: defaultAddress.email,
        address: defaultAddress.address,
        province: defaultAddress.province,
        city: defaultAddress.city,
        district: defaultAddress.district,
        postalCode: defaultAddress.postalCode,
        notes: defaultAddress.notes,
      });
    }
  }, [defaultAddress]);

  useEffect(() => {
    if (
      profile &&
      profile.customerName &&
      profile.address &&
      profile.city &&
      profile.postalCode &&
      profile.phone
    ) {
      setBuyerProfile({
        customerName: profile.customerName,
        phone: profile.phone,
        email: profile.email,
        address: profile.address,
        province: profile.province || '',
        city: profile.city,
        district: profile.district || '',
        postalCode: profile.postalCode,
        notes: profile.notes,
      });
    }
  }, [profile]);

  const saveBuyerProfile = useCallback(
    async (nextProfile: BuyerProfile) => {
      setBuyerProfile(nextProfile);
      safeSetStorageJson(SAVED_ADDRESS_KEY, nextProfile);
      if (userId) {
        try {
          await saveUserBuyerProfile(userId, nextProfile);
          await refreshProfile();
        } catch {
          // non-blocking fallback
        }
      }
      showToast('Data pembeli & alamat berhasil disimpan.');
    },
    [userId, refreshProfile, showToast]
  );

  const saveAddress = useCallback(
    async (payload: Omit<SavedAddress, 'id'> & { id?: string }): Promise<SavedAddress> => {
      const id = payload.id || createAddressId();
      const shouldBeDefault = payload.isDefault || savedAddresses.length === 0;
      const nextItem: SavedAddress = {
        ...payload,
        id,
        label: payload.label.trim() || 'Alamat Pengiriman',
        isDefault: shouldBeDefault,
      };

      setSavedAddresses((prev) => {
        const exists = prev.some((a) => a.id === id);
        const baseList = exists
          ? prev.map((a) => (a.id === id ? nextItem : a))
          : [...prev, nextItem];
        if (!shouldBeDefault) return baseList;
        return baseList.map((a) => ({ ...a, isDefault: a.id === id }));
      });

      const writeTasks: Promise<unknown>[] = [];
      if (shouldBeDefault) {
        writeTasks.push(saveBuyerProfile(nextItem));
      }
      if (userId) {
        writeTasks.push(upsertUserAddressDb(userId, nextItem).catch(() => {}));
      }
      await Promise.all(writeTasks);
      return nextItem;
    },
    [savedAddresses.length, saveBuyerProfile, userId]
  );

  const setDefaultAddress = useCallback(
    async (addressId: string) => {
      const target = savedAddresses.find((a) => a.id === addressId);
      if (!target) return;
      setSavedAddresses((prev) => prev.map((a) => ({ ...a, isDefault: a.id === addressId })));
      await saveBuyerProfile({ ...target });
      if (userId) {
        setDefaultUserAddressDb(userId, addressId).catch(() => {});
      }
      showToast(`Alamat "${target.label}" ditetapkan sebagai alamat utama.`);
    },
    [savedAddresses, saveBuyerProfile, userId, showToast]
  );

  const deleteAddress = useCallback(
    async (addressId: string) => {
      const remaining = savedAddresses.filter((a) => a.id !== addressId);
      let normalized = remaining;
      if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
        normalized = remaining.map((a, idx) => ({ ...a, isDefault: idx === 0 }));
      }
      setSavedAddresses(normalized);
      if (normalized[0]) {
        const nextDef = normalized.find((a) => a.isDefault) || normalized[0];
        await saveBuyerProfile(nextDef);
      } else {
        setBuyerProfile(null);
        safeRemoveStorageKeys([SAVED_ADDRESS_KEY]);
      }
      if (userId) {
        deleteUserAddressDb(userId, addressId).catch(() => {});
      }
      showToast('Alamat pengiriman dihapus.');
    },
    [savedAddresses, saveBuyerProfile, userId, showToast]
  );

  return useMemo(
    () => ({
      buyerProfile,
      savedAddresses,
      setSavedAddresses,
      defaultAddress,
      saveBuyerProfile,
      saveAddress,
      setDefaultAddress,
      deleteAddress,
    }),
    [
      buyerProfile,
      savedAddresses,
      defaultAddress,
      saveBuyerProfile,
      saveAddress,
      setDefaultAddress,
      deleteAddress,
    ]
  );
}
