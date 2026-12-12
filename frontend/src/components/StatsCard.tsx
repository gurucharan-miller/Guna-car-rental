import React from 'react';
import { motion } from 'motion/react';
import { ArrowUpRight, type LucideIcon } from 'lucide-react';

export interface StatsCardProps {
  title: string;
  value: string | number;
  change: string | number;
  changeSuffix?: string;
  icon: LucideIcon;
  gradient?: string;
}

export function StatsCard({
  title,
  value,
  change,
  changeSuffix = '%',
  icon: Icon,
  gradient = 'from-[#FF9D42] via-[#F26B1D] to-[#C94808]',
}: StatsCardProps) {
  return (
    <motion.div
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className="obsidian-bento-glow p-6 rounded-3xl"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-[#A89E96] truncate">{title}</p>
          <h2 className="mt-1.5 text-2xl font-bold text-[#FAF7F2] font-mono tabular-nums truncate">
            {value}
          </h2>
          <p className="mt-2 flex items-center gap-1 text-xs text-emerald-400 font-semibold">
            <ArrowUpRight size={15} aria-hidden="true" className="shrink-0" />
            <span className="truncate">
              {change}
              {changeSuffix}
            </span>
          </p>
        </div>
        <div
          className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${gradient} flex items-center justify-center text-white shrink-0 shadow-[0_8px_22px_-6px_rgba(242,107,29,0.55)] border border-white/15`}
        >
          <Icon className="w-5 h-5" aria-hidden="true" />
        </div>
      </div>
    </motion.div>
  );
}
