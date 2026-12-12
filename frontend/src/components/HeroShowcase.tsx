import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowDown } from 'lucide-react';
import { BUSINESS_INFO } from '../data/fleetPresets';

interface HeroShowcaseProps {
  onScrollToSearch: () => void;
}

interface RoadStreak {
  xNorm: number; // -1 to 1 around vanishing point
  z: number; // 0.05 (far) to 1.2 (near)
  speed: number;
  length: number;
  width: number;
  hue: 'gold' | 'amber' | 'white';
  alpha: number;
}

interface BokehParticle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
}

/**
 * Full-bleed luxury night-drive hero matching the cinematic reference layout:
 * - Deep midnight wet-asphalt boulevard with luxury SUV driving forward on the right
 * - Real 60fps HTML5 canvas moving road reflections, rushing speed lines, headlight bloom & night bokeh
 * - Monumental stacked champagne-gold condensed display headline on the left
 * - Live animated speedometer gauge (bottom-left) synced to the moving road speed
 * - Circular scroll cue (bottom-right)
 */
export function HeroShowcase({ onScrollToSearch }: HeroShowcaseProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const boostRef = useRef(0);

  // 60fps moving wet-asphalt reflection streaks + volumetric headlight motion + synced speedometer
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setSpeedKmh(68);
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    // Create perspective wet-road reflection streaks & lane flashes
    const streaks: RoadStreak[] = Array.from({ length: 48 }, (_, idx) => ({
      xNorm: (Math.random() - 0.35) * 1.9,
      z: Math.random(),
      speed: 0.35 + Math.random() * 0.55,
      length: 26 + Math.random() * 75,
      width: 1 + Math.random() * 2.4,
      hue: idx % 5 === 0 ? 'white' : idx % 2 === 0 ? 'gold' : 'amber',
      alpha: 0.14 + Math.random() * 0.34,
    }));

    // Subtle night mist / streetlight bokeh drifting across the headlights
    const particles: BokehParticle[] = Array.from({ length: 28 }, () => ({
      x: Math.random() * width,
      y: height * (0.25 + Math.random() * 0.65),
      r: 0.8 + Math.random() * 2.2,
      vx: -0.35 - Math.random() * 0.9,
      vy: 0.12 + Math.random() * 0.4,
      alpha: 0.12 + Math.random() * 0.32,
    }));

    let lastTs = performance.now();
    let elapsed = 0;
    let lastSpeedCommit = 0;
    let currentSpeed = 12;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      elapsed += dt;

      // Smooth dynamic highway speed curve (accelerates smoothly from launch, cruises 74–112 km/h)
      const launchProgress = Math.min(1, elapsed / 2.6);
      const easedLaunch = 1 - Math.pow(1 - launchProgress, 3);
      const cruiseWave =
        Math.sin(elapsed * 0.55) * 14 + Math.sin(elapsed * 1.15) * 6 + boostRef.current * 24;
      const targetSpeed = Math.max(17, Math.min(138, 17 + easedLaunch * 72 + cruiseWave));
      currentSpeed += (targetSpeed - currentSpeed) * Math.min(1, dt * 3.5);
      boostRef.current *= Math.pow(0.25, dt);

      if (now - lastSpeedCommit > 95) {
        lastSpeedCommit = now;
        setSpeedKmh(Math.round(currentSpeed));
      }

      const speedFactor = 0.45 + currentSpeed / 85;

      ctx.clearRect(0, 0, width, height);

      // Perspective horizon & road surface zone (lower ~42% of frame)
      const vanishX = width * 0.72;
      const vanishY = height * 0.54;

      // 1. Animated glowing volumetric headlight cones cutting left across the wet asphalt
      const pulse = 0.88 + Math.sin(elapsed * 3.2) * 0.08 + Math.sin(elapsed * 7.1) * 0.04;
      const beamOriginX = width * 0.61;
      const beamOriginY = height * 0.55;

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      const beamGrad = ctx.createRadialGradient(
        beamOriginX,
        beamOriginY,
        12,
        beamOriginX - width * 0.14,
        beamOriginY + height * 0.16,
        width * 0.42,
      );
      beamGrad.addColorStop(0, `rgba(255, 224, 155, ${0.34 * pulse})`);
      beamGrad.addColorStop(0.35, `rgba(232, 138, 36, ${0.18 * pulse})`);
      beamGrad.addColorStop(1, 'rgba(232, 118, 26, 0)');

      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(beamOriginX + 18, beamOriginY - 12);
      ctx.lineTo(beamOriginX - width * 0.44, height * 0.92);
      ctx.lineTo(beamOriginX + width * 0.08, height);
      ctx.closePath();
      ctx.fill();

      // Secondary right headlight bloom
      const flareGrad = ctx.createRadialGradient(
        width * 0.675,
        height * 0.525,
        4,
        width * 0.675,
        height * 0.525,
        width * 0.13,
      );
      flareGrad.addColorStop(0, `rgba(255, 236, 185, ${0.38 * pulse})`);
      flareGrad.addColorStop(0.45, `rgba(232, 118, 26, ${0.14 * pulse})`);
      flareGrad.addColorStop(1, 'rgba(232, 118, 26, 0)');
      ctx.fillStyle = flareGrad;
      ctx.fillRect(width * 0.48, height * 0.36, width * 0.36, height * 0.34);

      // 2. Rushing wet-road perspective light streaks
      for (const s of streaks) {
        s.z += s.speed * speedFactor * dt;
        if (s.z > 1.25) {
          s.z = 0.03 + Math.random() * 0.08;
          s.xNorm = (Math.random() - 0.38) * 1.85;
        }

        const p = s.z * s.z;
        const x1 = vanishX + s.xNorm * width * 0.68 * p;
        const y1 = vanishY + height * 0.52 * p;
        const tailP = Math.max(0.01, (s.z - 0.07 * speedFactor) ** 2);
        const x0 = vanishX + s.xNorm * width * 0.68 * tailP;
        const y0 = vanishY + height * 0.52 * tailP;

        if (y1 < vanishY + 18 || y1 > height + 40) continue;

        const fade = Math.sin(Math.min(1, s.z) * Math.PI) * s.alpha;
        const color =
          s.hue === 'white'
            ? `rgba(255, 245, 224, ${fade * 0.85})`
            : s.hue === 'gold'
              ? `rgba(245, 200, 110, ${fade})`
              : `rgba(232, 118, 26, ${fade * 1.1})`;

        ctx.strokeStyle = color;
        ctx.lineWidth = s.width * (0.5 + p * 1.4);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
      }

      // 3. Subtle drifting night air bokeh flecks in headlight glare
      for (const pt of particles) {
        pt.x += pt.vx * speedFactor * 36 * dt;
        pt.y += pt.vy * speedFactor * 20 * dt;
        if (pt.x < -10 || pt.y > height + 10) {
          pt.x = width * (0.45 + Math.random() * 0.6);
          pt.y = height * (0.28 + Math.random() * 0.45);
        }
        ctx.fillStyle = `rgba(252, 219, 152, ${pt.alpha * pulse})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  function handlePointerMove(e: React.MouseEvent<HTMLElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({ x: nx * 16, y: ny * 8 });
    boostRef.current = Math.min(1, boostRef.current + 0.14);
  }

  // Speedometer dial geometry (240° sweep from -210° to +30°)
  const clampedSpeed = Math.max(0, Math.min(160, speedKmh));
  const speedRatio = clampedSpeed / 160;
  const arcCircumference = 2 * Math.PI * 36;
  const maxArcSpan = arcCircumference * (240 / 360);
  const activeArcLength = maxArcSpan * speedRatio;
  const needleAngle = -120 + speedRatio * 240;

  return (
    <section
      data-nav-theme="dark"
      onMouseMove={handlePointerMove}
      onMouseLeave={() => setParallax({ x: 0, y: 0 })}
      className="relative w-full min-h-[86vh] lg:min-h-[94vh] bg-[#050403] overflow-hidden border-b border-[#FF8A2B]/25 flex flex-col justify-between"
    >
      {/* Full-Bleed Animated Night-Drive Luxury SUV Layer */}
      <div className="absolute inset-0 overflow-hidden bg-[#050403]">
        {!heroImgFailed ? (
          <motion.div
            animate={{
              x: -parallax.x,
              y: -parallax.y,
            }}
            transition={{ type: 'spring', stiffness: 45, damping: 18, mass: 0.8 }}
            className="w-full h-full"
          >
            <motion.img
              src={BUSINESS_INFO.heroImage}
              alt="GUNA Rent A Car Tiruchirappalli self-drive SUV cruising at night with golden headlights"
              loading="eager"
              fetchPriority="high"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              initial={{ scale: 1.12, opacity: 0.65 }}
              animate={{
                scale: [1.05, 1.095, 1.06, 1.085, 1.05],
                y: [0, -3, 1, -2, 0],
                x: [0, -5, 2, -3, 0],
                opacity: 1,
              }}
              transition={{
                opacity: { duration: 1, ease: [0.16, 1, 0.3, 1] },
                scale: { duration: 11, repeat: Infinity, ease: 'easeInOut' },
                y: { duration: 3.6, repeat: Infinity, ease: 'easeInOut' },
                x: { duration: 7.4, repeat: Infinity, ease: 'easeInOut' },
              }}
              className="w-full h-full object-cover object-[72%_center] lg:object-center select-none pointer-events-none"
            />
          </motion.div>
        ) : (
          <div className="w-full h-full bg-[radial-gradient(ellipse_at_70%_55%,#3b1806_0%,#0e0906_58%,#050403_100%)]" />
        )}

        {/* 60fps Moving Road Reflections, Volumetric Headlight Cones & Atmosphere Canvas */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none"
        />

        {/* Measured obsidian cinema scrims for left typography & top nav legibility */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#050403]/92 via-[#080503]/55 to-transparent lg:via-[#080503]/30 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-[#050403]/90 via-[#050403]/40 to-transparent pointer-events-none"
        />
        {/* Video-inspired diagonal burnt-orange light beam cutting from top-right */}
        <motion.div
          aria-hidden="true"
          initial={{ opacity: 0, x: 40, y: -30 }}
          animate={{ opacity: 0.72, x: 0, y: 0 }}
          transition={{ duration: 1.1, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="amber-diagonal-beam absolute -top-24 -right-24 w-[62vw] max-w-[780px] h-[72vh] mix-blend-screen"
        />
        {/* Signature Warm Burnt-Orange Ambient Horizon Glow at Base of Hero */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-52 bg-[radial-gradient(ellipse_85%_75%_at_50%_100%,rgba(255,124,28,0.42)_0%,rgba(204,72,10,0.18)_42%,rgba(5,4,3,0.92)_85%)] pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#FF9A3C]/70 to-transparent pointer-events-none"
        />
      </div>

      {/* Top Spacer for Fixed Transparent Navbar */}
      <div className="h-20 sm:h-24 shrink-0" aria-hidden="true" />

      {/* Center-Left Monumental Stacked Display Headline */}
      <div className="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-8 my-auto py-12 lg:py-16">
        <div className="max-w-xl">
          <motion.div
            initial={{ opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
            className="flex items-center gap-3 mb-5"
          >
            <span
              className="w-8 h-[1.5px] bg-gradient-to-r from-[#FF9A3C] to-[#F26B1D]"
              aria-hidden="true"
            />
            <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-[0.22em] text-[#FFB26B]">
              Self-Drive Car Rental · Trichy
            </p>
          </motion.div>

          <h1
            className="font-bold uppercase tracking-[0.02em] leading-[0.94] select-none"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 'clamp(3.3rem, 7.6vw, 6.75rem)',
            }}
          >
            {['DRIVE IT!', 'LIKE YOU', 'OWN IT!'].map((line, idx) => (
              <span key={line} className="block overflow-hidden pb-1">
                <motion.span
                  initial={{ opacity: 0, y: '105%', filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: '0%', filter: 'blur(0px)' }}
                  transition={{
                    duration: 0.72,
                    delay: 0.22 + idx * 0.1,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="block bg-gradient-to-b from-[#FFF5E8] via-[#FFC078] to-[#D96518] bg-clip-text text-transparent drop-shadow-[0_12px_30px_rgba(0,0,0,0.75)]"
                >
                  {line}
                </motion.span>
              </span>
            ))}
          </h1>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.42, ease: [0.16, 1, 0.3, 1] }}
            className="mt-8 flex flex-wrap items-center gap-3.5"
          >
            <button
              type="button"
              onClick={onScrollToSearch}
              className="btn-amber-pill inline-flex items-center justify-center px-7 py-3 text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              Search Available Cars
            </button>
            <a
              href="#rates"
              className="btn-obsidian-pill inline-flex items-center justify-center px-6 py-3 text-sm font-medium text-[#EFE7DE] whitespace-nowrap"
            >
              View 24-Hr Rates
            </a>
          </motion.div>
        </div>
      </div>

      {/* Bottom Corner HUD: Animated Speedometer (Left) + Circular Scroll Cue (Right) */}
      <div className="relative z-10 w-full max-w-7xl mx-auto px-6 sm:px-8 pb-7 sm:pb-9 flex items-end justify-between">
        {/* Animated Minimalist Speedometer Dial */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.7, delay: 0.35, ease: [0.16, 1, 0.3, 1] }}
          aria-label={`Live animation cruising speed ${speedKmh} kilometers per hour`}
          className="relative w-24 h-24 sm:w-28 sm:h-28 flex items-center justify-center select-none"
        >
          <svg
            viewBox="0 0 100 100"
            className="w-full h-full overflow-visible drop-shadow-[0_6px_22px_rgba(242,107,29,0.28)]"
          >
            {/* Subtle dark obsidian dial glass */}
            <circle
              cx="50"
              cy="50"
              r="42"
              fill="rgba(10, 7, 5, 0.68)"
              stroke="rgba(255,148,58,0.28)"
              strokeWidth="1"
            />
            {/* Tick marks around 240° sweep */}
            {Array.from({ length: 17 }, (_, i) => {
              const deg = -210 + i * 15;
              const rad = (deg * Math.PI) / 180;
              const isMajor = i % 4 === 0;
              const r1 = isMajor ? 33 : 35.5;
              const r2 = 39.5;
              return (
                <line
                  key={i}
                  x1={50 + Math.cos(rad) * r1}
                  y1={50 + Math.sin(rad) * r1}
                  x2={50 + Math.cos(rad) * r2}
                  y2={50 + Math.sin(rad) * r2}
                  stroke={isMajor ? 'rgba(255,168,86,0.9)' : 'rgba(255,255,255,0.24)'}
                  strokeWidth={isMajor ? '1.5' : '0.9'}
                  strokeLinecap="round"
                />
              );
            })}
            {/* Background track arc */}
            <circle
              cx="50"
              cy="50"
              r="36"
              fill="none"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="2.4"
              strokeDasharray={`${maxArcSpan} ${arcCircumference}`}
              transform="rotate(150 50 50)"
              strokeLinecap="round"
            />
            {/* Dynamic active amber-orange speed arc */}
            <circle
              cx="50"
              cy="50"
              r="36"
              fill="none"
              stroke="#FF8A2B"
              strokeWidth="2.8"
              strokeDasharray={`${activeArcLength} ${arcCircumference}`}
              transform="rotate(150 50 50)"
              strokeLinecap="round"
              style={{ transition: 'stroke-dasharray 120ms linear' }}
            />
            {/* Sweeping needle */}
            <g
              transform={`rotate(${needleAngle} 50 50)`}
              style={{ transition: 'transform 120ms linear' }}
            >
              <line
                x1="50"
                y1="50"
                x2="50"
                y2="20"
                stroke="#FFD199"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <circle cx="50" cy="50" r="2.6" fill="#F26B1D" />
            </g>
          </svg>

          {/* Digital KM/H readout centered near bottom of gauge */}
          <div className="absolute inset-0 flex flex-col items-center justify-end pb-4 sm:pb-5 pointer-events-none">
            <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-[#FFE3C2] leading-none">
              {String(speedKmh).padStart(3, '0')}
            </span>
            <span className="text-[8px] font-semibold tracking-[0.18em] text-[#A89E96] mt-0.5">
              KM/H
            </span>
          </div>
        </motion.div>

        {/* Bottom-Right Circular Scroll Button */}
        <motion.button
          type="button"
          onClick={onScrollToSearch}
          aria-label="Scroll to car availability search"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.95 }}
          className="w-11 h-11 rounded-full border border-[#FF9A3C]/55 bg-[#0D0906]/75 backdrop-blur-sm text-[#FFE3C2] hover:border-[#FF8A2B] hover:shadow-[0_0_24px_-4px_rgba(242,107,29,0.7)] hover:text-white flex items-center justify-center transition-all cursor-pointer"
        >
          <motion.span
            animate={{ y: [0, 3, 0] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            className="flex items-center justify-center"
          >
            <ArrowDown className="w-4 h-4" aria-hidden="true" />
          </motion.span>
        </motion.button>
      </div>
    </section>
  );
}
