import { AdminStoreSettings } from '../../../utils/adminSettings';

interface OrderShippingSettingsTabProps {
  value: AdminStoreSettings['orders'];
  onChange: (next: AdminStoreSettings['orders']) => void;
}

export function OrderShippingSettingsTab({ value, onChange }: OrderShippingSettingsTabProps) {
  return (
    <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-6">
      <div>
        <h2 className="font-display text-base font-bold text-on-surface mb-3">
          1. Mode Payment Gateway &amp; Metode Pembayaran
        </h2>

        <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle mb-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-display text-sm font-bold text-on-surface">
                  Payment Gateway Otomatis (Midtrans Snap)
                </span>
                <span
                  className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold uppercase ${
                    value.paymentGatewayEnabled
                      ? 'bg-emerald-primary/15 text-emerald-primary'
                      : 'bg-amber-500/15 text-amber-900'
                  }`}
                >
                  {value.paymentGatewayEnabled ? 'Aktif' : 'Nonaktif · Proses KYC'}
                </span>
              </div>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Biarkan nonaktif selama proses KYC Midtrans belum selesai agar pelanggan diarahkan langsung ke Transfer Manual + Upload Bukti Pembayaran.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-bold min-h-6 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={value.paymentGatewayEnabled}
                onChange={(e) =>
                  onChange({ ...value, paymentGatewayEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-primary"
              />
              {value.paymentGatewayEnabled ? 'Aktifkan Gateway' : 'Mode Manual'}
            </label>
          </div>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Catatan Status Pembayaran (Ditampilkan ke Pembeli Saat Mode Manual)
            </span>
            <input
              type="text"
              value={value.paymentGatewayNote}
              onChange={(e) => onChange({ ...value, paymentGatewayNote: e.target.value })}
              placeholder="Pembayaran menggunakan transfer manual & verifikasi admin..."
              className="w-full h-10 px-3 rounded-xl bg-surface-white border border-border-subtle text-xs sm:text-sm"
            />
          </label>

          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              URL Gambar Barcode QRIS Statis (Opsional — Untuk Mode Manual Saat KYC)
            </span>
            <input
              type="text"
              inputMode="url"
              value={value.manualQrisImageUrl || ''}
              onChange={(e) => onChange({ ...value, manualQrisImageUrl: e.target.value })}
              placeholder="https://... atau /qris-merchant.png"
              className="w-full h-10 px-3 rounded-xl bg-surface-white border border-border-subtle text-xs sm:text-sm"
            />
          </label>
        </div>

        <div className="flex flex-col gap-2.5">
          {value.paymentMethods.map((pm) => (
            <div
              key={pm.id}
              className="p-3.5 rounded-xl bg-surface-container-low border border-border-subtle flex flex-wrap items-center justify-between gap-3"
            >
              <div>
                <span className="font-display text-sm font-bold text-on-surface block">
                  {pm.label}
                </span>
                <span className="text-xs text-on-surface-variant">{pm.note}</span>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold min-h-6 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pm.enabled}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      paymentMethods: value.paymentMethods.map((item) =>
                        item.id === pm.id ? { ...item, enabled: e.target.checked } : item
                      ),
                    })
                  }
                  className="w-4 h-4 accent-primary"
                />
                {pm.enabled ? 'Aktif' : 'Nonaktif'}
              </label>
            </div>
          ))}
        </div>
      </div>

      <div className="pt-5 border-t border-border-subtle/60">
        <h2 className="font-display text-base font-bold text-on-surface mb-3">
          2. Kurir, Tarif, &amp; Batas Gratis Ongkir
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Tarif Reguler (IDR)
            </span>
            <input
              type="number"
              min={0}
              step={1000}
              value={value.regulerCost}
              onChange={(e) => onChange({ ...value, regulerCost: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Tarif Instant (IDR)
            </span>
            <input
              type="number"
              min={0}
              step={1000}
              value={value.instantCost}
              onChange={(e) => onChange({ ...value, instantCost: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Min. Gratis Ongkir (IDR)
            </span>
            <input
              type="number"
              min={0}
              step={50000}
              value={value.freeShippingMinSubtotal}
              onChange={(e) =>
                onChange({ ...value, freeShippingMinSubtotal: Number(e.target.value) })
              }
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
            />
          </label>
        </div>
      </div>

      <div className="pt-5 border-t border-border-subtle/60">
        <h2 className="font-display text-base font-bold text-on-surface mb-3">
          3. Otomatisasi Alur Status Pesanan
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Batas Waktu Pembayaran (Menit)
            </span>
            <input
              type="number"
              min={15}
              max={1440}
              value={value.paymentDeadlineMinutes}
              onChange={(e) =>
                onChange({ ...value, paymentDeadlineMinutes: Number(e.target.value) })
              }
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-semibold uppercase text-text-muted block mb-1">
              Auto-Complete Setelah Dikirim (Hari)
            </span>
            <input
              type="number"
              min={1}
              max={30}
              value={value.autoCompleteDays}
              onChange={(e) => onChange({ ...value, autoCompleteDays: Number(e.target.value) })}
              className="w-full h-10 px-3 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm"
            />
          </label>
        </div>
        <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold mt-3 min-h-6 cursor-pointer">
          <input
            type="checkbox"
            checked={value.autoCancelUnpaid}
            onChange={(e) => onChange({ ...value, autoCancelUnpaid: e.target.checked })}
            className="w-4 h-4 accent-primary"
          />
          Otomatis batalkan &amp; kembalikan stok jika melewati batas pembayaran tanpa bukti transfer
        </label>
      </div>
    </div>
  );
}
