import React, { useRef } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from 'motion/react';
import { CHOREO_EASE, SCROLL_VIEWPORT } from './ScrollReveal';

export interface ScrollProgressStepItem {
  number: string;
  title: string;
  description: string;
}

interface ScrollProgressStepsProps {
  steps: ScrollProgressStepItem[];
}

interface StepCardProps {
  step: ScrollProgressStepItem;
  index: number;
  totalSteps: number;
  progress: MotionValue<number>;
  reducedMotion: boolean;
}

const StepCard: React.FC<StepCardProps> = ({
  step,
  index,
  totalSteps,
  progress,
  reducedMotion,
}) => {
  const segment = 1 / Math.max(1, totalSteps);
  const start = Math.max(0, index * segment - 0.04);
  const peak = Math.min(1, start + 0.16);

  const glowOpacity = useTransform(progress, [start, peak], reducedMotion ? [1, 1] : [0, 1]);
  const badgeActiveOpacity = useTransform(progress, [start, peak], reducedMotion ? [1, 1] : [0, 1]);
  const badgeScale = useTransform(
    progress,
    [start, (start + peak) / 2, peak],
    reducedMotion ? [1, 1, 1] : [0.95, 1.06, 1],
  );
  const titleOpacity = useTransform(progress, [start, peak], reducedMotion ? [1, 1] : [0.72, 1]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={SCROLL_VIEWPORT}
      transition={{
        duration: 0.48,
        delay: Math.min(index * 0.07, 0.24),
        ease: CHOREO_EASE,
      }}
      className="relative obsidian-bento-glow hover-lift-desktop rounded-3xl p-6 flex flex-col overflow-hidden"
    >
      {/* GPU-composited border & ambient amber illumination overlay */}
      <motion.div
        aria-hidden="true"
        style={{ opacity: glowOpacity }}
        className="pointer-events-none absolute inset-0 rounded-3xl border border-[#FFB45A]/70 will-change-[opacity]"
      >
        <div
          className="absolute inset-0 rounded-3xl"
          style={{
            background:
              'radial-gradient(110% 80% at 14% 0%, rgba(255,180,90,0.22) 0%, rgba(240,120,24,0.08) 42%, transparent 74%)',
            boxShadow: 'inset 0 1px 0 rgba(255, 226, 184, 0.34)',
          }}
        />
      </motion.div>

      <div className="relative z-10 flex flex-col">
        {/* Illuminated Number Badge */}
        <motion.div
          style={{ scale: badgeScale }}
          className="relative w-11 h-11 rounded-full bg-gradient-to-b from-[#FF9D42]/24 to-[#C94808]/12 border border-[#FF8A2B]/40 flex items-center justify-center mb-5 will-change-transform"
        >
          <motion.span
            aria-hidden="true"
            style={{ opacity: badgeActiveOpacity }}
            className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-b from-[#FFB45A] via-[#F07818] to-[#C94808] shadow-[0_0_26px_rgba(240,120,24,0.85)] will-change-[opacity]"
          />
          <span className="relative z-10 font-mono tabular-nums text-xs font-bold text-[#FAF7F2]">
            {step.number}
          </span>
        </motion.div>

        <motion.h3
          style={{ opacity: titleOpacity }}
          className="text-base font-bold text-[#FAF7F2] mb-2 will-change-[opacity]"
        >
          {step.title}
        </motion.h3>
        <p className="text-sm text-[#A89E96] leading-relaxed">{step.description}</p>
      </div>
    </motion.div>
  );
};

export const ScrollProgressSteps: React.FC<ScrollProgressStepsProps> = ({ steps }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 82%', 'end 60%'],
  });

  const lineProgress = useSpring(scrollYProgress, {
    stiffness: 150,
    damping: 26,
    restDelta: 0.001,
  });

  const effectiveProgress = prefersReducedMotion ? scrollYProgress : lineProgress;
  const horizontalOrbX = useTransform(lineProgress, [0, 1], ['0%', '100%']);
  const verticalOrbY = useTransform(lineProgress, [0, 1], ['0%', '100%']);
  const orbOpacity = useTransform(
    lineProgress,
    [0, 0.04, 0.96, 1],
    prefersReducedMotion ? [0, 0, 0, 0] : [0, 1, 1, 0.35],
  );

  return (
    <div ref={containerRef} className="relative mb-24 overflow-x-clip">
      {/* Desktop Horizontal Scroll-Driven Glowing Beam Track (lg+) */}
      <div
        aria-hidden="true"
        className="hidden lg:block pointer-events-none absolute top-[46px] left-[8%] right-[8%] h-[2px]"
      >
        <div className="relative w-full h-full rounded-full bg-white/[0.09] overflow-hidden">
          <motion.div
            style={{ scaleX: prefersReducedMotion ? 1 : lineProgress }}
            className="h-full w-full origin-left bg-gradient-to-r from-[#C94808] via-[#F07818] to-[#FFB45A] will-change-transform"
          />
        </div>
        <motion.div
          style={{ x: horizontalOrbX, opacity: orbOpacity }}
          className="absolute inset-0 will-change-transform"
        >
          <span
            className="block w-3 h-3 rounded-full -translate-x-1/2 -translate-y-[5px] bg-[#FFE6C2]"
            style={{
              boxShadow: '0 0 18px 4px rgba(255, 180, 90, 0.85)',
            }}
          />
        </motion.div>
      </div>

      {/* Mobile / Tablet Vertical Scroll-Driven Rail (< lg) */}
      <div
        aria-hidden="true"
        className="lg:hidden pointer-events-none absolute top-6 bottom-6 left-4 w-[2px]"
      >
        <div className="relative w-full h-full rounded-full bg-white/[0.09] overflow-hidden">
          <motion.div
            style={{ scaleY: prefersReducedMotion ? 1 : lineProgress }}
            className="w-full h-full origin-top bg-gradient-to-b from-[#C94808] via-[#F07818] to-[#FFB45A] will-change-transform"
          />
        </div>
        <motion.div
          style={{ y: verticalOrbY, opacity: orbOpacity }}
          className="absolute inset-0 will-change-transform"
        >
          <span
            className="block w-2.5 h-2.5 rounded-full -translate-x-[4px] -translate-y-1/2 bg-[#FFE6C2]"
            style={{
              boxShadow: '0 0 14px 3px rgba(255, 180, 90, 0.85)',
            }}
          />
        </motion.div>
      </div>

      <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 pl-9 lg:pl-0">
        {steps.map((step, idx) => (
          <StepCard
            key={step.number}
            step={step}
            index={idx}
            totalSteps={steps.length}
            progress={effectiveProgress}
            reducedMotion={prefersReducedMotion}
          />
        ))}
      </div>
    </div>
  );
};
