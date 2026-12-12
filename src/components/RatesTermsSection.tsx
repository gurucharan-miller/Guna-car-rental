import React from 'react';
import { motion } from 'motion/react';
import { RENTAL_TERMS } from '../data/fleetPresets';
import type { VehicleRecord } from '../types/rental';
import { formatINR } from '../utils/rental';

interface RatesTermsSectionProps {
  vehicles: VehicleRecord[];
  onCheckAvailability: (vehicle: VehicleRecord) => void;
}

export function RatesTermsSection({ vehicles, onCheckAvailability }: RatesTermsSectionProps) {
  return (
    <section id="rates" className="py-20 bg-[#0b0b0d] border-b border-white/10">
      <div className="max-w-7xl mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-2xl mb-12"
        >
          <p className="text-xs sm:text-sm font-semibold text-[#E8761A] tracking-wide mb-2">
            Terms & Conditions
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            24 Hours · 300 kms Included · Per-km & Mileage Sheet
          </h2>
          <p className="mt-3 text-base text-zinc-400 leading-relaxed">
            Every standard rental covers 24 hours with 300 kms included. Distance driven beyond
            300 kms is billed per km according to the exact vehicle model below.
          </p>
        </motion.div>

        {/* Official Terms & Rate Table — Exact 24 hours, 300 kms, After 300 kms/km, and Mileage */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.55, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          className="bg-[#141418] border border-white/10 rounded-2xl overflow-hidden mb-14"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-[#1a1a20] text-xs font-semibold text-zinc-400">
                  <th className="py-4 px-5">Vehicle</th>
                  <th className="py-4 px-5">24-Hour Rate</th>
                  <th className="py-4 px-5">Included Distance</th>
                  <th className="py-4 px-5">After 300 kms (Per km)</th>
                  <th className="py-4 px-5">Mileage</th>
                  <th className="py-4 px-5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] text-sm">
                {vehicles.map((vehicle) => (
                  <tr key={vehicle.id} className="hover:bg-white/[0.03] transition-colors">
                    <td className="py-4 px-5">
                      <p className="font-semibold text-white">
                        {vehicle.make} {vehicle.model}
                      </p>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        {vehicle.seatingCapacity > 0
                          ? `${vehicle.seatingCapacity} Seater · ${vehicle.category}`
                          : vehicle.category}
                      </p>
                    </td>
                    <td className="py-4 px-5 font-mono tabular-nums font-semibold text-[#FACC15]">
                      {formatINR(vehicle.ratePer24Hours)}
                    </td>
                    <td className="py-4 px-5 font-mono tabular-nums text-zinc-200">
                      {vehicle.includedKmPer24Hours} kms / 24 hrs
                    </td>
                    <td className="py-4 px-5 font-mono tabular-nums font-semibold text-white">
                      ₹{vehicle.excessKmRate}/km
                    </td>
                    <td className="py-4 px-5 font-mono tabular-nums text-zinc-200">
                      {vehicle.mileageMinKmpl} to {vehicle.mileageMaxKmpl} km/L
                    </td>
                    <td className="py-4 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => onCheckAvailability(vehicle)}
                        className="text-xs font-semibold text-[#E8761A] hover:text-[#FACC15] hover:underline whitespace-nowrap cursor-pointer transition-colors"
                      >
                        Check Availability
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </motion.div>

        {/* Structured Terms & Documents Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="bg-[#141418] border border-white/10 rounded-2xl p-7"
          >
            <h3 className="text-lg font-bold text-white mb-4">
              Required Documents & Deposit at Delivery
            </h3>
            <ul className="space-y-3 text-sm text-zinc-300 leading-relaxed">
              {RENTAL_TERMS.documentsAndDeposit.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span
                    className="mt-2 w-1.5 h-1.5 rounded-full bg-[#E8761A] shrink-0"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-7 pt-6 border-t border-white/10">
              <h4 className="text-sm font-bold text-white mb-3">
                Payment & Cancellation Policy
              </h4>
              <ul className="space-y-2.5 text-sm text-zinc-400 leading-relaxed">
                {RENTAL_TERMS.bookingAndCancellation.map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <span
                      className="mt-2 w-1.5 h-1.5 rounded-full bg-zinc-500 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.5, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="bg-[#141418] border border-white/10 rounded-2xl p-7"
          >
            <h3 className="text-lg font-bold text-white mb-4">
              24 Hours · 300 kms · After 300 kms & Mileage
            </h3>
            <ul className="space-y-3 text-sm text-zinc-300 leading-relaxed">
              {RENTAL_TERMS.pricingAndBilling.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <span
                    className="mt-2 w-1.5 h-1.5 rounded-full bg-[#E8761A] shrink-0"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-7 pt-6 border-t border-white/10">
              <h4 className="text-sm font-bold text-white mb-3">
                Safety, Damage & Usage Terms
              </h4>
              <ul className="space-y-2.5 text-sm text-zinc-400 leading-relaxed">
                {RENTAL_TERMS.responsibilityAndUsage.map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <span
                      className="mt-2 w-1.5 h-1.5 rounded-full bg-zinc-500 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
