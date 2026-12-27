import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  expireOverdueOrderRpc,
  fetchAdminNotificationOrders,
  fetchUserOrders,
} from '../../services/supabaseApi';
import type { OrderReceipt, Product } from '../../types';
import type { AdminStoreSettings } from '../../utils/adminSettings';
import { buildRoleNotifications } from '../../utils/notifications';
import {
  LATEST_ORDER_KEY,
  NOTIF_READ_PREFIX,
  loadStoredLatestOrder,
  loadStoredStringArray,
  safeSetStorageJson,
} from './storePersistence';

interface UseOrdersNotificationsStateParams {
  userId?: string;
  isAdmin: boolean;
  products: Product[];
  storeSettings: AdminStoreSettings;
  loadCatalog: () => Promise<void>;
}

export function useOrdersNotificationsState({
  userId,
  isAdmin,
  products,
  storeSettings,
  loadCatalog,
}: UseOrdersNotificationsStateParams) {
  const [userOrders, setUserOrders] = useState<OrderReceipt[]>([]);
  const [adminOrders, setAdminOrders] = useState<OrderReceipt[]>([]);
  const [latestOrder, setLatestOrder] = useState<OrderReceipt | null>(loadStoredLatestOrder);

  const notifStorageKey = `${NOTIF_READ_PREFIX}${userId || 'guest'}_${isAdmin ? 'admin' : 'store'}`;
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>(() =>
    loadStoredStringArray(notifStorageKey)
  );

  useEffect(() => {
    setReadNotificationIds(loadStoredStringArray(notifStorageKey));
  }, [notifStorageKey]);

  useEffect(() => {
    if (latestOrder) {
      safeSetStorageJson(LATEST_ORDER_KEY, latestOrder);
    }
  }, [latestOrder]);

  useEffect(() => {
    if (!isAdmin) {
      setAdminOrders([]);
      return;
    }
    let mounted = true;
    fetchAdminNotificationOrders(30).then((orders) => {
      if (mounted) setAdminOrders(orders);
    });
    return () => {
      mounted = false;
    };
  }, [isAdmin]);

  const notifications = useMemo(
    () =>
      buildRoleNotifications({
        isAuthenticated: Boolean(userId),
        isAdmin,
        userOrders,
        latestOrder,
        adminOrders,
        products,
        lowStockThreshold: storeSettings.products.lowStockThreshold,
        freeShippingMinSubtotal: storeSettings.orders.freeShippingMinSubtotal,
      }),
    [
      userId,
      isAdmin,
      userOrders,
      latestOrder,
      adminOrders,
      products,
      storeSettings.products.lowStockThreshold,
      storeSettings.orders.freeShippingMinSubtotal,
    ]
  );

  const unreadNotificationCount = useMemo(
    () => notifications.filter((n) => !readNotificationIds.includes(n.id)).length,
    [notifications, readNotificationIds]
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      setReadNotificationIds((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev, id];
        safeSetStorageJson(notifStorageKey, next);
        return next;
      });
    },
    [notifStorageKey]
  );

  const markAllNotificationsRead = useCallback(() => {
    const allIds = notifications.map((n) => n.id);
    setReadNotificationIds((prev) => {
      const merged = Array.from(new Set([...prev, ...allIds]));
      safeSetStorageJson(notifStorageKey, merged);
      return merged;
    });
  }, [notifications, notifStorageKey]);

  const expireOrder = useCallback(
    async (orderId: string) => {
      const expired = await expireOverdueOrderRpc(orderId);
      if (expired) {
        setLatestOrder((prev) =>
          prev && prev.id === orderId ? { ...prev, status: 'expired' } : prev
        );
        setUserOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, status: 'expired' } : o))
        );
        loadCatalog();
      }
    },
    [loadCatalog]
  );

  const updateOrderLocal = useCallback((orderId: string, patch: Partial<OrderReceipt>) => {
    setLatestOrder((prev) => (prev && prev.id === orderId ? { ...prev, ...patch } : prev));
    setUserOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...patch } : o)));
  }, []);

  const refreshOrders = useCallback(async () => {
    if (!userId) return;
    const dbOrders = await fetchUserOrders(userId);
    setUserOrders(dbOrders);
    if (dbOrders.length > 0) {
      setLatestOrder(dbOrders[0]);
    }
  }, [userId]);

  const recordOrderReceipt = useCallback((receipt: OrderReceipt) => {
    setLatestOrder(receipt);
    setUserOrders((prev) => [
      receipt,
      ...prev.filter((o) => o.orderNumber !== receipt.orderNumber),
    ]);
  }, []);

  return useMemo(
    () => ({
      userOrders,
      setUserOrders,
      setAdminOrders,
      latestOrder,
      setLatestOrder,
      notifications,
      readNotificationIds,
      unreadNotificationCount,
      markNotificationRead,
      markAllNotificationsRead,
      expireOrder,
      updateOrderLocal,
      refreshOrders,
      recordOrderReceipt,
    }),
    [
      userOrders,
      latestOrder,
      notifications,
      readNotificationIds,
      unreadNotificationCount,
      markNotificationRead,
      markAllNotificationsRead,
      expireOrder,
      updateOrderLocal,
      refreshOrders,
      recordOrderReceipt,
    ]
  );
}
