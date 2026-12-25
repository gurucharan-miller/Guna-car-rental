import React, { useEffect, useRef, useState } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import { ArrowDown, ArrowUpRight, Car, Gauge, IndianRupee, MapPin } from 'lucide-react';
import type { VehicleRecord } from '../types/rental';
import { AnimatedCounter, CHOREO_EASE, useIsDesktop } from './ScrollReveal';

interface HeroShowcaseProps {
  vehicles?: VehicleRecord[];
  onScrollToSearch: () => void;
  onNavigateToRates?: () => void;
}

const HERO_HIGHLIGHTS = [
  {
    icon: IndianRupee,
    value: 'From ₹2,000 / 24 Hrs',
    counter: { target: 2000, prefix: 'From ₹', suffix: ' / 24 Hrs' },
    label: 'Transparent self-drive tariff',
  },
  {
    icon: Gauge,
    value: '300 kms Included',
    counter: { target: 300, prefix: '', suffix: ' kms Included' },
    label: 'Every 24-hour booking',
  },
  {
    icon: Car,
    value: '5 & 7 Seater Fleet',
    counter: null,
    label: 'Hatchbacks, Sedans, SUVs & MPVs',
  },
  {
    icon: MapPin,
    value: 'Trichy & TRZ Airport',
    counter: null,
    label: 'City & airport pickup delivery',
  },
] as const;

const HERO_SHOWCASE_VIDEO_URL =
  'https://res.cloudinary.com/xcv3pomp/video/upload/q_auto:best,f_auto/v1797777577/Untitled_Scene_12-20_14_32_16_20261220200809.mp4';

/**
 * Full-bleed matte pitch-obsidian (#070707) automotive studio Hero:
 * - Full-bleed auto-playing Cloudinary fleet showcase video behind text & CTAs
 * - Smooth borderless dark gradient overlays keeping left typography crisp
 * - Preloader-synchronized pure GPU clip-mask intro (transform & opacity only)
 * - Desktop-gated 60fps scroll-driven parallax via motion/react useScroll + useTransform
 * - Minimal glassmorphic bottom Trust & Quick-Stats strip with tabular-nums counters
 */
export function HeroShowcase({
  onScrollToSearch,
  onNavigateToRates,
}: HeroShowcaseProps) {
  const heroRef = useRef<HTMLElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoReady, setVideoReady] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const isDesktop = useIsDesktop();
  const enableScrollFx = !prefersReducedMotion;

  useEffect(() => {
    if (videoRef.current && videoRef.current.readyState >= 2) {
      setVideoReady(true);
    }
  }, []);

  // Sync entrance reveal cleanly with BrandPreloader (~780ms fade start)
  const introBaseDelay = prefersReducedMotion ? 0 : 0.55;

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  // GPU-only scroll transforms (transform + opacity only; respects prefers-reduced-motion)
  const contentY = useTransform(scrollYProgress, [0, 0.25], [0, enableScrollFx ? -36 : 0]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.25], [1, enableScrollFx ? 0 : 1]);

  const trustOpacity = useTransform(scrollYProgress, [0, 0.45], [1, enableScrollFx ? 0 : 1]);
  const trustY = useTransform(scrollYProgress, [0, 0.45], [0, enableScrollFx ? -18 : 0]);

  const horizonOpacity = useTransform(
    scrollYProgress,
    [0, 0.45, 1],
    enableScrollFx ? [0.14, 0.72, 0.9] : [0.22, 0.22, 0.22],
  );
  const horizonY = useTransform(
    scrollYProgress,
    [0, 1],
    enableScrollFx ? ['44%', '0%'] : ['24%', '24%'],
  );
  const horizonScaleY = useTransform(
    scrollYProgress,
    [0, 1],
    enableScrollFx ? [0.7, 1.08] : [0.85, 0.85],
  );

  return (
    <section
      ref={heroRef}
      data-nav-theme="dark"
      className="relative w-full min-h-[max(560px,82svh)] lg:min-h-screen bg-[#070707] text-[#FFFFFF] overflow-hidden flex flex-col justify-between"
    >
      {/* Full-Bleed Background Cloudinary Fleet Showcase Video */}
      <video
        ref={videoRef}
        src={HERO_SHOWCASE_VIDEO_URL}
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        onCanPlay={() => setVideoReady(true)}
        onPlaying={() => setVideoReady(true)}
        aria-hidden="true"
        className={`absolute inset-0 w-full h-full min-w-full min-h-full object-cover object-center scale-100 md:scale-[1.03] pointer-events-none z-0 transition-opacity duration-500 ${
          videoReady ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Smooth Borderless Dark Gradient Overlays for Crisp Text Readability */}
      <div aria-hidden="true" className="absolute inset-0 z-[1] pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-b from-[#070707]/60 via-[#070707]/35 to-[#070707]/75 sm:bg-gradient-to-r sm:from-[#070707]/90 sm:via-[#070707]/45 sm:to-transparent" />
        <div
          className="absolute inset-x-0 top-0 h-32"
          style={{
            background: 'linear-gradient(to bottom, rgba(7,7,7,0.82) 0%, rgba(7,7,7,0) 100%)',
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-44"
          style={{
            background:
              'linear-gradient(to top, #070707 0%, rgba(7,7,7,0.68) 46%, rgba(7,7,7,0) 100%)',
          }}
        />
      </div>

      {/* Rising Scroll-Linked Golden-Orange Horizon Glow (GPU transform + opacity only) */}
      <motion.div
        aria-hidden="true"
        style={{
          opacity: horizonOpacity,
          y: horizonY,
          scaleY: horizonScaleY,
          background:
            'radial-gradient(80% 75% at 50% 100%, rgba(255,180,90,0.62) 0%, rgba(240,120,24,0.42) 32%, rgba(201,72,8,0.12) 60%, rgba(7,7,7,0) 84%)',
        }}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-56 sm:h-72 z-[2] origin-bottom will-change-transform"
      />

      {/* Top Spacer for Fixed Adaptive Navbar */}
      <div className="h-20 sm:h-28 shrink-0" aria-hidden="true" />

      {/* Main Content Layer: Crisp Left-Aligned Typography & Pill CTAs Over Full-Bleed Video */}
      <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-8 my-auto py-6 sm:py-8 lg:py-12">
        <motion.div
          style={{ y: contentY, opacity: contentOpacity }}
          className="max-w-2xl relative z-10 will-change-transform"
        >
            {/* Burnt-Orange (#F2741F) & Yellow-Gold (#F5D01A) Micro-Badge Accent */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.52, delay: introBaseDelay, ease: CHOREO_EASE }}
              className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/[0.04] border border-white/[0.1] backdrop-blur-md mb-7"
            >
              <span
                className="w-2 h-2 rounded-full bg-[#F5D01A] shadow-[0_0_12px_rgba(245,208,26,0.95)]"
                aria-hidden="true"
              />
              <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.2em] text-[#F5D01A]">
                GUNA Rent A Car
              </span>
              <span className="w-1 h-1 rounded-full bg-[#F2741F]" aria-hidden="true" />
              <span className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.16em] text-[#D8CFC7]">
                Self-Drive · Trichy
              </span>
            </motion.div>

            {/* Monumental Crisp White Display Headline (Pure Clip-Mask Transform + Opacity) */}
            <h1
              className="font-bold uppercase tracking-[0.02em] leading-[0.94] select-none"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 'clamp(2.55rem, 11vw, 6.75rem)',
              }}
            >
              {[
                { text: 'DRIVE IT!', accent: false },
                { text: 'LIKE YOU', accent: false },
                { text: 'OWN IT!', accent: true },
              ].map((line, idx) => (
                <span key={line.text} className="block overflow-hidden pb-1">
                  <motion.span
                    initial={{ opacity: 0, y: '102%' }}
                    animate={{ opacity: 1, y: '0%' }}
                    transition={{
                      duration: 0.68,
                      delay: introBaseDelay + 0.05 + idx * 0.09,
                      ease: CHOREO_EASE,
                    }}
                    className={
                      line.accent
                        ? 'block bg-gradient-to-r from-[#FFFFFF] via-[#FFD29D] to-[#F2741F] bg-clip-text text-transparent'
                        : 'block text-[#FFFFFF]'
                    }
                  >
                    {line.text}
                  </motion.span>
                </span>
              ))}
            </h1>

            <motion.p
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.56, delay: introBaseDelay + 0.28, ease: CHOREO_EASE }}
              className="mt-6 max-w-lg text-sm sm:text-base text-[#A89E96] leading-relaxed"
            >
              Well-maintained 5 &amp; 7 seater self-drive cars with transparent 24-hour tariffs,
              300 kms included, and doorstep or Trichy Airport delivery.
            </motion.p>

            {/* High-Contrast Pill CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.56, delay: introBaseDelay + 0.36, ease: CHOREO_EASE }}
              className="mt-6 sm:mt-8 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 sm:gap-3.5"
            >
              <motion.button
                whileHover={isDesktop ? { y: -1 } : undefined}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={onScrollToSearch}
                className="btn-amber-pill w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                <span>Book a Car</span>
                <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
              </motion.button>
              <motion.a
                whileHover={isDesktop ? { y: -1 } : undefined}
                whileTap={{ scale: 0.98 }}
                href="/rates"
                onClick={(e) => {
                  if (
                    !onNavigateToRates ||
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey ||
                    e.button !== 0
                  ) {
                    return;
                  }
                  e.preventDefault();
                  onNavigateToRates();
                }}
                className="btn-obsidian-pill w-full sm:w-auto min-h-[46px] inline-flex items-center justify-center px-6 py-3.5 text-sm font-medium text-[#FAF7F2] whitespace-nowrap"
              >
                View 24-Hr Rates
              </motion.a>
            </motion.div>
        </motion.div>
      </div>

      {/* Minimal Glassmorphic Bottom Trust & Quick-Stats Strip + Subtle Animated Scroll Indicator */}
      <motion.div
        style={{ opacity: trustOpacity, y: trustY }}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.58, delay: introBaseDelay + 0.4, ease: CHOREO_EASE }}
        className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-8 pb-5 sm:pb-9"
      >
        <div className="hero-trust-bar rounded-2xl lg:rounded-full px-4 py-3.5 sm:px-5 sm:py-4 lg:px-7 lg:py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 lg:gap-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6 flex-1">
            {HERO_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.value} className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[#F2741F]/14 border border-[#F2741F]/30 text-[#F2741F] flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-semibold text-[#FAF7F2] tabular-nums truncate">
                      {item.counter ? (
                        <AnimatedCounter
                          target={item.counter.target}
                          prefix={item.counter.prefix}
                          suffix={item.counter.suffix}
                          duration={0.9}
                          delay={introBaseDelay + 0.25}
                          triggerOnMount
                        />
                      ) : (
                        item.value
                      )}
                    </p>
                    <p className="text-[11px] text-[#8F857D] truncate">{item.label}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onScrollToSearch}
            aria-label="Scroll down to search available cars"
            className="inline-flex items-center justify-center gap-2 self-start lg:self-auto px-4 py-2 rounded-full bg-white/[0.04] border border-white/[0.1] hover:border-[#F2741F]/55 text-xs font-medium text-[#E7DED4] hover:text-[#FFFFFF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Explore Fleet</span>
            <motion.span
              animate={prefersReducedMotion ? undefined : { y: [0, 3, 0] }}
              transition={{ duration: 1.7, repeat: Infinity, ease: 'easeInOut' }}
              className="flex items-center text-[#F2741F]"
            >
              <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
            </motion.span>
          </button>
        </div>
      </motion.div>
    </section>
  );
}
