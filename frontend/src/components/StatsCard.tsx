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
  gradient = 'from-[#E8761A] to-amber-500',
}: StatsCardProps) {
  return (
    <motion.div
      whileHover={{ y: -5 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className="glass-card p-6 rounded-2xl transition-colors hover:border-[#E8761A]/50"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-white/60 truncate">{title}</p>
          <h2 className="mt-1 text-2xl font-bold text-white font-mono tabular-nums truncate">
            {value}
          </h2>
          <p className="mt-2 flex items-center gap-1 text-sm text-emerald-400 font-medium">
            <ArrowUpRight size={16} aria-hidden="true" className="shrink-0" />
            <span className="truncate">
              {change}
              {changeSuffix}
            </span>
          </p>
        </div>
        <div
          className={`w-12 h-12 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center text-white shrink-0 shadow-lg shadow-black/30`}
        >
          <Icon className="w-6 h-6" aria-hidden="true" />
        </div>
      </div>
    </motion.div>
  );
}
