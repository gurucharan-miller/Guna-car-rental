import React, { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowUpRight, Tag } from 'lucide-react';
import { RENTAL_OFFERS, RENTAL_OFFERS_NOTE, RENTAL_TERMS } from '../data/fleetPresets';
import type { VehicleRecord } from '../types/rental';
import { formatINR } from '../utils/rental';
import {
  CHOREO_EASE,
  MaskedReveal,
  SCROLL_VIEWPORT,
  StaggerReveal,
  useIsDesktop,
} from './ScrollReveal';

interface RatesTermsSectionProps {
  vehicles: VehicleRecord[];
  onCheckAvailability: (vehicle: VehicleRecord) => void;
  onBookNow?: () => void;
  isStandalonePage?: boolean;
}

export function RatesTermsSection({
  vehicles,
  onCheckAvailability,
  onBookNow,
  isStandalonePage = false,
}: RatesTermsSectionProps) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const isDesktop = useIsDesktop();
  const prefersReducedMotion = useReducedMotion();
  const enableDrift = isDesktop && !prefersReducedMotion;

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });
  const beamY = useTransform(scrollYProgress, [0, 1], enableDrift ? [-18, 18] : [0, 0]);

  return (
    <section
      ref={sectionRef}
      id="rates"
      data-nav-theme="dark"
      className={`relative ${
        isStandalonePage ? 'pt-28 sm:pt-32 pb-24 min-h-[75vh]' : 'py-24'
      } bg-[#050403] border-b border-[#FF8A2B]/15 overflow-x-clip`}
    >
      {/* Soft top-center ambient amber glow + desktop scroll-drifting diagonal light beam */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[740px] h-[280px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(242,107,29,0.18)_0%,transparent_70%)] blur-2xl"
      />
      <motion.div
        aria-hidden="true"
        style={{ y: beamY }}
        className="amber-diagonal-beam absolute -top-16 -right-32 w-[540px] h-[460px] opacity-45 mix-blend-screen"
      />

      <div className="relative z-10 max-w-7xl mx-auto px-6">
        <MaskedReveal className="max-w-3xl mx-auto text-center mb-14">
          <p className="text-xs sm:text-sm font-semibold text-[#FF9A3C] tracking-wide mb-2.5">
            Terms &amp; Conditions
          </p>
          <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#8F857D]">
            <span className="text-[#FAF7F2]">24 Hours · 300 kms Included</span> · Per-km &amp;
            Mileage Sheet
          </h2>
          <p className="mt-4 text-sm sm:text-base text-[#A89E96] leading-relaxed max-w-2xl mx-auto">
            Every standard rental covers 24 hours with 300 kms included. Distance driven beyond
            300 kms is billed per km according to the exact vehicle model below.
          </p>
        </MaskedReveal>

        {/* Official Terms & Rate Table — Highlighted Obsidian Bento with Hex Ambient Mesh */}
        <motion.div
          initial={{ opacity: 0, y: 22, scale: 0.985 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={SCROLL_VIEWPORT}
          transition={{ duration: 0.55, delay: 0.05, ease: CHOREO_EASE }}
          className="obsidian-bento-featured rounded-3xl overflow-hidden mb-14"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#FF8A2B]/20 bg-[#140E0A]/90 text-xs font-semibold text-[#B5A99F]">
                  <th className="py-4 px-5">Vehicle</th>
                  <th className="py-4 px-5">24-Hour Rate</th>
                  <th className="py-4 px-5">Included Distance</th>
                  <th className="py-4 px-5">After 300 kms (Per km)</th>
                  <th className="py-4 px-5">Mileage</th>
                  <th className="py-4 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FF8A2B]/10 text-sm">
                {vehicles.map((vehicle, idx) => (
                  <motion.tr
                    key={vehicle.id}
                    initial={{ opacity: 0, y: 8 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={SCROLL_VIEWPORT}
                    transition={{
                      duration: 0.36,
                      delay: Math.min(idx * 0.04, 0.28),
                      ease: CHOREO_EASE,
                    }}
                    className="hover:bg-[#FF8A2B]/[0.06] transition-colors"
                  >
                    <td className="py-4 px-5">
                      <p className="font-semibold text-[#FAF7F2]">
                        {vehicle.make} {vehicle.model}
                      </p>
                      <p className="text-xs text-[#9E938A] mt-0.5">
                        {vehicle.seatingCapacity > 0
                          ? `${vehicle.seatingCapacity} Seater · ${vehicle.category}`
                          : vehicle.category}
                      </p>
                    </td>
                    <td className="py-4 px-5 font-mono tabular-nums font-bold text-[#FFB86C]">
                      {formatINR(vehicle.ratePer24Hours)}
                    </td>
                    <td className="py-4 px-5 font-mono tabular-nums text-[#E5DDD5]">
                      {vehicle.includedKmPer24Hours} kms / 24 hrs
                    </td>
                    <td className="py-4 px-5 font-mono tabular-nums font-semibold text-[#FAF7F2]">
                      ₹{vehicle.excessKmRate}/km
                    </td>
                    <td className="py-4 px-5 font-mono tabular-nums text-[#D8CFC7]">
                      {vehicle.mileageMinKmpl} to {vehicle.mileageMaxKmpl} km/L
                    </td>
                    <td className="py-4 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onCheckAvailability(vehicle)}
                        className="btn-obsidian-pill px-4 py-1.5 text-xs font-semibold text-[#FFC890] hover:text-white whitespace-nowrap cursor-pointer"
                      >
                        Check Availability
                      </button>
                    </td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>

        {/* Structured Terms & Documents Obsidian Bento Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <StaggerReveal index={0}>
            <div className="obsidian-bento-glow rounded-3xl p-7 sm:p-8 h-full">
              <h3 className="text-lg font-bold text-[#FAF7F2] mb-4">
                Required Documents &amp; Deposit at Delivery
              </h3>
              <ul className="space-y-3 text-sm text-[#D8CFC7] leading-relaxed">
                {RENTAL_TERMS.documentsAndDeposit.map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <span
                      className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF8A2B] shadow-[0_0_8px_rgba(255,138,43,0.8)] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-7 pt-6 border-t border-[#FF8A2B]/15">
                <h4 className="text-sm font-bold text-[#FAF7F2] mb-3">
                  Payment &amp; Cancellation Policy
                </h4>
                <ul className="space-y-2.5 text-sm text-[#A89E96] leading-relaxed">
                  {RENTAL_TERMS.bookingAndCancellation.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <span
                        className="mt-2 w-1.5 h-1.5 rounded-full bg-[#9E938A] shrink-0"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </StaggerReveal>

          <StaggerReveal index={1} stepDelay={0.08}>
            <div className="obsidian-bento-glow rounded-3xl p-7 sm:p-8 h-full">
              <h3 className="text-lg font-bold text-[#FAF7F2] mb-4">
                24 Hours · 300 kms · After 300 kms &amp; Mileage
              </h3>
              <ul className="space-y-3 text-sm text-[#D8CFC7] leading-relaxed">
                {RENTAL_TERMS.pricingAndBilling.map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <span
                      className="mt-2 w-1.5 h-1.5 rounded-full bg-[#FF8A2B] shadow-[0_0_8px_rgba(255,138,43,0.8)] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-7 pt-6 border-t border-[#FF8A2B]/15">
                <h4 className="text-sm font-bold text-[#FAF7F2] mb-3">
                  Safety, Damage &amp; Usage Terms
                </h4>
                <ul className="space-y-2.5 text-sm text-[#A89E96] leading-relaxed">
                  {RENTAL_TERMS.responsibilityAndUsage.map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <span
                        className="mt-2 w-1.5 h-1.5 rounded-full bg-[#9E938A] shrink-0"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </StaggerReveal>
        </div>

        {/* Vehicle Offers & Discounts Obsidian Bento Block */}
        <StaggerReveal index={2} stepDelay={0.08} className="mt-6">
          <div className="obsidian-bento-featured rounded-3xl p-7 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[#FF8A2B] flex items-center justify-center shrink-0">
                  <Tag className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[#FF9A3C] tracking-wide">
                    Special Self-Drive Savings
                  </p>
                  <h3 className="text-lg sm:text-xl font-bold text-[#FAF7F2]">
                    Vehicle Offers &amp; Discounts
                  </h3>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {RENTAL_OFFERS.map((offer) => (
                <div
                  key={offer.title}
                  className="bg-[#0B0806]/90 border border-[#FF8A2B]/22 rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <span className="inline-block px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wide bg-[#FF8A2B]/16 text-[#FFB86C] border border-[#FF8A2B]/35 mb-3">
                      {offer.badge}
                    </span>
                    <h4 className="text-sm font-bold text-[#FAF7F2]">{offer.title}</h4>
                  </div>
                  <p className="text-xs text-[#A89E96] leading-relaxed">{offer.description}</p>
                </div>
              ))}
            </div>

            <p className="mt-5 pt-4 border-t border-[#FF8A2B]/15 text-xs text-[#9E938A]">
              Note: {RENTAL_OFFERS_NOTE}
            </p>
          </div>
        </StaggerReveal>

        {onBookNow && (
          <div className="mt-12 text-center">
            <motion.button
              whileHover={isDesktop ? { y: -1 } : undefined}
              whileTap={{ scale: 0.985 }}
              type="button"
              onClick={onBookNow}
              className="btn-amber-pill inline-flex items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              <span>Search Matching Cars &amp; Book</span>
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </motion.button>
          </div>
        )}
      </div>
    </section>
  );
}
