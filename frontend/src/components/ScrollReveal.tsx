import React from 'react';
import { motion } from 'motion/react';

export const CHOREO_EASE = [0.16, 1, 0.3, 1] as const;

export const SCROLL_VIEWPORT = {
  once: true,
  amount: 0.2,
} as const;

/**
 * Masked scroll-triggered reveal for section headlines and intros.
 * Inspired by the smooth upward blur-to-sharp text reveals in the reference choreography.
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
      initial={{ opacity: 0, y: 24, filter: 'blur(6px)' }}
      whileInView={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      viewport={SCROLL_VIEWPORT}
      transition={{ duration: 0.62, delay, ease: CHOREO_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/**
 * Staggered bento card / accordion item scroll reveal.
 */
export function StaggerReveal({
  children,
  className,
  index = 0,
  stepDelay = 0.06,
  maxDelay = 0.32,
}: {
  children: React.ReactNode;
  className?: string;
  index?: number;
  stepDelay?: number;
  maxDelay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 22, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={SCROLL_VIEWPORT}
      transition={{
        duration: 0.52,
        delay: Math.min(index * stepDelay, maxDelay),
        ease: CHOREO_EASE,
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
