import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Calculator,
  Car,
  Fuel,
  Loader2,
  MapPin,
  Navigation,
  Route,
  Users,
} from 'lucide-react';
import {
  CONFIRMED_FLEET_PRESETS,
  INCLUDED_KM_PER_DAY,
} from '../data/fleetPresets';
import {
  APPROX_FUEL_PRICE_PER_LITER,
  estimateOfflineRoundTripKm,
  MULTI_DAY_DISCOUNT_PERCENT,
  MULTI_DAY_DISCOUNT_THRESHOLD,
  OUTSTATION_CALCULATOR_DESTINATIONS,
  START_LOCATION_OPTIONS,
  type CalculatorGeoPoint,
} from '../data/reviewsAndTrips';
import type { VehicleRecord } from '../types/rental';
import { formatINR } from '../utils/rental';
import { CHOREO_EASE, SCROLL_VIEWPORT } from './ScrollReveal';

interface OutstationTripCalculatorProps {
  vehicles: VehicleRecord[];
  onBookVehicle: (vehicleId: string, note: string) => void;
}

const DURATION_OPTIONS = [1, 2, 3, 4, 5] as const;
const CUSTOM_ID = '__custom__';

const geocodeCache = new Map<string, CalculatorGeoPoint | null>();
const routeDistanceCache = new Map<string, number>();

function getMaxTravelersForVehicle(vehicle: VehicleRecord): number {
  return vehicle.seatingCapacity >= 7 || vehicle.category.includes('7-Seater') ? 7 : 5;
}

function getAverageMileage(vehicle: VehicleRecord): number {
  const min = Number(vehicle.mileageMinKmpl) || 18;
  const max = Number(vehicle.mileageMaxKmpl) || min;
  return (min + max) / 2;
}

async function geocodePlace(
  query: string,
  signal: AbortSignal,
): Promise<CalculatorGeoPoint | null> {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return null;
  if (geocodeCache.has(normalized)) return geocodeCache.get(normalized) ?? null;

  const fullQuery = /india|tamil\s*nadu|kerala|karnataka/i.test(query)
    ? query.trim()
    : `${query.trim()}, Tamil Nadu, India`;

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(fullQuery)}`,
      {
        headers: { Accept: 'application/json' },
        signal,
      },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ lat?: string; lon?: string }>;
    const first = rows?.[0];
    const lat = Number(first?.lat);
    const lng = Number(first?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      geocodeCache.set(normalized, null);
      return null;
    }
    const point = { lat, lng };
    geocodeCache.set(normalized, point);
    return point;
  } catch {
    return null;
  }
}

async function fetchOsrmRoundTripKm(
  start: CalculatorGeoPoint,
  end: CalculatorGeoPoint,
  signal: AbortSignal,
): Promise<number | null> {
  const cacheKey = `${start.lat.toFixed(3)},${start.lng.toFixed(3)}|${end.lat.toFixed(3)},${end.lng.toFixed(3)}`;
  const cached = routeDistanceCache.get(cacheKey);
  if (typeof cached === 'number') return cached;

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${start.lng},${start.lat};${end.lng},${end.lat}?overview=false`;
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      routes?: Array<{ distance?: number }>;
    };
    const oneWayMeters = Number(data.routes?.[0]?.distance);
    if (!Number.isFinite(oneWayMeters) || oneWayMeters <= 0) return null;
    const roundTripKm = Math.max(10, Math.round((oneWayMeters / 1000) * 2));
    routeDistanceCache.set(cacheKey, roundTripKm);
    return roundTripKm;
  } catch {
    return null;
  }
}

export const OutstationTripCalculator: React.FC<OutstationTripCalculatorProps> = ({
  vehicles,
  onBookVehicle,
}) => {
  const fleet = vehicles.length > 0 ? vehicles : CONFIRMED_FLEET_PRESETS;

  const [startId, setStartId] = useState<string>(START_LOCATION_OPTIONS[0].id);
  const [customStartCity, setCustomStartCity] = useState<string>('');
  const [destinationId, setDestinationId] = useState<string>(
    OUTSTATION_CALCULATOR_DESTINATIONS[1].id, // Kodaikanal default
  );
  const [customDestinationCity, setCustomDestinationCity] = useState<string>('');
  const [manualRoundTripKm, setManualRoundTripKm] = useState<string>('');

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(() => {
    const ertiga = fleet.find((v) => v.model.toLowerCase().includes('ertiga'));
    return ertiga?.id || fleet[0].id;
  });
  const [days, setDays] = useState<number>(2);
  const [travelers, setTravelers] = useState<number>(4);

  const [routeLookupState, setRouteLookupState] = useState<{
    loading: boolean;
    km: number | null;
    source: 'curated' | 'osrm' | 'offline' | 'manual';
  }>({
    loading: false,
    km: OUTSTATION_CALCULATOR_DESTINATIONS[1].roundTripKm,
    source: 'curated',
  });

  const abortRef = useRef<AbortController | null>(null);

  const selectedStartOption = useMemo(
    () => START_LOCATION_OPTIONS.find((s) => s.id === startId) || null,
    [startId],
  );
  const selectedDestOption = useMemo(
    () => OUTSTATION_CALCULATOR_DESTINATIONS.find((d) => d.id === destinationId) || null,
    [destinationId],
  );

  const startLabel =
    startId === CUSTOM_ID
      ? customStartCity.trim() || 'Custom Start City'
      : selectedStartOption?.name || 'Tiruchirappalli (Trichy)';

  const destinationLabel =
    destinationId === CUSTOM_ID
      ? customDestinationCity.trim() || 'Custom Destination'
      : selectedDestOption?.name || 'Kodaikanal';

  // Resolve round-trip km whenever Start, Destination, or Manual override changes
  useEffect(() => {
    const parsedManual = Number(manualRoundTripKm);
    if (manualRoundTripKm.trim() !== '' && Number.isFinite(parsedManual) && parsedManual > 0) {
      setRouteLookupState({
        loading: false,
        km: Math.min(10000, Math.round(parsedManual)),
        source: 'manual',
      });
      return;
    }

    // Fast path: Trichy hub -> curated destination uses verified table immediately
    if (selectedStartOption?.isTrichyHub && selectedDestOption) {
      setRouteLookupState({
        loading: false,
        km: selectedDestOption.roundTripKm,
        source: 'curated',
      });
      return;
    }

    const needCustomStart = startId === CUSTOM_ID;
    const needCustomDest = destinationId === CUSTOM_ID;
    if ((needCustomStart && customStartCity.trim().length < 3) || (needCustomDest && customDestinationCity.trim().length < 3)) {
      const fallbackKm = selectedDestOption?.roundTripKm ?? 300;
      setRouteLookupState({
        loading: false,
        km: fallbackKm,
        source: 'offline',
      });
      return;
    }

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const timer = window.setTimeout(async () => {
      setRouteLookupState((prev) => ({ ...prev, loading: true }));
      const timeoutId = window.setTimeout(() => controller.abort(), 5500);

      try {
        const startCoords = selectedStartOption
          ? selectedStartOption.coords
          : await geocodePlace(customStartCity, controller.signal);
        const destCoords = selectedDestOption
          ? selectedDestOption.coords
          : await geocodePlace(customDestinationCity, controller.signal);

        if (controller.signal.aborted) return;

        if (startCoords && destCoords) {
          const osrmKm = await fetchOsrmRoundTripKm(startCoords, destCoords, controller.signal);
          if (controller.signal.aborted) return;
          if (osrmKm !== null) {
            setRouteLookupState({ loading: false, km: osrmKm, source: 'osrm' });
            return;
          }
          const offlineKm = estimateOfflineRoundTripKm(startCoords, destCoords);
          setRouteLookupState({ loading: false, km: offlineKm, source: 'offline' });
          return;
        }

        setRouteLookupState({
          loading: false,
          km: selectedDestOption?.roundTripKm ?? 300,
          source: 'offline',
        });
      } finally {
        window.clearTimeout(timeoutId);
      }
    }, needCustomStart || needCustomDest ? 450 : 80);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    startId,
    destinationId,
    customStartCity,
    customDestinationCity,
    manualRoundTripKm,
    selectedStartOption,
    selectedDestOption,
  ]);

  const resolvedRoundTripKm = routeLookupState.km ?? selectedDestOption?.roundTripKm ?? 300;

  const selectedVehicle = useMemo(
    () => fleet.find((v) => v.id === selectedVehicleId) || fleet[0],
    [fleet, selectedVehicleId],
  );

  const maxSeats = getMaxTravelersForVehicle(selectedVehicle);
  const safeTravelers = Math.min(Math.max(1, travelers), maxSeats);

  const estimate = useMemo(() => {
    const roundTripKm = resolvedRoundTripKm;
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
  }, [days, resolvedRoundTripKm, safeTravelers, selectedVehicle]);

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
    setManualRoundTripKm('');
    const nextDest = OUTSTATION_CALCULATOR_DESTINATIONS.find((d) => d.id === newDestId);
    if (nextDest && nextDest.suggestedDays >= 1 && nextDest.suggestedDays <= 5) {
      setDays(nextDest.suggestedDays);
    }
  }

  function handleBookClick() {
    const carLabel = `${selectedVehicle.make} ${selectedVehicle.model}`;
    const note = `Route: ${startLabel} → ${destinationLabel} (~${estimate.roundTripKm} km round trip) · ${days} day${days > 1 ? 's' : ''} · ${safeTravelers} traveler${safeTravelers > 1 ? 's' : ''} · ${carLabel} (Est. ${formatINR(estimate.costPerPerson)}/person incl. approx fuel)`;
    onBookVehicle(selectedVehicle.id, note);
  }

  const carDisplayName = `${selectedVehicle.make} ${selectedVehicle.model}`;
  const distanceBadgeText = routeLookupState.loading
    ? 'Calculating road km...'
    : routeLookupState.source === 'osrm'
      ? `~${estimate.roundTripKm} km round trip · Live road route`
      : routeLookupState.source === 'manual'
        ? `${estimate.roundTripKm} km round trip · Custom`
        : routeLookupState.source === 'curated'
          ? `~${estimate.roundTripKm} km round trip`
          : `~${estimate.roundTripKm} km est. round trip`;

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
      <div className="px-4 sm:px-8 pt-5 sm:pt-8 pb-4 sm:pb-5 border-b border-white/[0.08] flex flex-col md:flex-row md:items-end justify-between gap-3.5 sm:gap-4 bg-[radial-gradient(ellipse_at_top_right,rgba(255,138,43,0.14)_0%,transparent_65%)]">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF8A2B] tracking-wide mb-2">
            <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Interactive Outstation Trip Cost Calculator</span>
          </p>
          <h3 className="text-xl sm:text-3xl font-bold tracking-tight text-[#FAF7F2]">
            Estimate your total trip cost{' '}
            <span className="text-[#8F857D]">&amp; per-person split</span>
          </h3>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FF8A2B]/12 border border-[#FF8A2B]/30 px-3.5 py-1.5 text-xs font-medium text-[#FFB86C] w-fit">
          {routeLookupState.loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <Navigation className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span className="font-mono tabular-nums">{distanceBadgeText}</span>
        </div>
      </div>

      {/* Main 2-column responsive layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Controls */}
        <div className="lg:col-span-7 p-4 sm:p-8 space-y-5 sm:space-y-6 lg:border-r lg:border-white/[0.08]">
          {/* 1. Start Location → Destination */}
          <div className="space-y-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-[#FFB86C]">
              <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
              <span>1. Route (Start Location → Destination)</span>
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Start Location */}
              <div>
                <label
                  htmlFor="calc-start"
                  className="block text-[11px] font-medium text-[#A89E96] mb-1.5"
                >
                  Start Location
                </label>
                <select
                  id="calc-start"
                  value={startId}
                  onChange={(e) => {
                    setStartId(e.target.value);
                    setManualRoundTripKm('');
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-[#120F0C] border border-white/[0.14] px-3.5 py-2.5 text-base sm:text-sm font-medium text-[#FAF7F2] focus:outline-none focus:border-[#FF8A2B] focus:ring-2 focus:ring-[#FF8A2B]/25 transition-colors cursor-pointer"
                >
                  {START_LOCATION_OPTIONS.map((hub) => (
                    <option key={hub.id} value={hub.id} className="bg-[#120F0C] text-[#FAF7F2]">
                      {hub.name}
                    </option>
                  ))}
                  <option value={CUSTOM_ID} className="bg-[#120F0C] text-[#FAF7F2]">
                    Custom Tamil Nadu City...
                  </option>
                </select>
                {startId === CUSTOM_ID && (
                  <input
                    type="text"
                    value={customStartCity}
                    onChange={(e) => setCustomStartCity(e.target.value)}
                    placeholder="e.g., Salem, Karur, Erode"
                    aria-label="Custom start city"
                    className="mt-2 w-full min-h-[44px] rounded-xl bg-[#120F0C] border border-[#FF8A2B]/40 px-3.5 py-2 text-base sm:text-xs text-[#FAF7F2] placeholder:text-[#766D66] focus:outline-none focus:border-[#FF8A2B]"
                  />
                )}
              </div>

              {/* Destination */}
              <div>
                <label
                  htmlFor="calc-destination"
                  className="block text-[11px] font-medium text-[#A89E96] mb-1.5"
                >
                  Destination
                </label>
                <select
                  id="calc-destination"
                  value={destinationId}
                  onChange={(e) => handleSelectDestination(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#120F0C] border border-white/[0.14] px-3.5 py-2.5 text-base sm:text-sm font-medium text-[#FAF7F2] focus:outline-none focus:border-[#FF8A2B] focus:ring-2 focus:ring-[#FF8A2B]/25 transition-colors cursor-pointer"
                >
                  {OUTSTATION_CALCULATOR_DESTINATIONS.map((dest) => (
                    <option key={dest.id} value={dest.id} className="bg-[#120F0C] text-[#FAF7F2]">
                      {dest.name} (~{dest.roundTripKm} km RT from Trichy)
                    </option>
                  ))}
                  <option value={CUSTOM_ID} className="bg-[#120F0C] text-[#FAF7F2]">
                    Custom City / Enter km...
                  </option>
                </select>
                {destinationId === CUSTOM_ID && (
                  <input
                    type="text"
                    value={customDestinationCity}
                    onChange={(e) => setCustomDestinationCity(e.target.value)}
                    placeholder="e.g., Yelagiri, Yercaud, Kanyakumari"
                    aria-label="Custom destination city"
                    className="mt-2 w-full min-h-[44px] rounded-xl bg-[#120F0C] border border-[#FF8A2B]/40 px-3.5 py-2 text-base sm:text-xs text-[#FAF7F2] placeholder:text-[#766D66] focus:outline-none focus:border-[#FF8A2B]"
                  />
                )}
              </div>
            </div>

            {/* Quick-pick Trichy start hubs */}
            <div className="flex flex-wrap items-center gap-1.5">
              {START_LOCATION_OPTIONS.map((hub) => {
                const isSelected = startId === hub.id;
                return (
                  <button
                    key={hub.id}
                    type="button"
                    onClick={() => {
                      setStartId(hub.id);
                      setManualRoundTripKm('');
                    }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors border cursor-pointer ${
                      isSelected
                        ? 'bg-[#FF8A2B]/20 text-[#FFB86C] border-[#FF8A2B]/50'
                        : 'bg-[#120F0C] text-[#A89E96] border-white/[0.1] hover:text-[#FAF7F2] hover:border-white/25'
                    }`}
                  >
                    {hub.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Optional manual round-trip km override (shown prominently for custom city) */}
            {(destinationId === CUSTOM_ID || startId === CUSTOM_ID || manualRoundTripKm) && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                <label
                  htmlFor="calc-manual-km"
                  className="text-[11px] text-[#A89E96] whitespace-nowrap"
                >
                  Optional manual round-trip km:
                </label>
                <input
                  id="calc-manual-km"
                  type="number"
                  min={20}
                  max={10000}
                  inputMode="numeric"
                  value={manualRoundTripKm}
                  onChange={(e) => setManualRoundTripKm(e.target.value)}
                  placeholder={`Auto (~${resolvedRoundTripKm} km)`}
                  className="w-full sm:w-44 min-h-[44px] rounded-lg bg-[#120F0C] border border-white/[0.14] px-3 py-1.5 text-base sm:text-xs font-mono tabular-nums text-[#FAF7F2] placeholder:text-[#766D66] focus:outline-none focus:border-[#FF8A2B]"
                />
              </div>
            )}

            {selectedDestOption && (
              <p className="text-[11px] text-[#8F857D]">
                {selectedDestOption.highlight}
              </p>
            )}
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
              className="w-full min-h-[44px] rounded-xl bg-[#120F0C] border border-white/[0.14] px-3.5 sm:px-4 py-3 text-base sm:text-sm font-medium text-[#FAF7F2] focus:outline-none focus:border-[#FF8A2B] focus:ring-2 focus:ring-[#FF8A2B]/25 transition-colors cursor-pointer"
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
                    className={`relative min-h-[44px] py-2.5 px-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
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
        <div className="lg:col-span-5 p-4 sm:p-8 bg-[#0C0907] flex flex-col justify-between gap-5 sm:gap-6">
          <div>
            {/* Highlighted Per-Person Split */}
            <div className="rounded-2xl bg-gradient-to-br from-[#FF8A2B]/18 via-[#140F0A] to-[#0E0B08] border border-[#FF8A2B]/35 p-4 sm:p-5 mb-5 sm:mb-6">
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
                {startLabel} → {destinationLabel} (~{estimate.roundTripKm} km RT) · Total:{' '}
                <strong className="font-mono tabular-nums text-[#FAF7F2]">
                  {formatINR(estimate.totalEstimatedCost)}
                </strong>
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
            className="btn-amber-pill w-full min-h-[46px] py-3.5 px-5 text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Book {carDisplayName} (Pay at Pickup)</span>
            <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
          </motion.button>
        </div>
      </div>
    </motion.div>
  );
};
