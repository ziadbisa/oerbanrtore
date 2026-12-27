import type { RefObject } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Pencil } from 'lucide-react';
import { IndonesianRegionFields } from '../IndonesianRegionFields';
import type { BuyerProfile, SavedAddress } from '../../types';

export type CheckoutInvalidField = 'customerName' | 'phone' | 'address' | null;

interface CheckoutAddressSectionProps {
  savedAddresses: SavedAddress[];
  selectedAddressId: string;
  activeInitialAddress: BuyerProfile | null;
  buyerProfile: BuyerProfile | null;
  isEditingAddress: boolean;
  customerName: string;
  phone: string;
  address: string;
  province: string;
  city: string;
  district: string;
  postalCode: string;
  notes: string;
  invalidField: CheckoutInvalidField;
  nameInputRef: RefObject<HTMLInputElement | null>;
  phoneInputRef: RefObject<HTMLInputElement | null>;
  addressInputRef: RefObject<HTMLTextAreaElement | null>;
  onSelectSavedAddress: (id: string) => void;
  onStartEditing: () => void;
  onChangeName: (value: string) => void;
  onChangePhone: (value: string) => void;
  onChangeRegion: (next: {
    province: string;
    city: string;
    district: string;
    postalCode: string;
  }) => void;
  onChangeAddress: (value: string) => void;
  onChangeNotes: (value: string) => void;
  onSaveAddress: () => void;
}

export function CheckoutAddressSection({
  savedAddresses,
  selectedAddressId,
  activeInitialAddress,
  buyerProfile,
  isEditingAddress,
  customerName,
  phone,
  address,
  province,
  city,
  district,
  postalCode,
  notes,
  invalidField,
  nameInputRef,
  phoneInputRef,
  addressInputRef,
  onSelectSavedAddress,
  onStartEditing,
  onChangeName,
  onChangePhone,
  onChangeRegion,
  onChangeAddress,
  onChangeNotes,
  onSaveAddress,
}: CheckoutAddressSectionProps) {
  return (
    <div className="bg-surface-white rounded-2xl p-5 sm:p-6 border border-border-subtle/60 shadow-xs flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-on-surface" aria-hidden="true" />
          <h2 className="font-display text-base font-bold text-on-surface">
            1. Alamat Pengiriman
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/settings/alamat"
            className="text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:underline"
          >
            Kelola Alamat
          </Link>
          {!isEditingAddress && (
            <button
              type="button"
              onClick={onStartEditing}
              className="text-xs font-semibold text-on-surface hover:underline inline-flex items-center gap-1"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              Ubah Alamat
            </button>
          )}
        </div>
      </div>

      {savedAddresses.length > 0 && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Pilih alamat tersimpan">
          {savedAddresses.map((addr) => {
            const isSelected = addr.id === selectedAddressId;
            return (
              <button
                key={addr.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectSavedAddress(addr.id)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors inline-flex items-center gap-1.5 ${
                  isSelected
                    ? 'border-primary bg-primary text-white'
                    : 'border-border-subtle bg-surface-container-low text-on-surface hover:border-border-strong'
                }`}
              >
                <span>{addr.label}</span>
                {addr.isDefault && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded ${
                      isSelected
                        ? 'bg-volt-accent text-primary'
                        : 'bg-emerald-primary/15 text-emerald-primary'
                    }`}
                  >
                    Utama
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {!isEditingAddress && (activeInitialAddress || buyerProfile) ? (
        <div className="p-4 rounded-xl bg-surface-container-low border border-border-subtle/60 text-xs sm:text-sm text-on-surface-variant flex flex-col gap-1">
          <div className="font-bold text-on-surface">
            {customerName} · {phone}
          </div>
          <div>
            {address}, Kec. {district}, {city}, {province} {postalCode}
          </div>
          {notes && <div className="text-xs text-text-muted">Catatan: {notes}</div>}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Nama Penerima
              </span>
              <input
                ref={nameInputRef}
                type="text"
                autoComplete="name"
                value={customerName}
                onChange={(e) => onChangeName(e.target.value)}
                aria-invalid={invalidField === 'customerName' ? 'true' : undefined}
                aria-describedby={invalidField === 'customerName' ? 'checkout-form-error' : undefined}
                placeholder="Nama Lengkap Penerima"
                className={`h-11 px-3.5 rounded-xl bg-surface-container-low border text-sm ${
                  invalidField === 'customerName' ? 'border-crimson-danger' : 'border-border-subtle'
                }`}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                No. WhatsApp
              </span>
              <input
                ref={phoneInputRef}
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => onChangePhone(e.target.value)}
                aria-invalid={invalidField === 'phone' ? 'true' : undefined}
                aria-describedby={invalidField === 'phone' ? 'checkout-form-error' : undefined}
                placeholder="No. WhatsApp (08xxxxxxxx)"
                className={`h-11 px-3.5 rounded-xl bg-surface-container-low border text-sm ${
                  invalidField === 'phone' ? 'border-crimson-danger' : 'border-border-subtle'
                }`}
              />
            </label>
          </div>
          <IndonesianRegionFields
            province={province}
            city={city}
            district={district}
            postalCode={postalCode}
            onChange={onChangeRegion}
          />
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Alamat Lengkap
            </span>
            <textarea
              ref={addressInputRef}
              rows={2}
              autoComplete="street-address"
              value={address}
              onChange={(e) => onChangeAddress(e.target.value)}
              aria-invalid={invalidField === 'address' ? 'true' : undefined}
              aria-describedby={invalidField === 'address' ? 'checkout-form-error' : undefined}
              placeholder="Alamat lengkap (nama jalan, no rumah, gedung/apartemen)"
              className={`p-3.5 rounded-xl bg-surface-container-low border text-sm resize-none ${
                invalidField === 'address' ? 'border-crimson-danger' : 'border-border-subtle'
              }`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted">
              Catatan Kurir (Opsional)
            </span>
            <input
              type="text"
              value={notes}
              onChange={(e) => onChangeNotes(e.target.value)}
              placeholder="Catatan pengiriman untuk kurir (opsional)"
              className="h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm"
            />
          </label>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onSaveAddress}
              className="h-9 px-4 rounded-xl bg-primary text-white font-display text-xs font-bold uppercase tracking-wider"
            >
              Simpan Alamat
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
