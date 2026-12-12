import React from 'react';
import type { VehicleCategory } from '../types/rental';

/**
 * Faithful vector recreation of the official GUNA Rent A Car logo:
 * - Iconic white sports-car silhouette with rear ducktail spoiler, roofline arch,
 *   side mirror flick, and aerodynamic hood swoosh arching directly above the wordmark
 * - Wide, bold signature orange (#E8761A) "GUNA" lettering directly underneath
 */
export function GunaLogoMark({
  inverted = true,
  size = 'md',
}: {
  inverted?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const dimensions =
    size === 'lg'
      ? { width: 146, height: 54 }
      : size === 'sm'
        ? { width: 96, height: 36 }
        : { width: 118, height: 44 };

  const carFill = inverted ? '#FFFFFF' : '#141414';

  return (
    <span className="inline-flex items-center whitespace-nowrap shrink-0 select-none">
      <svg
        width={dimensions.width}
        height={dimensions.height}
        viewBox="0 0 220 82"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="GUNA Rent A Car"
        className="shrink-0"
      >
        {/* Official GUNA sports-car coupe silhouette arching over the wordmark */}
        <path
          d="M12 48 C9 39 11 30 19 25 L16 17 L34 16 C56 12 78 5 104 5 C124 5 140 12 152 21 C172 21 196 24 214 35 C195 29 172 26 146 27 C132 27 118 29 102 31 C116 26 130 24 143 24 C132 15 117 11 101 11 C79 11 58 17 44 25 L66 30 C46 29 30 30 22 36 C16 40 14 44 12 48 Z"
          fill={carFill}
        />
        {/* Side mirror flick */}
        <path
          d="M124 22 C128 19 134 19 137 22 C134 25 128 25 124 22 Z"
          fill={carFill}
        />
        {/* Rear highlight accent under ducktail */}
        <path
          d="M19 30 C26 26 36 25 48 26 C35 28 26 31 19 36 Z"
          fill={carFill}
          opacity="0.9"
        />

        {/* Wide bold signature GUNA wordmark in exact brand orange (#E8761A) */}
        <g fill="#E8761A">
          {/* G */}
          <path d="M40 36 C25 36 16 43 16 54 C16 65 25 72 42 72 C53 72 62 70 67 66 V51 H40 V58 H54 V62 C51 64 47 64 42 64 C33 64 29 60 29 54 C29 48 34 44 43 44 H65 V36 H40 Z" />
          {/* U */}
          <path d="M73 36 H87 V57 C87 62 91 64 98 64 C105 64 109 62 109 57 V36 H123 V57 C123 67 114 72 98 72 C82 72 73 67 73 57 V36 Z" />
          {/* N */}
          <path d="M130 36 H144 L164 56 V36 H177 V72 H164 L143 52 V72 H130 V36 Z" />
          {/* A */}
          <path d="M188 36 H204 L218 72 H203 L200 64 H187 L184 72 H172 L188 36 Z M190 56 H198 L194 45 L190 56 Z" />
        </g>
      </svg>
    </span>
  );
}

export function VehicleEditorialVisual({
  make,
  model,
  category,
  seatingCapacity,
}: {
  make: string;
  model: string;
  category: VehicleCategory;
  seatingCapacity: number;
}) {
  const isMpvOrSuv = category.includes('7-Seater') || category.includes('SUV');

  return (
    <div className="w-full h-full bg-gradient-to-br from-[#141418] via-[#1c1a18] to-[#0f0f12] flex flex-col justify-between p-6 select-none">
      <div className="flex items-center justify-between text-xs text-zinc-400">
        <span className="font-medium text-zinc-200">{make}</span>
        <span>{seatingCapacity > 0 ? `${seatingCapacity} Seater` : category}</span>
      </div>

      <div className="my-auto flex flex-col items-center justify-center py-2">
        <svg
          viewBox="0 0 280 110"
          className="w-full max-w-[230px] h-auto text-zinc-200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <line x1="16" y1="90" x2="264" y2="90" stroke="#3f3f46" strokeWidth="1.5" />
          {isMpvOrSuv ? (
            <>
              <path
                d="M36 76H246C250 76 252 72 252 67V56C252 50 247 46 241 44L204 38L178 21C172 17 165 15 157 15H76C65 15 56 21 51 31L36 53C32 58 30 63 30 68C30 73 32 76 36 76Z"
                stroke="currentColor"
                strokeWidth="2.2"
                fill="#18181b"
              />
              <path
                d="M66 43L76 24H122V43H66ZM132 24H162L186 43H132V24Z"
                stroke="#E8761A"
                strokeWidth="1.6"
                fill="rgba(232,118,26,0.12)"
              />
            </>
          ) : (
            <>
              <path
                d="M28 76H252C256 76 258 72 258 67V58C258 51 252 46 244 44L205 39L176 21C169 17 160 15 150 15H104C92 15 81 20 73 29L58 43L32 48C26 50 23 55 23 62V69C23 73 25 76 28 76Z"
                stroke="currentColor"
                strokeWidth="2.2"
                fill="#18181b"
              />
              <path
                d="M78 43L94 24H136V43H78ZM145 24H165L190 43H145V24Z"
                stroke="#E8761A"
                strokeWidth="1.6"
                fill="rgba(232,118,26,0.12)"
              />
            </>
          )}
          <circle cx="78" cy="77" r="14" fill="#09090b" stroke="currentColor" strokeWidth="2.4" />
          <circle cx="78" cy="77" r="6" fill="rgba(232,118,26,0.2)" stroke="#E8761A" strokeWidth="1.5" />
          <circle cx="204" cy="77" r="14" fill="#09090b" stroke="currentColor" strokeWidth="2.4" />
          <circle cx="204" cy="77" r="6" fill="rgba(232,118,26,0.2)" stroke="#E8761A" strokeWidth="1.5" />
        </svg>
      </div>

      <div className="flex items-center justify-between border-t border-white/10 pt-3">
        <span className="text-sm font-semibold text-white">{model}</span>
        <span className="text-xs text-zinc-400">Trichy Fleet Unit</span>
      </div>
    </div>
  );
}
