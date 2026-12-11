import React from 'react';

interface CrewmatePalette {
  name: string;
  body: string;
  shade: string;
}

const CREWMATE_PALETTES: CrewmatePalette[] = [
  { name: 'Vermelho', body: '#C51111', shade: '#7A0838' },
  { name: 'Azul', body: '#132ED1', shade: '#09158E' },
  { name: 'Verde', body: '#117F2D', shade: '#0A4D2E' },
  { name: 'Rosa', body: '#ED54BA', shade: '#AB2BAD' },
  { name: 'Laranja', body: '#EF7D0D', shade: '#B33E15' },
  { name: 'Amarelo', body: '#F5F557', shade: '#C38823' },
  { name: 'Ciano', body: '#38FEDC', shade: '#24A8BE' },
  { name: 'Roxo', body: '#6B2FBB', shade: '#3B177C' },
  { name: 'Lima', body: '#50EF39', shade: '#15A742' },
  { name: 'Branco', body: '#D6E0F0', shade: '#8394BF' },
  { name: 'Marrom', body: '#71491E', shade: '#5E2615' },
  { name: 'Coral', body: '#D76464', shade: '#9B3A48' },
];

export function getCrewmateColor(userId: number): CrewmatePalette {
  const idx = Math.abs(Math.floor(userId)) % CREWMATE_PALETTES.length;
  return CREWMATE_PALETTES[idx];
}

interface CrewmateAvatarProps {
  userId: number;
  alive?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_PX: Record<NonNullable<CrewmateAvatarProps['size']>, number> = {
  xs: 22,
  sm: 28,
  md: 38,
  lg: 54,
  xl: 88,
};

/**
 * Bonequinho icônico estilo Among Us em SVG (cor única determinística por jogador,
 * versão fantasma translúcida quando eliminado).
 */
export function CrewmateAvatar({
  userId,
  alive = true,
  size = 'sm',
  className = '',
}: CrewmateAvatarProps) {
  const palette = getCrewmateColor(userId);
  const px = SIZE_PX[size];

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${!alive ? 'opacity-55 grayscale-[35%]' : ''} ${className}`}
    >
      {/* Mochila traseira */}
      <rect
        x="7"
        y="22"
        width="12"
        height="24"
        rx="6"
        fill={palette.shade}
        stroke="#09090F"
        strokeWidth="3.2"
      />

      {alive ? (
        <>
          {/* Corpo principal */}
          <path
            d="M17 24C17 12.954 24.5 7 35 7C45.5 7 52 12.954 52 24V51C52 54.314 49.314 57 46 57H41C38.791 57 37 55.209 37 53V49H31V53C31 55.209 29.209 57 27 57H22C19.239 57 17 54.761 17 52V24Z"
            fill={palette.body}
            stroke="#09090F"
            strokeWidth="3.2"
            strokeLinejoin="round"
          />
          {/* Sombra inferior do traje */}
          <path
            d="M18.6 42C24 45.5 39 46 50.4 41.5V51C50.4 53.4 48.4 55.4 46 55.4H41C39.6 55.4 38.6 54.4 38.6 53V47.4H29.4V53C29.4 54.4 28.4 55.4 27 55.4H22C20.1 55.4 18.6 53.9 18.6 52V42Z"
            fill={palette.shade}
            opacity="0.45"
          />
        </>
      ) : (
        /* Versão fantasma (eliminado) com base ondulada */
        <path
          d="M17 24C17 12.954 24.5 7 35 7C45.5 7 52 12.954 52 24V51C52 54 48 56 45 53C42 50 39 56 35 54C31 52 28 57 24 54C20 51 17 55 17 50V24Z"
          fill={palette.body}
          fillOpacity="0.72"
          stroke="#09090F"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
      )}

      {/* Visor espacial */}
      <rect
        x="30"
        y="16"
        width="25"
        height="15"
        rx="7.5"
        fill="#7DD3FC"
        stroke="#09090F"
        strokeWidth="3.2"
      />
      {/* Reflexo do visor */}
      <rect x="35" y="19.5" width="13" height="4.5" rx="2.25" fill="#E0F2FE" opacity="0.95" />

      {/* X sobre o visor quando eliminado */}
      {!alive && (
        <g stroke="#09090F" strokeWidth="2.8" strokeLinecap="round">
          <line x1="38" y1="20" x2="47" y2="27" />
          <line x1="47" y1="20" x2="38" y2="27" />
        </g>
      )}
    </svg>
  );
}
