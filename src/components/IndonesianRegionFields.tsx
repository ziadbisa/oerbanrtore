import { useId } from 'react';
import {
  INDONESIA_REGIONS,
  getCitiesByProvince,
  getDistrictsByCity,
  getPostalCodesByDistrict,
} from '../data/indonesiaRegions';

interface IndonesianRegionFieldsProps {
  province: string;
  city: string;
  district: string;
  postalCode: string;
  onChange: (next: {
    province: string;
    city: string;
    district: string;
    postalCode: string;
  }) => void;
}

const CUSTOM_VALUE = '__CUSTOM__';

export function IndonesianRegionFields({
  province,
  city,
  district,
  postalCode,
  onChange,
}: IndonesianRegionFieldsProps) {
  const idPrefix = useId();
  const provinceId = `${idPrefix}-province`;
  const cityId = `${idPrefix}-city`;
  const districtId = `${idPrefix}-district`;
  const postalId = `${idPrefix}-postal`;

  const provinceNames = INDONESIA_REGIONS.map((p) => p.name);
  const isProvinceListed = province === '' || provinceNames.includes(province);

  const cityOptions = getCitiesByProvince(province);
  const cityNames = cityOptions.map((c) => c.name);
  const isCityListed = city === '' || cityNames.includes(city);

  const districtOptions = getDistrictsByCity(province, city);
  const districtNames = districtOptions.map((d) => d.name);
  const isDistrictListed = district === '' || districtNames.includes(district);

  const postalOptions = getPostalCodesByDistrict(province, city, district);
  const isPostalListed = postalCode === '' || postalOptions.includes(postalCode);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
      {/* Provinsi */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={provinceId}
          className="text-[11px] font-semibold uppercase tracking-wider text-text-muted"
        >
          Provinsi
        </label>
        <select
          id={provinceId}
          value={isProvinceListed ? province : CUSTOM_VALUE}
          onChange={(e) => {
            const val = e.target.value;
            if (val === CUSTOM_VALUE) {
              onChange({ province: ' ', city: '', district: '', postalCode: '' });
              return;
            }
            onChange({ province: val, city: '', district: '', postalCode: '' });
          }}
          className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface"
        >
          <option value="">Pilih Provinsi di Indonesia</option>
          {provinceNames.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
          <option value={CUSTOM_VALUE}>Lainnya (Ketik Manual)</option>
        </select>
        {!isProvinceListed && (
          <input
            type="text"
            aria-label="Ketik nama provinsi manual"
            value={province.trimStart()}
            onChange={(e) =>
              onChange({ province: e.target.value, city: '', district: '', postalCode: '' })
            }
            placeholder="Ketik nama provinsi"
            className="w-full h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle text-sm"
          />
        )}
      </div>

      {/* Kota / Kabupaten */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={cityId}
          className="text-[11px] font-semibold uppercase tracking-wider text-text-muted"
        >
          Kota / Kabupaten
        </label>
        {cityOptions.length > 0 ? (
          <>
            <select
              id={cityId}
              value={isCityListed ? city : CUSTOM_VALUE}
              disabled={!province.trim()}
              onChange={(e) => {
                const val = e.target.value;
                if (val === CUSTOM_VALUE) {
                  onChange({ province, city: ' ', district: '', postalCode: '' });
                  return;
                }
                onChange({ province, city: val, district: '', postalCode: '' });
              }}
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface disabled:opacity-60"
            >
              <option value="">Pilih Kota / Kabupaten</option>
              {cityNames.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value={CUSTOM_VALUE}>Lainnya (Ketik Manual)</option>
            </select>
            {!isCityListed && (
              <input
                type="text"
                aria-label="Ketik nama kota atau kabupaten manual"
                value={city.trimStart()}
                onChange={(e) =>
                  onChange({ province, city: e.target.value, district: '', postalCode: '' })
                }
                placeholder="Ketik nama kota / kabupaten"
                className="w-full h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle text-sm"
              />
            )}
          </>
        ) : (
          <input
            id={cityId}
            type="text"
            value={city}
            disabled={!province.trim()}
            onChange={(e) =>
              onChange({ province, city: e.target.value, district: '', postalCode: '' })
            }
            placeholder={province.trim() ? 'Ketik Kota / Kabupaten' : 'Pilih Provinsi dahulu'}
            className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface disabled:opacity-60"
          />
        )}
      </div>

      {/* Kecamatan */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={districtId}
          className="text-[11px] font-semibold uppercase tracking-wider text-text-muted"
        >
          Kecamatan
        </label>
        {districtOptions.length > 0 ? (
          <>
            <select
              id={districtId}
              value={isDistrictListed ? district : CUSTOM_VALUE}
              disabled={!city.trim()}
              onChange={(e) => {
                const val = e.target.value;
                if (val === CUSTOM_VALUE) {
                  onChange({ province, city, district: ' ', postalCode: '' });
                  return;
                }
                const matchingPostals = getPostalCodesByDistrict(province, city, val);
                onChange({
                  province,
                  city,
                  district: val,
                  postalCode: matchingPostals[0] || '',
                });
              }}
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface disabled:opacity-60"
            >
              <option value="">Pilih Kecamatan</option>
              {districtNames.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
              <option value={CUSTOM_VALUE}>Lainnya (Ketik Manual)</option>
            </select>
            {!isDistrictListed && (
              <input
                type="text"
                aria-label="Ketik nama kecamatan manual"
                value={district.trimStart()}
                onChange={(e) =>
                  onChange({ province, city, district: e.target.value, postalCode: '' })
                }
                placeholder="Ketik nama kecamatan"
                className="w-full h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle text-sm"
              />
            )}
          </>
        ) : (
          <input
            id={districtId}
            type="text"
            value={district}
            disabled={!city.trim()}
            onChange={(e) => onChange({ province, city, district: e.target.value, postalCode })}
            placeholder={city.trim() ? 'Ketik Kecamatan' : 'Pilih Kota dahulu'}
            className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle text-sm text-on-surface disabled:opacity-60"
          />
        )}
      </div>

      {/* Kode Pos */}
      <div className="flex flex-col gap-1.5">
        <label
          htmlFor={postalId}
          className="text-[11px] font-semibold uppercase tracking-wider text-text-muted"
        >
          Kode Pos
        </label>
        {postalOptions.length > 0 ? (
          <>
            <select
              id={postalId}
              value={isPostalListed ? postalCode : CUSTOM_VALUE}
              disabled={!district.trim()}
              onChange={(e) => {
                const val = e.target.value;
                if (val === CUSTOM_VALUE) {
                  onChange({ province, city, district, postalCode: ' ' });
                  return;
                }
                onChange({ province, city, district, postalCode: val });
              }}
              className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm text-on-surface disabled:opacity-60"
            >
              <option value="">Pilih Kode Pos</option>
              {postalOptions.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
              <option value={CUSTOM_VALUE}>Lainnya (Ketik Manual)</option>
            </select>
            {!isPostalListed && (
              <input
                type="text"
                aria-label="Ketik 5 digit kode pos manual"
                inputMode="numeric"
                maxLength={5}
                value={postalCode.trimStart()}
                onChange={(e) =>
                  onChange({ province, city, district, postalCode: e.target.value })
                }
                placeholder="Ketik 5 digit kode pos"
                className="w-full h-10 px-3.5 rounded-xl bg-surface-white border border-border-subtle font-mono text-sm"
              />
            )}
          </>
        ) : (
          <input
            id={postalId}
            type="text"
            inputMode="numeric"
            maxLength={5}
            value={postalCode}
            disabled={!district.trim()}
            onChange={(e) => onChange({ province, city, district, postalCode: e.target.value })}
            placeholder={district.trim() ? 'Kode Pos (5 digit)' : 'Pilih Kecamatan dahulu'}
            className="w-full h-11 px-3.5 rounded-xl bg-surface-container-low border border-border-subtle font-mono text-sm text-on-surface disabled:opacity-60"
          />
        )}
      </div>
    </div>
  );
}
