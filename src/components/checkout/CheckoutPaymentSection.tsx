import { Check, ShieldCheck } from 'lucide-react';
import type { PaymentMethodId } from '../../types';
import type { PaymentMethodConfig } from '../../utils/adminSettings';

interface CheckoutPaymentSectionProps {
  methods: PaymentMethodConfig[];
  selectedMethod: PaymentMethodId;
  paymentGatewayEnabled: boolean;
  paymentGatewayNote: string;
  onSelectPaymentMethod: (method: PaymentMethodId) => void;
}

const AUTO_GATEWAY_METHOD_LABELS: Record<
  PaymentMethodId,
  { label: string; note: string }
> = {
  qris: {
    label: 'QRIS Otomatis',
    note: 'Scan semua m-banking & e-wallet · verifikasi otomatis tanpa upload bukti',
  },
  bca_va: {
    label: 'BCA Virtual Account',
    note: 'Nomor VA otomatis · langsung terkonfirmasi lunas tanpa upload bukti',
  },
  mandiri_va: {
    label: 'Mandiri Virtual Account',
    note: 'Mandiri Bill / VA · verifikasi otomatis tanpa upload bukti',
  },
  gopay: {
    label: 'GoPay',
    note: 'Bayar langsung lewat GoPay · verifikasi otomatis tanpa upload bukti',
  },
  shopeepay: {
    label: 'ShopeePay',
    note: 'Bayar instan lewat ShopeePay · verifikasi otomatis tanpa upload bukti',
  },
};

export function CheckoutPaymentSection({
  methods,
  selectedMethod,
  paymentGatewayEnabled,
  paymentGatewayNote,
  onSelectPaymentMethod,
}: CheckoutPaymentSectionProps) {
  return (
    <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-on-surface" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-on-surface">
            3. Metode Pembayaran
          </h2>
        </div>
        <span
          className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
            paymentGatewayEnabled
              ? 'bg-emerald-primary/15 text-emerald-primary'
              : 'bg-surface-container text-on-surface-variant'
          }`}
        >
          {paymentGatewayEnabled ? 'Verifikasi Otomatis · Tanpa Upload Bukti' : 'Transfer Manual · Verifikasi Admin'}
        </span>
      </div>

      {!paymentGatewayEnabled && paymentGatewayNote && (
        <p className="text-xs text-on-surface-variant bg-surface-container-low border border-border-subtle/70 rounded-xl px-3.5 py-2.5 leading-relaxed">
          {paymentGatewayNote}
        </p>
      )}

      <div className="flex flex-col gap-2" role="group" aria-label="Pilih metode pembayaran">
        {methods.map((pm) => {
          const selected = selectedMethod === pm.id;
          const autoCopy = AUTO_GATEWAY_METHOD_LABELS[pm.id];
          const displayLabel = paymentGatewayEnabled && autoCopy ? autoCopy.label : pm.label;
          const displayNote = paymentGatewayEnabled && autoCopy ? autoCopy.note : pm.note;
          return (
            <button
              key={pm.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onSelectPaymentMethod(pm.id)}
              className={`p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-all ${
                selected
                  ? 'border-primary bg-primary/[0.04]'
                  : 'border-border-subtle hover:border-border-strong'
              }`}
            >
              <div>
                <span className="font-display text-sm font-bold text-on-surface block">
                  {displayLabel}
                </span>
                <span className="text-xs text-on-surface-variant">{displayNote}</span>
              </div>
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                  selected ? 'bg-primary border-primary text-white' : 'border-border-strong'
                }`}
              >
                {selected && <Check className="w-3 h-3" aria-hidden="true" />}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
