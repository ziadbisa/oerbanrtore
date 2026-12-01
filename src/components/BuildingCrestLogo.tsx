import { useId } from 'react';

interface BuildingCrestLogoProps {
  className?: string;
}

export function BuildingCrestLogo({ className = 'w-[28px] h-[36px]' }: BuildingCrestLogoProps) {
  const uid = useId();
  const leftClipId = `${uid}-left`;
  const rightClipId = `${uid}-right`;

  return (
    <svg
      viewBox="0 0 64 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <clipPath id={leftClipId}>
          <path d="M10 44 H32 V74 C19.5 74 10 65.5 10 53 Z" />
        </clipPath>
        <clipPath id={rightClipId}>
          <path d="M32 44 H54 V53 C54 65.5 44.5 74 32 74 Z" />
        </clipPath>
      </defs>

      {/* 3 Upright Building Towers (3-finger silhouette) */}
      {/* Tower 1 (Left - index finger height, stepped crown with horizontal bars) */}
      <line x1="17" y1="9" x2="17" y2="14" stroke="#111111" strokeWidth="2.4" strokeLinecap="square" />
      <rect x="13.5" y="13.5" width="7" height="3.5" fill="#111111" />
      <rect x="10.5" y="17" width="13" height="27" stroke="#111111" strokeWidth="2.3" fill="none" />
      <line x1="17" y1="17" x2="17" y2="44" stroke="#111111" strokeWidth="1.9" />
      <line x1="10.5" y1="22" x2="23.5" y2="22" stroke="#111111" strokeWidth="1.8" />
      <line x1="10.5" y1="27.5" x2="23.5" y2="27.5" stroke="#111111" strokeWidth="1.8" />
      <line x1="10.5" y1="33" x2="23.5" y2="33" stroke="#111111" strokeWidth="1.8" />
      <line x1="10.5" y1="38.5" x2="23.5" y2="38.5" stroke="#111111" strokeWidth="1.8" />

      {/* Tower 2 (Center - tallest middle-finger height, pitched roof) */}
      <path d="M26 44 V11 L32 4.5 L38 11 V44 Z" fill="#111111" />
      <line x1="32" y1="5.5" x2="32" y2="44" stroke="#FFFFFF" strokeWidth="1.9" />
      <rect x="28.3" y="14.5" width="2" height="2.6" fill="#FFFFFF" />
      <rect x="33.7" y="19" width="2" height="2.6" fill="#FFFFFF" />
      <rect x="28.3" y="25" width="2" height="2.6" fill="#FFFFFF" />
      <rect x="33.7" y="30" width="2" height="2.6" fill="#FFFFFF" />
      <rect x="28.3" y="35.5" width="2" height="2.6" fill="#FFFFFF" />

      {/* Tower 3 (Right - ring-finger height, angled roof) */}
      <path d="M40.5 44 V21.5 L47 16 L53.5 21.5 V44 Z" fill="#111111" />
      <line x1="47" y1="16.5" x2="47" y2="44" stroke="#FFFFFF" strokeWidth="1.8" />
      <rect x="43" y="24.5" width="2" height="2.4" fill="#FFFFFF" />
      <rect x="49" y="29" width="2" height="2.4" fill="#FFFFFF" />
      <rect x="43" y="35" width="2" height="2.4" fill="#FFFFFF" />

      {/* Shield Left Half: Solid black with 4 white plus crosses */}
      <g clipPath={`url(#${leftClipId})`}>
        <rect x="10" y="44" width="22" height="31" fill="#111111" />
        <path d="M16 52 V56 M14 54 H18" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="square" />
        <path d="M21.5 52 V56 M19.5 54 H23.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="square" />
        <path d="M27 52 V56 M25 54 H29" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="square" />
        <path d="M21.5 59 V63 M19.5 61 H23.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="square" />
      </g>

      {/* Shield Right Half: Crisp horizontal waves */}
      <g clipPath={`url(#${rightClipId})`} stroke="#111111" strokeWidth="1.9" strokeLinecap="round" fill="none">
        <path d="M31 48.5 Q34.5 46.5 38 48.5 T45 48.5 T55 48.5" />
        <path d="M31 53 Q34.5 51 38 53 T45 53 T55 53" />
        <path d="M31 57.5 Q34.5 55.5 38 57.5 T45 57.5 T55 57.5" />
        <path d="M31 62 Q34.5 60 38 62 T45 62 T55 62" />
        <path d="M31 66.5 Q34.5 64.5 38 66.5 T45 66.5 T55 66.5" />
        <path d="M31 71 Q34.5 69 38 71 T45 71 T55 71" />
      </g>

      {/* Shield outer U-frame & center vertical divider */}
      <path
        d="M10 44 H54 V53 C54 65.5 44.5 74 32 74 C19.5 74 10 65.5 10 53 Z"
        stroke="#111111"
        strokeWidth="2.4"
        strokeLinejoin="round"
        fill="none"
      />
      <line x1="32" y1="44" x2="32" y2="74" stroke="#111111" strokeWidth="2.2" />
    </svg>
  );
}
