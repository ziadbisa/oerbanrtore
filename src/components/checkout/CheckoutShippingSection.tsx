import { Truck } from 'lucide-react';
import type { ShippingMethodId } from '../../types';
import { formatIDR } from '../../utils/formatters';
import type { LiveCourierRateOption, RegionalShippingQuote } from '../../utils/shippingZones';

interface CheckoutShippingSectionProps {
  regulerEnabled: boolean;
  instantEnabled: boolean;
  freeShippingMinSubtotal: number;
  effectiveShippingMethod: ShippingMethodId;
  regionalQuote: RegionalShippingQuote;
  postalCode: string;
  biteshipConfigured: boolean;
  liveCourierRates: LiveCourierRateOption[];
  onSelectShippingMethod: (method: ShippingMethodId) => void;
}

export function CheckoutShippingSection({
  regulerEnabled,
  instantEnabled,
  freeShippingMinSubtotal,
  effectiveShippingMethod,
  regionalQuote,
  postalCode,
  biteshipConfigured,
  liveCourierRates,
  onSelectShippingMethod,
}: CheckoutShippingSectionProps) {
  const regulerCost = regionalQuote.regulerCost;

  return (
    <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Truck className="w-4 h-4 text-on-surface" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-on-surface">
            2. Metode Pengiriman
          </h2>
        </div>
        <span className="font-mono text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-surface-container text-on-surface-variant">
          Zona: {regionalQuote.zoneLabel} · {regionalQuote.billableKg} kg
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="group" aria-label="Pilih metode pengiriman">
        {regulerEnabled && (
          <button
            type="button"
            aria-pressed={effectiveShippingMethod === 'reguler'}
            onClick={() => onSelectShippingMethod('reguler')}
            className={`p-4 rounded-xl border text-left transition-all ${
              effectiveShippingMethod === 'reguler'
                ? 'border-primary bg-primary/[0.04]'
                : 'border-border-subtle hover:border-border-strong'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-bold text-on-surface">
                Reguler Nasional
              </span>
              <span className="font-mono text-xs font-bold text-emerald-primary">
                {regulerCost === 0 ? 'GRATIS' : formatIDR(regulerCost)}
              </span>
            </div>
            <p className="text-xs text-on-surface-variant mt-1">
              Estimasi tiba {regionalQuote.estimatedDays} (Zona {regionalQuote.zoneLabel}).
            </p>
            {regionalQuote.freeShippingSubsidy > 0 && regulerCost > 0 && (
              <p className="text-[11px] font-semibold text-emerald-primary mt-1">
                Termasuk subsidi ongkir -{formatIDR(regionalQuote.freeShippingSubsidy)} (tarif awal{' '}
                {formatIDR(regionalQuote.rawRegulerCost)}).
              </p>
            )}
            {regionalQuote.freeShippingSubsidy === 0 && (
              <p className="text-[11px] text-text-muted mt-1">
                Gratis / subsidi ongkir mulai belanja {formatIDR(freeShippingMinSubtotal)}.
              </p>
            )}
          </button>
        )}

        {instantEnabled && (
          <button
            type="button"
            disabled={!regionalQuote.instantAvailable}
            aria-pressed={effectiveShippingMethod === 'instant'}
            onClick={() => {
              if (regionalQuote.instantAvailable) onSelectShippingMethod('instant');
            }}
            className={`p-4 rounded-xl border text-left transition-all ${
              !regionalQuote.instantAvailable
                ? 'border-border-subtle bg-surface-container-low/60 opacity-60 cursor-not-allowed'
                : effectiveShippingMethod === 'instant'
                  ? 'border-primary bg-primary/[0.04]'
                  : 'border-border-subtle hover:border-border-strong'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-sm font-bold text-on-surface">
                Instant Same-Day
              </span>
              <span className="font-mono text-xs font-bold text-on-surface">
                {regionalQuote.instantAvailable
                  ? formatIDR(regionalQuote.instantCost)
                  : 'Jabodetabek'}
              </span>
            </div>
            <p className="text-xs text-on-surface-variant mt-1">
              {regionalQuote.instantAvailable
                ? 'Prioritas kirim hari ini dari gudang Jakarta.'
                : regionalQuote.instantUnavailableReason}
            </p>
          </button>
        )}
      </div>

      {biteshipConfigured && liveCourierRates.length > 0 && (
        <div className="p-3 rounded-xl bg-surface-container-low border border-border-subtle/70 flex flex-col gap-1.5">
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-muted">
            Referensi Tarif Kurir Live (Biteship · Kode Pos {postalCode})
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {liveCourierRates.slice(0, 4).map((rate) => (
              <div
                key={`${rate.courierCode}-${rate.serviceName}`}
                className="flex items-center justify-between text-[11px] bg-surface-white px-2.5 py-1.5 rounded-lg border border-border-subtle/50"
              >
                <span className="font-semibold text-on-surface truncate pr-2">
                  {rate.courierName} {rate.serviceName} ({rate.estimatedDays})
                </span>
                <span className="font-mono font-bold text-on-surface shrink-0">
                  {formatIDR(rate.price)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
