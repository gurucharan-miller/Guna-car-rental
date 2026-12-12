import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { OFFICIAL_GUNA_LOGO_SRC } from './GunaBrandMark';

/**
 * Ultra-fast (< 1.2s), non-blocking initial branded entrance overlay for `/`.
 * - Main storefront DOM renders immediately underneath so SEO crawlers and
 *   first-paint metrics are never blocked.
 * - Automatically bypassed for users preferring reduced motion.
 */
export function BrandPreloader() {
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return false;
      }
    } catch {
      // Ignore matchMedia errors
    }
    return true;
  });

  useEffect(() => {
    if (!visible) return;
    // Start smooth fade-out at 780ms so full entrance completes in ~1.08s (< 1.2s)
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, 780);
    return () => window.clearTimeout(timer);
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="guna-brand-preloader"
          aria-hidden="true"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.3, ease: [0.16, 1, 0.3, 1] } }}
          className="fixed inset-0 z-[60] bg-[#050403] flex flex-col items-center justify-center overflow-hidden pointer-events-none select-none"
        >
          {/* Ambient burnt-orange radial aura behind the GUNA logo */}
          <motion.div
            initial={{ opacity: 0.2, scale: 0.88 }}
            animate={{ opacity: [0.25, 0.72, 0.45], scale: [0.9, 1.08, 1] }}
            transition={{ duration: 0.78, ease: [0.16, 1, 0.3, 1] }}
            className="absolute w-[420px] h-[220px] rounded-full blur-3xl"
            style={{
              background:
                'radial-gradient(ellipse at center, rgba(255,138,43,0.34) 0%, rgba(242,107,29,0.12) 48%, transparent 75%)',
            }}
          />

          {/* Official GUNA Logo + Warm Amber Diagonal Light Sweep */}
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 1.03 }}
            transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex flex-col items-center"
          >
            <div className="relative overflow-hidden rounded-xl px-4 py-2">
              <img
                src={OFFICIAL_GUNA_LOGO_SRC}
                alt=""
                width={220}
                height={96}
                decoding="sync"
                fetchPriority="high"
                className="h-16 sm:h-20 w-auto object-contain mix-blend-lighten drop-shadow-[0_0_24px_rgba(242,107,29,0.28)]"
              />
              {/* Diagonal warm amber sheen sweeping across the mark */}
              <motion.div
                initial={{ x: '-130%', opacity: 0 }}
                animate={{ x: '190%', opacity: [0, 0.95, 0] }}
                transition={{ duration: 0.68, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-y-0 left-0 w-24 -skew-x-24 bg-gradient-to-r from-transparent via-[#FFB464]/55 to-transparent mix-blend-screen"
              />
            </div>

            {/* Subtle warm ember progress hairline */}
            <div className="mt-4 w-36 h-[2px] rounded-full bg-white/[0.08] overflow-hidden">
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.72, ease: [0.22, 1, 0.36, 1] }}
                className="h-full origin-left bg-gradient-to-r from-[#C94808] via-[#FF8A2B] to-[#FFD29D]"
              />
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
