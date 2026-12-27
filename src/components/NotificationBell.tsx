import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Info, Package, Tag, TriangleAlert } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { NotificationCategory } from '../types';

const CATEGORY_META: Record<
  NotificationCategory,
  { label: string; badgeClass: string; Icon: typeof Package }
> = {
  order: {
    label: 'Pesanan',
    badgeClass: 'bg-primary text-on-primary',
    Icon: Package,
  },
  promo: {
    label: 'Promo',
    badgeClass: 'bg-volt-accent text-primary',
    Icon: Tag,
  },
  stock: {
    label: 'Stok',
    badgeClass: 'bg-crimson-danger/15 text-crimson-danger',
    Icon: TriangleAlert,
  },
  system: {
    label: 'Info',
    badgeClass: 'bg-surface-container text-on-surface',
    Icon: Info,
  },
};

export function NotificationBell() {
  const navigate = useNavigate();
  const {
    notifications,
    readNotificationIds,
    unreadNotificationCount,
    markNotificationRead,
    markAllNotificationsRead,
  } = useStore();

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={
          unreadNotificationCount > 0
            ? `Pusat Notifikasi ${unreadNotificationCount > 9 ? '9+' : unreadNotificationCount} belum dibaca`
            : 'Pusat Notifikasi'
        }
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls="notification-popover"
        title="Notifikasi"
        className={`relative w-10 h-11 sm:w-11 flex items-center justify-center rounded-lg transition-colors active:scale-95 focus-visible:outline-2 focus-visible:outline-primary ${
          open ? 'bg-primary text-on-primary' : 'text-on-surface hover:bg-surface-container'
        }`}
      >
        <Bell className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
        {unreadNotificationCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-1.5 right-1 sm:right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-crimson-danger text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums"
          >
            {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
          </span>
        )}
      </button>

      {open && (
        <div
          id="notification-popover"
          role="dialog"
          aria-labelledby="notification-popover-title"
          className="fixed sm:absolute right-3 sm:right-0 top-16 sm:top-full sm:mt-2 w-[calc(100vw-1.5rem)] sm:w-[360px] max-h-[72vh] bg-surface-white rounded-2xl border border-border-subtle shadow-2xl z-50 flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-border-subtle/80 flex items-center justify-between gap-2 bg-surface-alabaster">
            <div>
              <h2
                id="notification-popover-title"
                className="font-display text-xs font-bold uppercase tracking-wider text-on-surface"
              >
                Pusat Notifikasi
              </h2>
              <span className="font-mono text-[10px] text-text-muted">
                {unreadNotificationCount > 0
                  ? `${unreadNotificationCount} notifikasi belum dibaca`
                  : 'Semua notifikasi sudah dibaca'}
              </span>
            </div>

            {unreadNotificationCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="h-7 px-2.5 rounded-lg bg-surface-white border border-border-subtle font-display text-[10px] font-bold text-on-surface hover:bg-surface-container inline-flex items-center gap-1"
              >
                <CheckCheck className="w-3 h-3" />
                Tandai Dibaca
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain divide-y divide-border-subtle/60">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-on-surface-variant">
                Belum ada notifikasi terbaru.
              </div>
            ) : (
              notifications.map((notif) => {
                const isUnread = !readNotificationIds.includes(notif.id);
                const meta = CATEGORY_META[notif.category];
                const Icon = meta.Icon;

                return (
                  <button
                    key={notif.id}
                    type="button"
                    onClick={() => {
                      markNotificationRead(notif.id);
                      setOpen(false);
                      if (notif.linkTo) {
                        navigate(notif.linkTo);
                      }
                    }}
                    className={`w-full text-left p-3.5 hover:bg-surface-container-low transition-colors flex items-start gap-3 ${
                      isUnread ? 'bg-primary/[0.025]' : ''
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${meta.badgeClass}`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted">
                          {meta.label} · {notif.createdAt}
                        </span>
                        {isUnread && (
                          <span
                            aria-label="Belum dibaca"
                            className="w-2 h-2 rounded-full bg-crimson-danger shrink-0"
                          />
                        )}
                      </div>
                      <p className="font-display text-xs font-bold text-on-surface mt-0.5">
                        {notif.title}
                      </p>
                      <p className="text-[11px] text-on-surface-variant mt-0.5 leading-snug">
                        {notif.message}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
