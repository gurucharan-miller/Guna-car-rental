import React, { useEffect, useRef, useState } from 'react';
import {
  animate,
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useSpring,
} from 'motion/react';

export const CHOREO_EASE = [0.22, 1, 0.36, 1] as const;

export const SCROLL_VIEWPORT = {
  once: true,
  amount: 0.15,
} as const;

/**
 * Tracks whether the viewport is desktop (>= 1024px) so continuous scroll-linked
 * parallax transforms can be disabled cleanly on mobile/tablet touch viewports.
 */
export function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return true;
    return window.matchMedia('(min-width: 1024px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const onChange = (e: MediaQueryListEvent) => setIsDesktop(e.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return isDesktop;
}

/**
 * Pure compositor-only (transform + opacity) scroll reveal for section headings & intros.
 * Zero CSS filter/blur animations to preserve 60fps across desktop and mobile Safari.
 */
export function MaskedReveal({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={SCROLL_VIEWPORT}
      transition={{ duration: 0.56, delay, ease: CHOREO_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Staggered bento card / accordion item scroll reveal (transform + opacity only).
 */
export function StaggerReveal({
  children,
  className,
  index = 0,
  stepDelay = 0.055,
  maxDelay = 0.28,
}: {
  children: React.ReactNode;
  className?: string;
  index?: number;
  stepDelay?: number;
  maxDelay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={SCROLL_VIEWPORT}
      transition={{
        duration: 0.48,
        delay: Math.min(index * stepDelay, maxDelay),
        ease: CHOREO_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Lightweight tabular-nums scroll-triggered counter using motion/react `animate()`.
 * Immediately renders the final target value when `prefers-reduced-motion` is enabled.
 */
export function AnimatedCounter({
  target,
  prefix = '',
  suffix = '',
  duration = 0.85,
  delay = 0,
  formatLocale = 'en-IN',
  triggerOnMount = false,
  className,
}: {
  target: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  delay?: number;
  formatLocale?: string;
  triggerOnMount?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.2 });
  const prefersReducedMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState<number>(() =>
    prefersReducedMotion ? target : 0,
  );
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplayValue(target);
      return;
    }

    const shouldStart = triggerOnMount || inView;
    if (!shouldStart || hasAnimatedRef.current) return;
    hasAnimatedRef.current = true;

    const controls = animate(0, target, {
      duration,
      delay,
      ease: CHOREO_EASE,
      onUpdate: (latest) => {
        setDisplayValue(Math.round(latest));
      },
      onComplete: () => {
        setDisplayValue(target);
      },
    });

    return () => controls.stop();
  }, [inView, triggerOnMount, target, duration, delay, prefersReducedMotion]);

  const formatted = formatLocale
    ? displayValue.toLocaleString(formatLocale)
    : String(displayValue);

  return (
    <span ref={ref} className={`tabular-nums ${className ?? ''}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * Top 2px GPU-composited scroll progress indicator (`scaleX` only).
 * Automatically hidden when `prefers-reduced-motion` is enabled.
 */
export function ScrollProgressBar() {
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 32,
    restDelta: 0.001,
  });

  if (prefersReducedMotion) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed top-0 inset-x-0 z-50 h-[2.5px] pointer-events-none bg-transparent"
    >
      <motion.div
        style={{ scaleX }}
        className="h-full w-full origin-left bg-gradient-to-r from-[#C94808] via-[#F2741F] to-[#F5D01A] shadow-[0_0_12px_rgba(242,116,31,0.75)]"
      />
    </div>
  );
}
