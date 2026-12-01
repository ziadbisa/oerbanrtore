import { useState } from 'react';
import { ShieldCheck, ArrowRight } from 'lucide-react';
import { GarmentSize } from '../types';
import { SIZE_SPOTLIGHT_CHART, calculateRecommendedSize } from '../data/catalog';

interface SizeSpotlightProps {
  selectedSize: GarmentSize;
  onSelectSize: (size: GarmentSize) => void;
  onInspectGarmentWithSize: (size: GarmentSize) => void;
}

const SIZES: GarmentSize[] = ['S', 'M', 'L', 'XL'];

const SCALE_MAP: Record<GarmentSize, number> = {
  S: 0.91,
  M: 0.96,
  L: 1.0,
  XL: 1.06,
};

export function SizeSpotlight({
  selectedSize,
  onSelectSize,
  onInspectGarmentWithSize,
}: SizeSpotlightProps) {
  const [heightCm, setHeightCm] = useState(174);
  const [weightKg, setWeightKg] = useState(68);

  const specs = SIZE_SPOTLIGHT_CHART[selectedSize];
  const recommendation = calculateRecommendedSize(heightCm, weightKg);
  const svgScale = SCALE_MAP[selectedSize];

  return (
    <section
      id="size-spotlight"
      className="w-full px-4 sm:px-6 lg:px-10 py-10 lg:py-16 bg-surface"
    >
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-on-surface text-balance">
              Temukan ukuran <span className="italic font-normal">yang paling pas.</span>
            </h2>
            <p className="text-sm text-on-surface-variant mt-1.5 max-w-xl">
              Pilih ukuran atau atur tinggi &amp; berat badanmu untuk melihat detail ukuran baju secara langsung.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onInspectGarmentWithSize(recommendation.size)}
            className="self-start md:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-on-primary text-xs font-semibold uppercase tracking-wider hover:bg-primary-container transition-colors whitespace-nowrap shrink-0 active:scale-95"
          >
            <span>Lihat Detail Size {recommendation.size}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Schematic + Calculator Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Garment Wireframe & Live Dimension Readout */}
          <div className="lg:col-span-7 bg-surface-white rounded-xl p-4 sm:p-6 shadow-sm border border-border-subtle/50 flex flex-col gap-4 justify-between">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                PILIH UKURAN:
              </span>
              <div className="flex items-center gap-2" role="group" aria-label="Pilih ukuran kaos">
                {SIZES.map((size) => {
                  const active = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => onSelectSize(size)}
                      aria-pressed={active}
                      className={`w-11 h-11 rounded-lg font-display text-sm font-bold flex items-center justify-center transition-all duration-150 focus-visible:outline-2 focus-visible:outline-primary ${
                        active
                          ? 'bg-primary text-on-primary shadow-md'
                          : 'bg-surface-container text-on-surface hover:bg-surface-container-high'
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Technical Diagram Schematic */}
            <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] bg-surface-container-low rounded-xl flex items-center justify-center p-4 overflow-hidden">
              <svg
                className="w-52 h-52 sm:w-64 sm:h-64 text-on-surface transition-transform duration-200"
                style={{ transform: `scale(${svgScale})` }}
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
                viewBox="0 0 200 200"
                aria-label={`Skema teknis ukuran ${selectedSize}: Lebar ${specs.chest} cm, Panjang ${specs.length} cm`}
              >
                {/* Garment Body Silhouette */}
                <path
                  d="M60 40 L80 48 C85 52 115 52 120 48 L140 40 L175 75 L150 95 L140 82 L140 170 L60 170 L60 82 L50 95 L25 75 Z"
                  fill="#FFFFFF"
                  fillOpacity="0.85"
                />
                {/* Inner Collar curve */}
                <path d="M80 48 C85 62 115 62 120 48" strokeWidth="1.5" />
                {/* Dimension Guidelines: Chest (Horizontal) */}
                <line
                  stroke="#71717A"
                  strokeDasharray="3 3"
                  strokeWidth="1.2"
                  x1="58"
                  x2="142"
                  y1="105"
                  y2="105"
                />
                {/* Dimension Guidelines: Length (Vertical) */}
                <line
                  stroke="#71717A"
                  strokeDasharray="3 3"
                  strokeWidth="1.2"
                  x1="148"
                  x2="148"
                  y1="48"
                  y2="170"
                />
                {/* Shoulder line */}
                <line
                  stroke="#A1A1AA"
                  strokeDasharray="2 3"
                  strokeWidth="1"
                  x1="60"
                  x2="140"
                  y1="40"
                  y2="40"
                />
              </svg>

              {/* Lebar Dada Callout */}
              <div className="absolute top-[49%] left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-volt-accent text-primary font-mono text-xs font-bold shadow-sm flex items-center gap-1.5 tabular-nums">
                <span className="text-[10px] text-on-surface-variant font-medium">LEBAR</span>
                <span>{specs.chest} cm</span>
              </div>

              {/* Panjang Baju Callout */}
              <div className="absolute right-3 sm:right-6 top-1/2 -translate-y-1/2 px-3 py-1 rounded-lg bg-volt-accent text-primary font-mono text-xs font-bold shadow-sm flex items-center gap-1.5 tabular-nums">
                <span className="text-[10px] text-on-surface-variant font-medium">PANJANG</span>
                <span>{specs.length} cm</span>
              </div>

              {/* Bottom Strip Specs */}
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-[11px] font-mono text-on-surface-variant">
                <span>BAHU: {specs.shoulder} cm</span>
                <span>LENGAN: {specs.sleeve} cm</span>
              </div>
            </div>
          </div>

          {/* Right: Smart Fit Recommendation Calculator */}
          <div className="lg:col-span-5 bg-surface-white rounded-xl p-4 sm:p-6 shadow-sm border border-border-subtle/50 flex flex-col justify-between gap-5">
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-secondary shrink-0" />
                  <span className="font-display text-sm font-bold text-on-surface">
                    Cek Kecocokan Ukuran
                  </span>
                </div>
                <span className="font-mono text-[11px] font-bold text-secondary uppercase tabular-nums">
                  {recommendation.accuracy}% COCOK
                </span>
              </div>

              {/* Interactive Height & Weight Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4 p-4 rounded-xl bg-surface-container">
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="fit-height-slider"
                      className="font-mono text-[11px] font-semibold uppercase text-text-muted"
                    >
                      Tinggi Badan
                    </label>
                    <span className="font-mono text-sm font-bold text-on-surface tabular-nums">
                      {heightCm} cm
                    </span>
                  </div>
                  <input
                    id="fit-height-slider"
                    type="range"
                    min={152}
                    max={195}
                    value={heightCm}
                    onChange={(e) => {
                      const nextH = Number(e.target.value);
                      setHeightCm(nextH);
                      const nextRec = calculateRecommendedSize(nextH, weightKg);
                      onSelectSize(nextRec.size);
                    }}
                    className="w-full accent-primary cursor-pointer h-2"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-text-muted tabular-nums">
                    <span>152 cm</span>
                    <span>195 cm</span>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="fit-weight-slider"
                      className="font-mono text-[11px] font-semibold uppercase text-text-muted"
                    >
                      Berat Badan
                    </label>
                    <span className="font-mono text-sm font-bold text-on-surface tabular-nums">
                      {weightKg} kg
                    </span>
                  </div>
                  <input
                    id="fit-weight-slider"
                    type="range"
                    min={44}
                    max={110}
                    value={weightKg}
                    onChange={(e) => {
                      const nextW = Number(e.target.value);
                      setWeightKg(nextW);
                      const nextRec = calculateRecommendedSize(heightCm, nextW);
                      onSelectSize(nextRec.size);
                    }}
                    className="w-full accent-primary cursor-pointer h-2"
                  />
                  <div className="flex justify-between font-mono text-[10px] text-text-muted tabular-nums">
                    <span>44 kg</span>
                    <span>110 kg</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Recommendation Output */}
            <div className="flex flex-col gap-3 p-4 rounded-xl bg-surface-container-low border border-border-subtle/70">
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-[11px] uppercase text-text-muted">
                  Rekomendasi Ukuran
                </span>
                <span className="font-display text-2xl font-bold text-primary">
                  Size {recommendation.size}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                Berdasarkan postur <strong className="text-on-surface tabular-nums">{heightCm} cm / {weightKg} kg</strong>,{' '}
                <strong className="text-on-surface">Size {recommendation.size}</strong> menghasilkan siluet{' '}
                <strong className="text-on-surface">{recommendation.silhouette}</strong> yang jatuh proporsional di bahu.
              </p>
              <button
                type="button"
                onClick={() => onSelectSize(recommendation.size)}
                className="w-full h-11 rounded-lg bg-volt-accent text-primary font-display text-xs font-bold uppercase tracking-wider hover:brightness-95 transition-all active:scale-[0.98]"
              >
                Pilih Size {recommendation.size}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
