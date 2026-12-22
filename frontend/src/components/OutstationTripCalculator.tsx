import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Calculator,
  Car,
  Fuel,
  MapPin,
  Route,
  Users,
} from 'lucide-react';
import {
  CONFIRMED_FLEET_PRESETS,
  INCLUDED_KM_PER_DAY,
} from '../data/fleetPresets';
import {
  APPROX_FUEL_PRICE_PER_LITER,
  MULTI_DAY_DISCOUNT_PERCENT,
  MULTI_DAY_DISCOUNT_THRESHOLD,
  OUTSTATION_CALCULATOR_DESTINATIONS,
} from '../data/reviewsAndTrips';
import type { VehicleRecord } from '../types/rental';
import { formatINR } from '../utils/rental';
import { CHOREO_EASE, SCROLL_VIEWPORT } from './ScrollReveal';

interface OutstationTripCalculatorProps {
  vehicles: VehicleRecord[];
  onBookVehicle: (vehicleId: string, note: string) => void;
}

const DURATION_OPTIONS = [1, 2, 3, 4, 5] as const;

function getMaxTravelersForVehicle(vehicle: VehicleRecord): number {
  return vehicle.seatingCapacity >= 7 || vehicle.category.includes('7-Seater') ? 7 : 5;
}

function getAverageMileage(vehicle: VehicleRecord): number {
  const min = Number(vehicle.mileageMinKmpl) || 18;
  const max = Number(vehicle.mileageMaxKmpl) || min;
  return (min + max) / 2;
}

export const OutstationTripCalculator: React.FC<OutstationTripCalculatorProps> = ({
  vehicles,
  onBookVehicle,
}) => {
  const fleet = vehicles.length > 0 ? vehicles : CONFIRMED_FLEET_PRESETS;

  const [destinationId, setDestinationId] = useState<string>(
    OUTSTATION_CALCULATOR_DESTINATIONS[1].id, // Kodaikanal default
  );
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(() => {
    const ertiga = fleet.find((v) => v.model.toLowerCase().includes('ertiga'));
    return ertiga?.id || fleet[0].id;
  });
  const [days, setDays] = useState<number>(2);
  const [travelers, setTravelers] = useState<number>(4);

  const selectedDestination = useMemo(
    () =>
      OUTSTATION_CALCULATOR_DESTINATIONS.find((d) => d.id === destinationId) ||
      OUTSTATION_CALCULATOR_DESTINATIONS[0],
    [destinationId],
  );

  const selectedVehicle = useMemo(
    () => fleet.find((v) => v.id === selectedVehicleId) || fleet[0],
    [fleet, selectedVehicleId],
  );

  const maxSeats = getMaxTravelersForVehicle(selectedVehicle);
  const safeTravelers = Math.min(Math.max(1, travelers), maxSeats);

  const estimate = useMemo(() => {
    const roundTripKm = selectedDestination.roundTripKm;
    const kmPerDay = selectedVehicle.includedKmPer24Hours || INCLUDED_KM_PER_DAY;
    const includedKm = days * kmPerDay;
    const excessKm = Math.max(0, roundTripKm - includedKm);
    const excessKmCharge = excessKm * selectedVehicle.excessKmRate;

    const grossBaseRent = days * selectedVehicle.ratePer24Hours;
    const hasMultiDayDiscount = days > MULTI_DAY_DISCOUNT_THRESHOLD;
    const discountAmount = hasMultiDayDiscount
      ? Math.round((grossBaseRent * MULTI_DAY_DISCOUNT_PERCENT) / 100)
      : 0;
    const netBaseRent = grossBaseRent - discountAmount;

    const avgMileage = getAverageMileage(selectedVehicle);
    const approxFuelLiters = roundTripKm / avgMileage;
    const approxFuelCost = Math.round(approxFuelLiters * APPROX_FUEL_PRICE_PER_LITER);

    const totalEstimatedCost = netBaseRent + excessKmCharge + approxFuelCost;
    const costPerPerson = Math.round(totalEstimatedCost / safeTravelers);

    return {
      roundTripKm,
      includedKm,
      excessKm,
      excessKmCharge,
      grossBaseRent,
      hasMultiDayDiscount,
      discountAmount,
      netBaseRent,
      avgMileage,
      approxFuelLiters,
      approxFuelCost,
      totalEstimatedCost,
      costPerPerson,
    };
  }, [days, safeTravelers, selectedDestination, selectedVehicle]);

  function handleSelectVehicle(newId: string) {
    setSelectedVehicleId(newId);
    const nextCar = fleet.find((v) => v.id === newId);
    if (nextCar) {
      const nextMax = getMaxTravelersForVehicle(nextCar);
      setTravelers((prev) => Math.min(prev, nextMax));
    }
  }

  function handleSelectDestination(newDestId: string) {
    setDestinationId(newDestId);
    const nextDest = OUTSTATION_CALCULATOR_DESTINATIONS.find((d) => d.id === newDestId);
    if (nextDest && nextDest.suggestedDays >= 1 && nextDest.suggestedDays <= 5) {
      setDays(nextDest.suggestedDays);
    }
  }

  function handleBookClick() {
    const carLabel = `${selectedVehicle.make} ${selectedVehicle.model}`;
    const note = `Outstation Trip Estimate: ${selectedDestination.name} (~${estimate.roundTripKm} km round trip) · ${days} day${days > 1 ? 's' : ''} · ${safeTravelers} traveler${safeTravelers > 1 ? 's' : ''} · ${carLabel} (Est. ${formatINR(estimate.costPerPerson)}/person incl. approx fuel)`;
    onBookVehicle(selectedVehicle.id, note);
  }

  const carDisplayName = `${selectedVehicle.make} ${selectedVehicle.model}`;

  return (
    <motion.div
      id="trip-calculator"
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={SCROLL_VIEWPORT}
      transition={{ duration: 0.5, ease: CHOREO_EASE }}
      className="mt-14 rounded-3xl bg-[#070707] text-[#FAF7F2] border border-[#FF8A2B]/25 shadow-[0_28px_70px_-30px_rgba(0,0,0,0.65)] overflow-hidden"
    >
      {/* Top accent bar */}
      <div className="px-6 sm:px-8 pt-6 sm:pt-8 pb-5 border-b border-white/[0.08] flex flex-col md:flex-row md:items-end justify-between gap-4 bg-[radial-gradient(ellipse_at_top_right,rgba(255,138,43,0.14)_0%,transparent_65%)]">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF8A2B] tracking-wide mb-2">
            <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Interactive Outstation Trip Cost Calculator</span>
          </p>
          <h3 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#FAF7F2]">
            Estimate your total trip cost{' '}
            <span className="text-[#8F857D]">&amp; per-person split</span>
          </h3>
        </div>
        <p className="text-xs text-[#A89E96] max-w-sm">
          Uses live fleet rates, 300 km/day allowance, multi-day 10% offer (&gt; 3 days), and
          real-world mileage ranges.
        </p>
      </div>

      {/* Main 2-column responsive layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Controls */}
        <div className="lg:col-span-7 p-6 sm:p-8 space-y-6 lg:border-r lg:border-white/[0.08]">
          {/* 1. Destination */}
          <div>
            <label
              htmlFor="calc-destination"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#FFB86C] mb-2"
            >
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              <span>1. Destination from Trichy (Round Trip)</span>
            </label>
            <select
              id="calc-destination"
              value={destinationId}
              onChange={(e) => handleSelectDestination(e.target.value)}
              className="w-full rounded-xl bg-[#120F0C] border border-white/[0.14] px-4 py-3 text-sm font-medium text-[#FAF7F2] focus:outline-none focus:border-[#FF8A2B] focus:ring-2 focus:ring-[#FF8A2B]/25 transition-colors cursor-pointer"
            >
              {OUTSTATION_CALCULATOR_DESTINATIONS.map((dest) => (
                <option key={dest.id} value={dest.id} className="bg-[#120F0C] text-[#FAF7F2]">
                  {dest.name} — ~{dest.roundTripKm} km round trip ({dest.driveTimeOneWay} one-way)
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-[#8F857D]">{selectedDestination.highlight}</p>
          </div>

          {/* 2. Select Car */}
          <div>
            <label
              htmlFor="calc-vehicle"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#FFB86C] mb-2"
            >
              <Car className="w-3.5 h-3.5" aria-hidden="true" />
              <span>2. Select Car</span>
            </label>
            <select
              id="calc-vehicle"
              value={selectedVehicle.id}
              onChange={(e) => handleSelectVehicle(e.target.value)}
              className="w-full rounded-xl bg-[#120F0C] border border-white/[0.14] px-4 py-3 text-sm font-medium text-[#FAF7F2] focus:outline-none focus:border-[#FF8A2B] focus:ring-2 focus:ring-[#FF8A2B]/25 transition-colors cursor-pointer"
            >
              {fleet.map((car) => {
                const seats = getMaxTravelersForVehicle(car);
                return (
                  <option key={car.id} value={car.id} className="bg-[#120F0C] text-[#FAF7F2]">
                    {car.make} {car.model} ({seats}-seater) · {formatINR(car.ratePer24Hours)}/24h ·
                    ₹{car.excessKmRate}/extra km · {car.mileageMinKmpl}–{car.mileageMaxKmpl} km/L
                  </option>
                );
              })}
            </select>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#A89E96] font-mono tabular-nums">
              <span>{formatINR(selectedVehicle.ratePer24Hours)} / 24h</span>
              <span>₹{selectedVehicle.excessKmRate}/km excess</span>
              <span>
                {selectedVehicle.mileageMinKmpl}–{selectedVehicle.mileageMaxKmpl} km/L mileage
              </span>
              <span>Up to {maxSeats} seats</span>
            </div>
          </div>

          {/* 3. Trip Duration (1–5 days) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[#FFB86C]">
                <Route className="w-3.5 h-3.5" aria-hidden="true" />
                <span>3. Trip Duration</span>
              </span>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#FAF7F2]">
                {days} {days === 1 ? 'Day' : 'Days'} ({days * 24} hrs)
                {days > MULTI_DAY_DISCOUNT_THRESHOLD && (
                  <span className="ml-2 text-[#FF8A2B]">10% multi-day off</span>
                )}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2" role="group" aria-label="Trip duration in days">
              {DURATION_OPTIONS.map((d) => {
                const active = days === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDays(d)}
                    aria-pressed={active}
                    className={`relative py-2.5 px-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                      active
                        ? 'bg-[#FF8A2B] text-[#070707] border-[#FF8A2B] shadow-[0_6px_18px_-6px_rgba(255,138,43,0.65)]'
                        : 'bg-[#120F0C] text-[#D6CBC0] border-white/[0.12] hover:border-[#FF8A2B]/55 hover:text-[#FAF7F2]'
                    }`}
                  >
                    {d}d
                    {d > MULTI_DAY_DISCOUNT_THRESHOLD && (
                      <span
                        className={`block text-[9px] font-bold leading-none mt-0.5 ${
                          active ? 'text-[#070707]/85' : 'text-[#FFB86C]'
                        }`}
                      >
                        -10%
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Travelers (capped by selected car seats: 5 or 7) */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <label
                htmlFor="calc-travelers"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#FFB86C]"
              >
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                <span>4. Number of Travelers</span>
              </label>
              <span className="font-mono tabular-nums text-xs font-semibold text-[#FAF7F2]">
                {safeTravelers} / {maxSeats} max
              </span>
            </div>
            <input
              id="calc-travelers"
              type="range"
              min={1}
              max={maxSeats}
              step={1}
              value={safeTravelers}
              onChange={(e) => setTravelers(Number(e.target.value))}
              className="w-full accent-[#FF8A2B] cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-[#8F857D] font-mono tabular-nums mt-1">
              {Array.from({ length: maxSeats }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setTravelers(n)}
                  className={`px-1 py-0.5 rounded transition-colors cursor-pointer ${
                    n === safeTravelers ? 'text-[#FFB86C] font-bold' : 'hover:text-[#FAF7F2]'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Live Cost Breakdown */}
        <div className="lg:col-span-5 p-6 sm:p-8 bg-[#0C0907] flex flex-col justify-between gap-6">
          <div>
            {/* Highlighted Per-Person Split */}
            <div className="rounded-2xl bg-gradient-to-br from-[#FF8A2B]/18 via-[#140F0A] to-[#0E0B08] border border-[#FF8A2B]/35 p-5 mb-6">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#FFB86C]">
                Estimated Cost Per Person ({safeTravelers}{' '}
                {safeTravelers === 1 ? 'traveler' : 'travelers'})
              </p>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="font-mono tabular-nums text-4xl font-extrabold text-[#FAF7F2]">
                  {formatINR(estimate.costPerPerson)}
                </span>
                <span className="text-sm font-medium text-[#C9BEB2]">/ person</span>
              </div>
              <p className="mt-2 text-xs text-[#C9BEB2]">
                Total est. trip cost:{' '}
                <strong className="font-mono tabular-nums text-[#FAF7F2]">
                  {formatINR(estimate.totalEstimatedCost)}
                </strong>{' '}
                for {selectedDestination.name} (~{estimate.roundTripKm} km)
              </p>
            </div>

            {/* Line Items */}
            <dl className="space-y-3 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-[#C9BEB2]">
                  Base Car Rent
                  <span className="block text-[11px] text-[#8F857D]">
                    {days} × {formatINR(selectedVehicle.ratePer24Hours)} / 24h
                  </span>
                </dt>
                <dd className="font-mono tabular-nums font-semibold text-[#FAF7F2] whitespace-nowrap">
                  {formatINR(estimate.grossBaseRent)}
                </dd>
              </div>

              {estimate.hasMultiDayDiscount && (
                <div className="flex items-start justify-between gap-3 text-[#FFB86C]">
                  <dt>
                    Multi-Day Offer ({MULTI_DAY_DISCOUNT_PERCENT}% OFF)
                    <span className="block text-[11px] text-[#FF8A2B]/80">
                      Applied automatically for &gt; 3 days
                    </span>
                  </dt>
                  <dd className="font-mono tabular-nums font-semibold whitespace-nowrap">
                    −{formatINR(estimate.discountAmount)}
                  </dd>
                </div>
              )}

              <div className="flex items-start justify-between gap-3">
                <dt className="text-[#C9BEB2]">
                  Included Free km
                  <span className="block text-[11px] text-[#8F857D]">
                    {days} day{days > 1 ? 's' : ''} ×{' '}
                    {selectedVehicle.includedKmPer24Hours || INCLUDED_KM_PER_DAY} km/day
                  </span>
                </dt>
                <dd className="font-mono tabular-nums font-semibold text-[#FAF7F2] whitespace-nowrap">
                  {estimate.includedKm} km
                </dd>
              </div>

              <div className="flex items-start justify-between gap-3">
                <dt className="text-[#C9BEB2]">
                  Excess km Charge
                  <span className="block text-[11px] text-[#8F857D]">
                    {estimate.excessKm > 0
                      ? `${estimate.excessKm} km extra × ₹${selectedVehicle.excessKmRate}/km`
                      : `Within ${estimate.includedKm} km free limit`}
                  </span>
                </dt>
                <dd className="font-mono tabular-nums font-semibold text-[#FAF7F2] whitespace-nowrap">
                  {estimate.excessKmCharge > 0 ? formatINR(estimate.excessKmCharge) : '₹0'}
                </dd>
              </div>

              <div className="flex items-start justify-between gap-3">
                <dt className="text-[#C9BEB2]">
                  <span className="inline-flex items-center gap-1">
                    <Fuel className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
                    Approx. fuel estimate
                  </span>
                  <span className="block text-[11px] text-[#8F857D]">
                    ~{estimate.approxFuelLiters.toFixed(1)} L @ ₹{APPROX_FUEL_PRICE_PER_LITER}/L
                    (avg {estimate.avgMileage.toFixed(0)} km/L)
                  </span>
                </dt>
                <dd className="font-mono tabular-nums font-semibold text-[#FAF7F2] whitespace-nowrap">
                  {formatINR(estimate.approxFuelCost)}
                </dd>
              </div>

              <div className="pt-3 border-t border-white/[0.1] flex items-baseline justify-between gap-3">
                <dt className="text-sm font-bold text-[#FAF7F2]">Total Estimated Trip Cost</dt>
                <dd className="font-mono tabular-nums text-lg font-extrabold text-[#FFB86C] whitespace-nowrap">
                  {formatINR(estimate.totalEstimatedCost)}
                </dd>
              </div>
            </dl>

            <p className="mt-3 text-[11px] text-[#8F857D] leading-relaxed">
              Approx. fuel estimate only (Full-to-Full policy). FASTag tolls and ₹10,000 refundable
              offline security deposit (or two-wheeler + original RC) are handled separately at
              pickup.
            </p>
          </div>

          <motion.button
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.985 }}
            type="button"
            onClick={handleBookClick}
            className="btn-amber-pill w-full py-3.5 px-5 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Book {carDisplayName} (Pay at Pickup)</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
};
