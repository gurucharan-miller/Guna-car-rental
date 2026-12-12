import React from 'react';
import type { VehicleCategory } from '../types/rental';

export const OFFICIAL_GUNA_LOGO_SRC = '/assets/aistudio/image_e3e7971f.png';

/**
 * Official GUNA Rent A Car brand mark:
 * - White sports-car roofline silhouette above bold burnt-orange "GUNA" typography
 * - Uses `mix-blend-lighten` on dark obsidian surfaces so the black background melts away cleanly
 * - Automatically wraps inside a crisp compact dark pill when displayed on light (#FAFAFA) surfaces
 */
export function GunaLogoMark({
  inverted = true,
  size = 'md',
}: {
  inverted?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const heightClass =
    size === 'lg' ? 'h-12 sm:h-14' : size === 'sm' ? 'h-8' : 'h-10 sm:h-11';

  if (!inverted) {
    return (
      <span className="inline-flex items-center whitespace-nowrap shrink-0 select-none rounded-full bg-[#050403] px-3 py-1 border border-black/10 shadow-[0_4px_14px_-6px_rgba(5,4,3,0.45)]">
        <img
          src={OFFICIAL_GUNA_LOGO_SRC}
          alt="GUNA Rent A Car"
          decoding="async"
          className={`${size === 'sm' ? 'h-6' : 'h-7 sm:h-8'} w-auto object-contain mix-blend-lighten block`}
        />
      </span>
    );
  }

  return (
    <span className="inline-flex items-center whitespace-nowrap shrink-0 select-none">
      <img
        src={OFFICIAL_GUNA_LOGO_SRC}
        alt="GUNA Rent A Car"
        decoding="async"
        className={`${heightClass} w-auto object-contain mix-blend-lighten block`}
      />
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
