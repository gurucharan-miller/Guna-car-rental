import React, { useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowDown, ArrowUpRight, Car, Gauge, IndianRupee, MapPin } from 'lucide-react';
import { FLEET_IMAGE_PRESETS } from '../data/fleetPresets';
import { AnimatedCounter, CHOREO_EASE, useIsDesktop } from './ScrollReveal';

interface HeroShowcaseProps {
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

const STUDIO_CAR_SRC = FLEET_IMAGE_PRESETS[0]?.url || '';

/**
 * Seamless matte pitch-obsidian (#050403) automotive studio Hero:
 * - Zero hard image cutoffs or blurry bottom bars
 * - Diagonal burnt-orange (#F2741F) & faint yellow-gold (#F5D01A) studio rim lighting
 *   matched directly to the official GUNA Rent A Car logo
 * - Preloader-synchronized pure GPU clip-mask intro (transform & opacity only)
 * - Desktop-gated 60fps scroll-driven parallax via motion/react useScroll + useTransform
 * - Minimal glassmorphic bottom Trust & Quick-Stats strip with tabular-nums counters
 */
export function HeroShowcase({ onScrollToSearch, onNavigateToRates }: HeroShowcaseProps) {
  const heroRef = useRef<HTMLElement | null>(null);
  const [studioImgFailed, setStudioImgFailed] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const isDesktop = useIsDesktop();
  const enableParallax = isDesktop && !prefersReducedMotion;

  // Sync entrance reveal cleanly with BrandPreloader (~780ms fade start)
  const introBaseDelay = prefersReducedMotion ? 0 : 0.55;

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });

  // Layered GPU-only scroll parallax transforms (desktop-only >= 1024px)
  const contentY = useTransform(scrollYProgress, [0, 1], [0, enableParallax ? -48 : 0]);
  const contentScale = useTransform(scrollYProgress, [0, 1], [1, enableParallax ? 0.965 : 1]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.85], [1, enableParallax ? 0.25 : 1]);

  const stageY = useTransform(scrollYProgress, [0, 1], [0, enableParallax ? -24 : 0]);
  const stageScale = useTransform(scrollYProgress, [0, 1], [1, enableParallax ? 1.05 : 1]);
  const beamY = useTransform(scrollYProgress, [0, 1], [0, enableParallax ? -36 : 0]);
  const beamOpacity = useTransform(scrollYProgress, [0, 0.9], [0.9, enableParallax ? 0.42 : 0.9]);
  const trustOpacity = useTransform(scrollYProgress, [0, 0.78], [1, enableParallax ? 0.18 : 1]);
  const trustY = useTransform(scrollYProgress, [0, 1], [0, enableParallax ? -16 : 0]);

  return (
    <section
      ref={heroRef}
      data-nav-theme="dark"
      className="relative w-full min-h-[92vh] lg:min-h-screen bg-[#050403] text-[#FFFFFF] overflow-x-clip overflow-y-hidden flex flex-col justify-between"
    >
      {/* Seamless Pitch-Obsidian Studio Lighting Layer */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
        {/* Diagonal burnt-orange (#F2741F) & yellow-gold (#F5D01A) studio rim light */}
        <motion.div
          style={{ y: beamY, opacity: beamOpacity }}
          initial={{ opacity: 0, x: 28, y: -20 }}
          animate={{ opacity: 0.9, x: 0, y: 0 }}
          transition={{ duration: 0.95, delay: introBaseDelay * 0.6, ease: CHOREO_EASE }}
          className="hero-rim-beam-primary absolute -top-32 -right-28 w-[72vw] max-w-[920px] h-[78vh] mix-blend-screen"
        />

        {/* Subtle warm-gold overhead showroom wash */}
        <motion.div
          style={{ y: beamY }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1, delay: introBaseDelay * 0.7, ease: CHOREO_EASE }}
          className="hero-rim-beam-gold absolute inset-0"
        />

        {/* Ultra-fine automotive studio horizon hairline behind the right car stage */}
        <div
          className="absolute inset-x-0 top-[56%] h-px opacity-35"
          style={{
            background:
              'linear-gradient(90deg, transparent 5%, rgba(242,116,31,0.28) 38%, rgba(245,208,26,0.45) 68%, rgba(242,116,31,0.22) 86%, transparent 100%)',
          }}
        />
      </div>

      {/* Top Spacer for Fixed Adaptive Navbar */}
      <div className="h-24 sm:h-28 shrink-0" aria-hidden="true" />

      {/* Main Split Studio Stage: Left Logo-Matched Typography + Right Feathered Dark-Studio Visual */}
      <div className="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-8 my-auto py-8 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-6 items-center">
          {/* Left Column: Crisp Logo-Matched Headline & High-Contrast Pill CTAs */}
          <motion.div
            style={{ y: contentY, scale: contentScale, opacity: contentOpacity }}
            className="lg:col-span-7 relative z-10"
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
                fontSize: 'clamp(3.35rem, 7.6vw, 6.75rem)',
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
              className="mt-8 flex flex-wrap items-center gap-3.5"
            >
              <motion.button
                whileHover={isDesktop ? { y: -1 } : undefined}
                whileTap={{ scale: 0.98 }}
                type="button"
                onClick={onScrollToSearch}
                className="btn-amber-pill inline-flex items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold whitespace-nowrap cursor-pointer"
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
                className="btn-obsidian-pill inline-flex items-center justify-center px-6 py-3.5 text-sm font-medium text-[#FAF7F2] whitespace-nowrap"
              >
                View 24-Hr Rates
              </motion.a>
            </motion.div>
          </motion.div>

          {/* Right Column: Seamless 4-Sided Feathered Dark-Studio Car Stage + Glowing Roofline Arc */}
          <motion.div
            style={{ y: stageY, scale: stageScale }}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.84, delay: introBaseDelay + 0.08, ease: CHOREO_EASE }}
            className="lg:col-span-5 relative flex items-center justify-center"
          >
            <div className="relative w-full max-w-[540px] aspect-[16/11] flex items-center justify-center">
              {/* Soft studio rim halo behind the vehicle — blends cleanly into #050403 */}
              <div
                aria-hidden="true"
                className="absolute inset-4 rounded-full blur-3xl opacity-75"
                style={{
                  background:
                    'radial-gradient(ellipse 68% 54% at 54% 48%, rgba(242,116,31,0.3) 0%, rgba(245,208,26,0.1) 36%, rgba(5,4,3,0) 76%)',
                }}
              />

              {/* Sleek Glowing Automotive Roofline Light Trail echoing the official GUNA logo */}
              <svg
                viewBox="0 0 560 220"
                fill="none"
                aria-hidden="true"
                className="pointer-events-none absolute -top-4 inset-x-0 w-full h-auto z-20 opacity-90"
              >
                <defs>
                  <linearGradient id="gunaHeroRoofGlow" x1="18" y1="120" x2="538" y2="90" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
                    <stop offset="22%" stopColor="#FFFFFF" stopOpacity="0.95" />
                    <stop offset="58%" stopColor="#F5D01A" stopOpacity="0.88" />
                    <stop offset="82%" stopColor="#F2741F" stopOpacity="0.92" />
                    <stop offset="100%" stopColor="#F2741F" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <motion.path
                  d="M28 134 C82 96, 168 48, 282 44 C354 42, 412 66, 464 88 C494 100, 520 108, 542 118"
                  stroke="url(#gunaHeroRoofGlow)"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 1.1, delay: introBaseDelay + 0.14, ease: CHOREO_EASE }}
                />
              </svg>

              {/* Feathered Dark-Studio Car Visual (4-sided radial mask — zero box borders or cutoffs) */}
              {!studioImgFailed && STUDIO_CAR_SRC ? (
                <div className="relative z-10 w-full h-full hero-studio-car-mask overflow-hidden">
                  <img
                    src={STUDIO_CAR_SRC}
                    alt="GUNA Rent A Car self-drive SUV studio showcase in Tiruchirappalli"
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                    onError={() => setStudioImgFailed(true)}
                    className="w-full h-full object-cover object-center scale-[1.04] brightness-[0.88] contrast-[1.12] saturate-[0.95] select-none pointer-events-none"
                  />
                  {/* Extra inner obsidian edge vignette guaranteeing 100% seamless blend */}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(ellipse 68% 64% at 54% 52%, transparent 38%, rgba(5,4,3,0.68) 76%, #050403 100%)',
                    }}
                  />
                </div>
              ) : (
                <div
                  aria-hidden="true"
                  className="relative z-10 w-full h-full flex items-center justify-center"
                >
                  <div className="w-4/5 h-32 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(242,116,31,0.34)_0%,transparent_72%)] blur-2xl" />
                </div>
              )}

              {/* Subtle Studio Floor Reflection Hairline */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-4 inset-x-10 h-px"
                style={{
                  background:
                    'linear-gradient(90deg, transparent 0%, rgba(242,116,31,0.65) 35%, rgba(245,208,26,0.75) 55%, rgba(242,116,31,0.45) 75%, transparent 100%)',
                }}
              />
            </div>
          </motion.div>
        </div>
      </div>

      {/* Minimal Glassmorphic Bottom Trust & Quick-Stats Strip + Subtle Animated Scroll Indicator */}
      <motion.div
        style={{ opacity: trustOpacity, y: trustY }}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.58, delay: introBaseDelay + 0.4, ease: CHOREO_EASE }}
        className="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-8 pb-7 sm:pb-9"
      >
        <div className="hero-trust-bar rounded-2xl lg:rounded-full px-5 py-4 lg:px-7 lg:py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 lg:gap-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 flex-1">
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
