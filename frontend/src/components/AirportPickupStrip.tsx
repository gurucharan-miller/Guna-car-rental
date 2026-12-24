import React, { useMemo, useState } from 'react';
import { ArrowRight, CalendarClock, Car, PlaneLanding } from 'lucide-react';
import type { VehicleRecord } from '../types/rental';
import { formatINR, getDefaultDateTimeRange } from '../utils/rental';

export interface AirportPickupSubmission {
  vehicleId: string;
  pickupDateTime: string;
  flightNumber: string;
}

interface AirportPickupStripProps {
  vehicles: VehicleRecord[];
  onReserveAirportPickup: (payload: AirportPickupSubmission) => void;
}

export function AirportPickupStrip({
  vehicles,
  onReserveAirportPickup,
}: AirportPickupStripProps) {
  const defaultPickup = useMemo(() => getDefaultDateTimeRange('daily').pickup, []);
  const [flightNumber, setFlightNumber] = useState('');
  const [arrivalDateTime, setArrivalDateTime] = useState(defaultPickup);
  const [selectedCarId, setSelectedCarId] = useState<string>(() => vehicles[0]?.id ?? '');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const effectiveCarId =
    vehicles.some((v) => v.id === selectedCarId) ? selectedCarId : (vehicles[0]?.id ?? '');

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!arrivalDateTime || Number.isNaN(Date.parse(arrivalDateTime))) {
      setErrorMessage('Please select your arrival date and time.');
      return;
    }
    if (!effectiveCarId) {
      setErrorMessage('Please select a preferred car.');
      return;
    }
    setErrorMessage(null);
    onReserveAirportPickup({
      vehicleId: effectiveCarId,
      pickupDateTime: arrivalDateTime,
      flightNumber: flightNumber.trim().toUpperCase(),
    });
  };

  return (
    <section
      aria-label="Trichy Airport (TRZ) Flight Pickup Quick Booking"
      className="relative bg-[#070707] text-[#FAF7F2] py-10 sm:py-16 border-b border-white/[0.08] overflow-x-clip"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 right-1/4 w-[480px] h-[220px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,138,43,0.14)_0%,transparent_72%)] blur-2xl"
      />
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6">
        <div className="obsidian-bento-glow rounded-3xl p-4 sm:p-8 border border-[#FF8A2B]/25 bg-[#0C0907]/95">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4 mb-5 sm:mb-6">
            <div className="flex items-start gap-3 sm:gap-3.5">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[#FF8A2B] flex items-center justify-center shrink-0 shadow-[0_0_20px_-6px_rgba(242,107,29,0.55)]">
                <PlaneLanding className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-semibold text-[#FFB86C] tracking-wide">
                  Trichy International Airport (TRZ)
                </p>
                <h2 className="text-lg sm:text-2xl font-bold tracking-tight text-[#FAF7F2] mt-0.5">
                  Flying into Trichy Airport (TRZ)?
                </h2>
                <p className="text-xs sm:text-sm text-[#B8ADA2] mt-1">
                  Share your flight &amp; arrival time — we&apos;ll pre-fill your terminal pickup
                  with Pay at Pickup.
                </p>
              </div>
            </div>
            <span className="text-[11px] font-semibold text-[#FFB86C] bg-[#FF8A2B]/10 border border-[#FF8A2B]/25 rounded-full px-3 py-1 whitespace-nowrap self-start lg:self-center">
              Direct Terminal Handover
            </span>
          </div>

          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end"
          >
            {/* Flight Number */}
            <div className="lg:col-span-3">
              <label
                htmlFor="trz-flight-number"
                className="block text-[11px] font-semibold text-[#D6CBC0] mb-1.5"
              >
                Flight Number <span className="text-[#8F857D] font-normal">(optional)</span>
              </label>
              <div className="relative">
                <PlaneLanding
                  className="w-4 h-4 text-[#FF8A2B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="trz-flight-number"
                  type="text"
                  maxLength={20}
                  value={flightNumber}
                  onChange={(e) => setFlightNumber(e.target.value)}
                  placeholder="e.g., 6E 7124 or IX 612"
                  className="w-full min-h-[44px] min-w-0 max-w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#070707] border border-white/[0.14] text-base sm:text-sm text-[#FAF7F2] placeholder:text-[#6E655D] focus:outline-none focus:border-[#FF8A2B] transition-colors uppercase"
                />
              </div>
            </div>

            {/* Arrival Date & Time */}
            <div className="lg:col-span-3">
              <label
                htmlFor="trz-arrival-datetime"
                className="block text-[11px] font-semibold text-[#D6CBC0] mb-1.5"
              >
                Arrival Date &amp; Time
              </label>
              <div className="relative">
                <CalendarClock
                  className="w-4 h-4 text-[#FF8A2B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="trz-arrival-datetime"
                  type="datetime-local"
                  value={arrivalDateTime}
                  onChange={(e) => setArrivalDateTime(e.target.value)}
                  required
                  className="w-full min-h-[44px] min-w-0 max-w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#070707] border border-white/[0.14] text-base sm:text-sm text-[#FAF7F2] focus:outline-none focus:border-[#FF8A2B] transition-colors [color-scheme:dark]"
                />
              </div>
            </div>

            {/* Preferred Car */}
            <div className="lg:col-span-3">
              <label
                htmlFor="trz-preferred-car"
                className="block text-[11px] font-semibold text-[#D6CBC0] mb-1.5"
              >
                Preferred Car
              </label>
              <div className="relative">
                <Car
                  className="w-4 h-4 text-[#FF8A2B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <select
                  id="trz-preferred-car"
                  value={effectiveCarId}
                  onChange={(e) => setSelectedCarId(e.target.value)}
                  className="w-full min-h-[44px] min-w-0 max-w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#070707] border border-white/[0.14] text-base sm:text-sm text-[#FAF7F2] focus:outline-none focus:border-[#FF8A2B] transition-colors"
                >
                  {vehicles.map((vehicle) => (
                    <option key={vehicle.id} value={vehicle.id} className="bg-[#0C0907]">
                      {vehicle.make} {vehicle.model} — {formatINR(vehicle.ratePer24Hours)}/day
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* CTA */}
            <div className="lg:col-span-3">
              <button
                type="submit"
                className="btn-amber-pill w-full min-h-[46px] px-4 py-2.5 text-xs sm:text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <span>Reserve Airport Pickup</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </button>
              <p className="text-[10px] text-[#8F857D] text-center mt-1">
                Pay at Pickup · Zero advance required
              </p>
            </div>
          </form>

          {errorMessage && (
            <p role="alert" className="mt-3 text-xs text-red-300 font-medium">
              {errorMessage}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
