import { useEffect, useState } from 'react';
import { AlertTriangle, Clock } from 'lucide-react';
import { OrderStatus } from '../types';

interface PaymentCountdownProps {
  expiresAt?: string;
  status?: OrderStatus;
  onExpire?: () => void;
}

function formatRemaining(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

export function PaymentCountdown({ expiresAt, status, onExpire }: PaymentCountdownProps) {
  const [remainingMs, setRemainingMs] = useState<number>(() => {
    if (!expiresAt) return 0;
    return Math.max(0, new Date(expiresAt).getTime() - Date.now());
  });

  useEffect(() => {
    if (!expiresAt) return;
    const target = new Date(expiresAt).getTime();

    const tick = () => {
      const diff = Math.max(0, target - Date.now());
      setRemainingMs(diff);
      if (diff === 0) {
        onExpire?.();
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt, onExpire]);

  if (!expiresAt) return null;

  const isExpired = status === 'expired' || (status === 'pending_payment' && remainingMs <= 0) || (!status && remainingMs <= 0);

  if (status && status !== 'pending_payment' && status !== 'expired') {
    return null;
  }

  const isUrgent = !isExpired && remainingMs < 10 * 60 * 1000;

  if (isExpired) {
    return (
      <div className="p-3.5 rounded-xl bg-crimson-danger/10 border border-crimson-danger/30 flex items-center gap-2.5 text-crimson-danger">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <div className="text-xs font-semibold">
          Batas waktu pembayaran 1 jam telah berakhir. Pesanan ini kedaluwarsa.
        </div>
      </div>
    );
  }

  return (
    <div
      className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
        isUrgent
          ? 'bg-crimson-danger/10 border-crimson-danger/30 text-crimson-danger'
          : 'bg-volt-accent/40 border-primary/15 text-on-surface'
      }`}
    >
      <div className="flex items-center gap-2">
        <Clock className="w-4 h-4 shrink-0" />
        <div className="text-xs">
          <span className="font-semibold block">Batas Waktu Pembayaran</span>
          <span className="text-[11px] opacity-80">Selesaikan pembayaran dalam 1 jam</span>
        </div>
      </div>
      <span className="font-mono text-base sm:text-lg font-bold tabular-nums tracking-wider shrink-0">
        {formatRemaining(remainingMs)}
      </span>
    </div>
  );
}
