import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Calculator,
  Car,
  Check,
  Fuel,
  Loader2,
  MapPin,
  Navigation,
  Route,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  CONFIRMED_FLEET_PRESETS,
  INCLUDED_KM_PER_DAY,
} from '../data/fleetPresets';
import {
  APPROX_FUEL_PRICE_PER_LITER,
  estimateOfflineOneWayKm,
  estimateOfflineRoundTripKm,
  MULTI_DAY_DISCOUNT_PERCENT,
  MULTI_DAY_DISCOUNT_THRESHOLD,
  OUTSTATION_CALCULATOR_DESTINATIONS,
  SOUTH_INDIA_PLACES,
  START_LOCATION_OPTIONS,
  type CalculatorGeoPoint,
  type CuratedPlaceOption,
} from '../data/reviewsAndTrips';
import type { VehicleRecord } from '../types/rental';
import { formatINR } from '../utils/rental';
import { CHOREO_EASE, SCROLL_VIEWPORT } from './ScrollReveal';

interface OutstationTripCalculatorProps {
  vehicles: VehicleRecord[];
  onBookVehicle: (vehicleId: string, note: string) => void;
}

interface RouteDistanceResult {
  oneWayKm: number;
  roundTripKm: number;
}

interface PhotonFeature {
  geometry?: {
    coordinates?: [number, number];
  };
  properties?: {
    name?: string;
    city?: string;
    county?: string;
    district?: string;
    state?: string;
    country?: string;
    countrycode?: string;
    osm_id?: number;
    osm_type?: string;
  };
}

const DURATION_OPTIONS = [1, 2, 3, 4, 5] as const;
const CUSTOM_ID = '__custom__';

const photonCache = new Map<string, CuratedPlaceOption[]>();
const geocodeCache = new Map<string, CuratedPlaceOption | null>();
const routeDistanceCache = new Map<string, RouteDistanceResult>();

function getMaxTravelersForVehicle(vehicle: VehicleRecord): number {
  return vehicle.seatingCapacity >= 7 || vehicle.category.includes('7-Seater') ? 7 : 5;
}

function getAverageMileage(vehicle: VehicleRecord): number {
  const min = Number(vehicle.mileageMinKmpl) || 18;
  const max = Number(vehicle.mileageMaxKmpl) || min;
  return (min + max) / 2;
}

function normalizePlaceKey(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function isValidIndianPhotonFeature(feature: PhotonFeature): boolean {
  const props = feature?.properties;
  if (!props) return false;
  const countryCode = typeof props.countrycode === 'string' ? props.countrycode.trim().toUpperCase() : '';
  const country = typeof props.country === 'string' ? props.country.trim().toLowerCase() : '';
  const isIndia = countryCode === 'IN' || country === 'india';
  if (!isIndia) return false;

  const rawName = typeof props.name === 'string' ? props.name.trim() : '';
  if (!rawName || !/[a-zA-Z0-9]/.test(rawName)) return false;

  const coords = feature.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return false;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  return Number.isFinite(lat) && Number.isFinite(lng);
}

async function geocodeNominatim(
  query: string,
  signal: AbortSignal,
): Promise<CuratedPlaceOption | null> {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return null;
  if (geocodeCache.has(normalized)) return geocodeCache.get(normalized) ?? null;

  const fullQuery = /india|tamil\s*nadu|kerala|karnataka|andhra/i.test(query)
    ? query.trim()
    : `${query.trim()}, South India`;

  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&countrycodes=in&q=${encodeURIComponent(fullQuery)}`,
      {
        headers: { Accept: 'application/json' },
        signal,
      },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{
      lat?: string;
      lon?: string;
      name?: string;
      display_name?: string;
      address?: { state?: string; county?: string; city?: string; state_district?: string };
    }>;
    const first = rows?.[0];
    const lat = Number(first?.lat);
    const lng = Number(first?.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      geocodeCache.set(normalized, null);
      return null;
    }
    const displayName =
      first?.name?.trim() ||
      first?.display_name?.split(',')[0]?.trim() ||
      query.trim();
    const regionParts = [
      first?.address?.state_district || first?.address?.county || first?.address?.city,
      first?.address?.state,
    ]
      .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
      .map((part) => part.trim());
    const uniqueRegion = Array.from(new Set(regionParts)).join(', ') || 'India';
    const place: CuratedPlaceOption = {
      id: `nom-${normalized}`,
      name: displayName,
      region: uniqueRegion,
      coords: { lat, lng },
    };
    geocodeCache.set(normalized, place);
    return place;
  } catch {
    return null;
  }
}

async function fetchPhotonSuggestions(
  query: string,
  signal: AbortSignal,
): Promise<CuratedPlaceOption[]> {
  const trimmed = query.trim();
  const normalized = trimmed.toLowerCase();
  if (trimmed.length < 3) return [];
  if (photonCache.has(normalized)) return photonCache.get(normalized) ?? [];

  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(trimmed)}&limit=5&bbox=68.1,6.5,97.4,35.7`;
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`Photon HTTP ${res.status}`);
    const data = (await res.json()) as { features?: PhotonFeature[] };
    const features = Array.isArray(data?.features) ? data.features : [];

    const seen = new Set<string>();
    const results: CuratedPlaceOption[] = [];

    for (const feature of features) {
      if (!isValidIndianPhotonFeature(feature)) continue;
      const props = feature.properties!;
      const name = props.name!.trim();
      const [lngRaw, latRaw] = feature.geometry!.coordinates!;
      const regionParts = [
        props.county || props.district || props.city,
        props.state,
      ]
        .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
        .map((part) => part.trim());
      const uniqueRegion = Array.from(new Set(regionParts)).join(', ') || 'India';
      const dedupeKey = `${normalizePlaceKey(name)}|${normalizePlaceKey(uniqueRegion)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      results.push({
        id: `photon-${props.osm_type || 'x'}-${props.osm_id || results.length}-${normalizePlaceKey(name)}`,
        name,
        region: uniqueRegion,
        coords: { lat: Number(latRaw), lng: Number(lngRaw) },
      });
    }

    if (results.length > 0) {
      photonCache.set(normalized, results);
      return results;
    }

    const fallback = await geocodeNominatim(trimmed, signal);
    const fallbackList = fallback ? [fallback] : [];
    if (!signal.aborted) {
      photonCache.set(normalized, fallbackList);
    }
    return fallbackList;
  } catch {
    if (signal.aborted) return [];
    const fallback = await geocodeNominatim(trimmed, signal);
    return fallback ? [fallback] : [];
  }
}

async function fetchOsrmRouteKm(
  start: CalculatorGeoPoint,
  end: CalculatorGeoPoint,
  signal: AbortSignal,
): Promise<RouteDistanceResult | null> {
  const cacheKey = `${start.lat.toFixed(3)},${start.lng.toFixed(3)}|${end.lat.toFixed(3)},${end.lng.toFixed(3)}`;
  const cached = routeDistanceCache.get(cacheKey);
  if (cached) return cached;

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${start.lng},${start.lat};${end.lng},${end.lat}?overview=false`;
    const res = await fetch(url, { signal });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      routes?: Array<{ distance?: number }>;
    };
    const oneWayMeters = Number(data.routes?.[0]?.distance);
    if (!Number.isFinite(oneWayMeters) || oneWayMeters <= 0) return null;
    const oneWayKm = Math.max(5, Math.round(oneWayMeters / 1000));
    const roundTripKm = Math.max(10, Math.round((oneWayMeters / 1000) * 2));
    const result = { oneWayKm, roundTripKm };
    routeDistanceCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}

async function reverseGeocodeCurrentLocation(
  lat: number,
  lng: number,
): Promise<{ name: string; region: string }> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(
      `https://photon.komoot.io/reverse?lon=${encodeURIComponent(String(lng))}&lat=${encodeURIComponent(String(lat))}`,
      { signal: controller.signal },
    );
    if (!res.ok) {
      return { name: 'Current Location', region: 'Live GPS location' };
    }
    const data = (await res.json()) as { features?: PhotonFeature[] };
    const props = data?.features?.[0]?.properties;
    if (!props) {
      return { name: 'Current Location', region: 'Live GPS location' };
    }
    const localityParts = [props.name, props.district, props.city, props.county]
      .filter((part): part is string => typeof part === 'string' && /[a-zA-Z0-9]/.test(part.trim()))
      .map((part) => part.trim());
    const shortLabel = Array.from(new Set(localityParts)).slice(0, 2).join(', ');
    const regionParts = [props.city || props.county || props.district, props.state]
      .filter((part): part is string => typeof part === 'string' && /[a-zA-Z0-9]/.test(part.trim()))
      .map((part) => part.trim());
    const region = Array.from(new Set(regionParts)).join(', ') || 'Live GPS location';

    if (shortLabel) {
      return {
        name: `Current Location (${shortLabel})`,
        region,
      };
    }
    return { name: 'Current Location', region };
  } catch {
    return { name: 'Current Location', region: 'Live GPS location' };
  } finally {
    window.clearTimeout(timeoutId);
  }
}

interface PlaceAutocompleteInputProps {
  id: string;
  placeholder: string;
  ariaLabel: string;
  query: string;
  onQueryChange: (value: string) => void;
  selectedPlace: CuratedPlaceOption | null;
  onSelectPlace: (place: CuratedPlaceOption) => void;
  onClearPlace: () => void;
}

const PlaceAutocompleteInput: React.FC<PlaceAutocompleteInputProps> = ({
  id,
  placeholder,
  ariaLabel,
  query,
  onQueryChange,
  selectedPlace,
  onSelectPlace,
  onClearPlace,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [liveResults, setLiveResults] = useState<CuratedPlaceOption[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const curatedMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SOUTH_INDIA_PLACES.slice(0, 8);
    return SOUTH_INDIA_PLACES.filter(
      (place) =>
        place.name.toLowerCase().includes(q) || place.region.toLowerCase().includes(q),
    ).slice(0, 10);
  }, [query]);

  useEffect(() => {
    if (selectedPlace || !isOpen) {
      setIsSearching(false);
      return;
    }
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setLiveResults([]);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const fetched = await fetchPhotonSuggestions(trimmed, controller.signal);
        if (!controller.signal.aborted) {
          setLiveResults(fetched);
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, isOpen, selectedPlace]);

  const combinedSuggestions = useMemo(() => {
    const seen = new Set(curatedMatches.map((p) => normalizePlaceKey(p.name)));
    const uniqueLive = liveResults.filter((place) => {
      const key = normalizePlaceKey(place.name);
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    return [
      ...curatedMatches.map((place) => ({ place, isLive: false })),
      ...uniqueLive.map((place) => ({ place, isLive: true })),
    ];
  }, [curatedMatches, liveResults]);

  if (selectedPlace) {
    return (
      <div className="mt-2 rounded-xl bg-emerald-500/12 border border-emerald-400/35 px-3 py-2 flex items-center justify-between gap-2 min-h-[44px]">
        <div className="min-w-0 flex items-start gap-2">
          <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-emerald-200 truncate">
              Selected: {selectedPlace.name}
            </p>
            <p className="text-[11px] text-emerald-300/75 truncate">{selectedPlace.region}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            onClearPlace();
            setIsOpen(true);
            window.requestAnimationFrame(() => inputRef.current?.focus());
          }}
          className="shrink-0 inline-flex items-center gap-1 rounded-lg px-2 py-1.5 min-h-[34px] text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/20 transition-colors cursor-pointer"
          aria-label={`Change ${ariaLabel}`}
        >
          <span>Change</span>
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative mt-2">
      <div className="relative">
        <Search
          className="w-3.5 h-3.5 text-[#8F857D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={`${id}-listbox`}
          aria-autocomplete="list"
          aria-label={ariaLabel}
          autoComplete="off"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsOpen(false);
            }
          }}
          placeholder={placeholder}
          className="w-full min-h-[44px] rounded-xl bg-[#120F0C] border border-[#FF8A2B]/40 pl-9 pr-9 py-2 text-base sm:text-xs text-[#FAF7F2] placeholder:text-[#766D66] focus:outline-none focus:border-[#FF8A2B] focus:ring-2 focus:ring-[#FF8A2B]/20"
        />
        {isSearching ? (
          <Loader2
            className="w-3.5 h-3.5 text-[#FF8A2B] animate-spin absolute right-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
        ) : query.trim().length > 0 ? (
          <button
            type="button"
            onClick={() => {
              onQueryChange('');
              setLiveResults([]);
              inputRef.current?.focus();
            }}
            aria-label={`Clear ${ariaLabel}`}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#8F857D] hover:text-[#FAF7F2] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {isOpen && (
        <div
          id={`${id}-listbox`}
          role="listbox"
          aria-label={`${ariaLabel} suggestions`}
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 rounded-xl bg-[#120F0C] border border-[#FF8A2B]/35 shadow-[0_20px_50px_rgba(0,0,0,0.85)] max-h-64 overflow-y-auto divide-y divide-white/[0.06]"
        >
          {combinedSuggestions.length > 0 ? (
            combinedSuggestions.map(({ place, isLive }) => (
              <button
                key={place.id}
                type="button"
                role="option"
                aria-selected={false}
                onMouseDown={(e) => {
                  // Prevent input blur before selection fires
                  e.preventDefault();
                }}
                onClick={() => {
                  onSelectPlace(place);
                  setIsOpen(false);
                }}
                className="w-full min-h-[44px] px-3.5 py-2.5 text-left flex items-center justify-between gap-2.5 hover:bg-[#FF8A2B]/14 active:bg-[#FF8A2B]/20 transition-colors cursor-pointer"
              >
                <div className="min-w-0 flex items-start gap-2">
                  <MapPin
                    className="w-3.5 h-3.5 text-[#FF8A2B] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#FAF7F2] truncate">{place.name}</p>
                    <p className="text-[11px] text-[#A89E96] truncate">{place.region}</p>
                  </div>
                </div>
                <span
                  className={`shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-full border ${
                    isLive
                      ? 'bg-sky-500/12 border-sky-400/30 text-sky-300'
                      : 'bg-[#FF8A2B]/10 border-[#FF8A2B]/25 text-[#FFB86C]'
                  }`}
                >
                  {isLive ? 'Live' : 'Popular'}
                </span>
              </button>
            ))
          ) : (
            <div className="px-3.5 py-3 text-xs text-[#A89E96] flex items-center gap-2">
              {isSearching ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 text-[#FF8A2B] animate-spin shrink-0" aria-hidden="true" />
                  <span>Searching India places…</span>
                </>
              ) : (
                <span>No matching place found. Try typing a nearby city or town.</span>
              )}
            </div>
          )}
          {isSearching && combinedSuggestions.length > 0 && (
            <div className="px-3.5 py-2 text-[11px] text-[#A89E96] flex items-center gap-2 bg-[#0C0907]">
              <Loader2 className="w-3 h-3 text-[#FF8A2B] animate-spin shrink-0" aria-hidden="true" />
              <span>Searching more places in India…</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const OutstationTripCalculator: React.FC<OutstationTripCalculatorProps> = ({
  vehicles,
  onBookVehicle,
}) => {
  const fleet = vehicles.length > 0 ? vehicles : CONFIRMED_FLEET_PRESETS;

  const [startId, setStartId] = useState<string>(START_LOCATION_OPTIONS[0].id);
  const [customStartCity, setCustomStartCity] = useState<string>('');
  const [selectedCustomStart, setSelectedCustomStart] = useState<CuratedPlaceOption | null>(null);
  const [destinationId, setDestinationId] = useState<string>(
    OUTSTATION_CALCULATOR_DESTINATIONS[1].id, // Kodaikanal default
  );
  const [customDestinationCity, setCustomDestinationCity] = useState<string>('');
  const [selectedCustomDest, setSelectedCustomDest] = useState<CuratedPlaceOption | null>(null);
  const [manualRoundTripKm, setManualRoundTripKm] = useState<string>('');

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(() => {
    const ertiga = fleet.find((v) => v.model.toLowerCase().includes('ertiga'));
    return ertiga?.id || fleet[0].id;
  });
  const [days, setDays] = useState<number>(2);
  const [travelers, setTravelers] = useState<number>(4);

  const [routeLookupState, setRouteLookupState] = useState<{
    loading: boolean;
    oneWayKm: number | null;
    roundTripKm: number | null;
    source: 'curated' | 'osrm' | 'offline' | 'manual';
  }>({
    loading: false,
    oneWayKm: Math.round(OUTSTATION_CALCULATOR_DESTINATIONS[1].roundTripKm / 2),
    roundTripKm: OUTSTATION_CALCULATOR_DESTINATIONS[1].roundTripKm,
    source: 'curated',
  });

  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const gpsRequestIdRef = useRef<number>(0);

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
      ? selectedCustomStart?.name || customStartCity.trim() || 'Custom Start City'
      : selectedStartOption?.name || 'Tiruchirappalli (Trichy)';

  const destinationLabel =
    destinationId === CUSTOM_ID
      ? selectedCustomDest?.name || customDestinationCity.trim() || 'Custom Destination'
      : selectedDestOption?.name || 'Kodaikanal';

  // Resolve one-way & round-trip road km whenever Start, Destination, or Manual override changes
  useEffect(() => {
    const parsedManual = Number(manualRoundTripKm);
    if (manualRoundTripKm.trim() !== '' && Number.isFinite(parsedManual) && parsedManual > 0) {
      const clampedRoundTrip = Math.min(10000, Math.round(parsedManual));
      setRouteLookupState({
        loading: false,
        oneWayKm: Math.max(1, Math.round(clampedRoundTrip / 2)),
        roundTripKm: clampedRoundTrip,
        source: 'manual',
      });
      return;
    }

    // Fast path: Trichy hub -> curated destination uses verified table immediately
    if (selectedStartOption?.isTrichyHub && selectedDestOption) {
      setRouteLookupState({
        loading: false,
        oneWayKm: Math.round(selectedDestOption.roundTripKm / 2),
        roundTripKm: selectedDestOption.roundTripKm,
        source: 'curated',
      });
      return;
    }

    const needCustomStart = startId === CUSTOM_ID;
    const needCustomDest = destinationId === CUSTOM_ID;
    const hasCustomStartCoords = Boolean(selectedCustomStart?.coords);
    const hasCustomDestCoords = Boolean(selectedCustomDest?.coords);

    if (
      (needCustomStart && !hasCustomStartCoords && customStartCity.trim().length < 3) ||
      (needCustomDest && !hasCustomDestCoords && customDestinationCity.trim().length < 3)
    ) {
      const fallbackRoundTrip = selectedDestOption?.roundTripKm ?? 300;
      setRouteLookupState({
        loading: false,
        oneWayKm: Math.round(fallbackRoundTrip / 2),
        roundTripKm: fallbackRoundTrip,
        source: 'offline',
      });
      return;
    }

    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const bothCoordsReady =
      (!needCustomStart || hasCustomStartCoords) && (!needCustomDest || hasCustomDestCoords);

    const timer = window.setTimeout(async () => {
      setRouteLookupState((prev) => ({ ...prev, loading: true }));
      const timeoutId = window.setTimeout(() => controller.abort(), 6000);

      try {
        const startCoords = selectedStartOption
          ? selectedStartOption.coords
          : selectedCustomStart
            ? selectedCustomStart.coords
            : (await geocodeNominatim(customStartCity, controller.signal))?.coords ?? null;
        const destCoords = selectedDestOption
          ? selectedDestOption.coords
          : selectedCustomDest
            ? selectedCustomDest.coords
            : (await geocodeNominatim(customDestinationCity, controller.signal))?.coords ?? null;

        if (controller.signal.aborted) return;

        if (startCoords && destCoords) {
          const osrmRoute = await fetchOsrmRouteKm(startCoords, destCoords, controller.signal);
          if (controller.signal.aborted) return;
          if (osrmRoute !== null) {
            setRouteLookupState({
              loading: false,
              oneWayKm: osrmRoute.oneWayKm,
              roundTripKm: osrmRoute.roundTripKm,
              source: 'osrm',
            });
            return;
          }
          const offlineOneWay = estimateOfflineOneWayKm(startCoords, destCoords);
          const offlineRoundTrip = estimateOfflineRoundTripKm(startCoords, destCoords);
          setRouteLookupState({
            loading: false,
            oneWayKm: offlineOneWay,
            roundTripKm: offlineRoundTrip,
            source: 'offline',
          });
          return;
        }

        const fallbackRoundTrip = selectedDestOption?.roundTripKm ?? 300;
        setRouteLookupState({
          loading: false,
          oneWayKm: Math.round(fallbackRoundTrip / 2),
          roundTripKm: fallbackRoundTrip,
          source: 'offline',
        });
      } finally {
        window.clearTimeout(timeoutId);
      }
    }, bothCoordsReady ? 40 : 450);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    startId,
    destinationId,
    customStartCity,
    customDestinationCity,
    selectedCustomStart,
    selectedCustomDest,
    manualRoundTripKm,
    selectedStartOption,
    selectedDestOption,
  ]);

  const resolvedRoundTripKm = routeLookupState.roundTripKm ?? selectedDestOption?.roundTripKm ?? 300;
  const resolvedOneWayKm = routeLookupState.oneWayKm ?? Math.round(resolvedRoundTripKm / 2);

  const selectedVehicle = useMemo(
    () => fleet.find((v) => v.id === selectedVehicleId) || fleet[0],
    [fleet, selectedVehicleId],
  );

  const maxSeats = getMaxTravelersForVehicle(selectedVehicle);
  const safeTravelers = Math.min(Math.max(1, travelers), maxSeats);

  const estimate = useMemo(() => {
    const oneWayKm = resolvedOneWayKm;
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
      oneWayKm,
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
  }, [days, resolvedOneWayKm, resolvedRoundTripKm, safeTravelers, selectedVehicle]);

  function handleSelectVehicle(newId: string) {
    setSelectedVehicleId(newId);
    const nextCar = fleet.find((v) => v.id === newId);
    if (nextCar) {
      const nextMax = getMaxTravelersForVehicle(nextCar);
      setTravelers((prev) => Math.min(prev, nextMax));
    }
  }

  function handleSelectStart(newStartId: string) {
    gpsRequestIdRef.current += 1;
    setIsLocating(false);
    setLocationError(null);
    setStartId(newStartId);
    setManualRoundTripKm('');
    if (newStartId !== CUSTOM_ID) {
      setSelectedCustomStart(null);
      setCustomStartCity('');
    }
  }

  function handleUseCurrentLocation() {
    setLocationError(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationError(
        'Location access denied. Please pick a start location or type your city manually.',
      );
      return;
    }

    const requestId = gpsRequestIdRef.current + 1;
    gpsRequestIdRef.current = requestId;
    setIsLocating(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (gpsRequestIdRef.current !== requestId) return;

        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          setIsLocating(false);
          setLocationError(
            'Location access denied. Please pick a start location or type your city manually.',
          );
          return;
        }

        const gpsPlaceId = `gps-${lat.toFixed(4)}-${lng.toFixed(4)}`;

        // Immediately lock in GPS coordinates so OSRM road distance calculates right away
        setStartId(CUSTOM_ID);
        setManualRoundTripKm('');
        setSelectedCustomStart({
          id: gpsPlaceId,
          name: 'Current Location',
          region: 'Fetching area name...',
          coords: { lat, lng },
        });
        setCustomStartCity('Current Location');
        setIsLocating(false);

        // In parallel, reverse-geocode via whitelisted Photon endpoint for a readable label
        void reverseGeocodeCurrentLocation(lat, lng).then(({ name, region }) => {
          if (gpsRequestIdRef.current !== requestId) return;
          setSelectedCustomStart((prev) =>
            prev && prev.id === gpsPlaceId
              ? { ...prev, name, region }
              : prev,
          );
          setCustomStartCity(name);
        });
      },
      () => {
        if (gpsRequestIdRef.current !== requestId) return;
        setIsLocating(false);
        setLocationError(
          'Location access denied. Please pick a start location or type your city manually.',
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      },
    );
  }

  function handleSelectDestination(newDestId: string) {
    setDestinationId(newDestId);
    setManualRoundTripKm('');
    if (newDestId !== CUSTOM_ID) {
      setSelectedCustomDest(null);
      setCustomDestinationCity('');
    }
    const nextDest = OUTSTATION_CALCULATOR_DESTINATIONS.find((d) => d.id === newDestId);
    if (nextDest && nextDest.suggestedDays >= 1 && nextDest.suggestedDays <= 5) {
      setDays(nextDest.suggestedDays);
    }
  }

  function handleBookClick() {
    const carLabel = `${selectedVehicle.make} ${selectedVehicle.model}`;
    const note = `Route: ${startLabel} → ${destinationLabel} (~${estimate.oneWayKm} km one-way · ~${estimate.roundTripKm} km round trip) · ${days} day${days > 1 ? 's' : ''} · ${safeTravelers} traveler${safeTravelers > 1 ? 's' : ''} · ${carLabel} (Est. ${formatINR(estimate.costPerPerson)}/person incl. approx fuel)`;
    onBookVehicle(selectedVehicle.id, note);
  }

  const carDisplayName = `${selectedVehicle.make} ${selectedVehicle.model}`;
  const distanceBadgeText = routeLookupState.loading
    ? 'Calculating road distance...'
    : routeLookupState.source === 'osrm'
      ? `~${estimate.oneWayKm} km one-way · ~${estimate.roundTripKm} km round trip`
      : routeLookupState.source === 'manual'
        ? `${estimate.oneWayKm} km one-way · ${estimate.roundTripKm} km round trip · Custom`
        : routeLookupState.source === 'curated'
          ? `~${estimate.oneWayKm} km one-way · ~${estimate.roundTripKm} km round trip`
          : `~${estimate.oneWayKm} km one-way · ~${estimate.roundTripKm} km est. round trip`;

  return (
    <motion.div
      id="trip-calculator"
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={SCROLL_VIEWPORT}
      transition={{ duration: 0.5, ease: CHOREO_EASE }}
      className="mt-14 rounded-3xl bg-[#070707] text-[#FAF7F2] border border-[#FF8A2B]/25 shadow-[0_28px_70px_-30px_rgba(0,0,0,0.65)] overflow-visible"
    >
      {/* Top accent bar */}
      <div className="rounded-t-3xl px-4 sm:px-8 pt-5 sm:pt-8 pb-4 sm:pb-5 border-b border-white/[0.08] flex flex-col md:flex-row md:items-end justify-between gap-3.5 sm:gap-4 bg-[radial-gradient(ellipse_at_top_right,rgba(255,138,43,0.14)_0%,transparent_65%)]">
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
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FF8A2B]/12 border border-[#FF8A2B]/30 px-3.5 py-1.5 text-xs font-medium text-[#FFB86C] w-fit max-w-full">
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
        <div className="lg:col-span-7 p-4 sm:p-8 space-y-5 sm:space-y-6 lg:border-r lg:border-white/[0.08] lg:rounded-bl-3xl">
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
                  onChange={(e) => handleSelectStart(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#120F0C] border border-white/[0.14] px-3.5 py-2.5 text-base sm:text-sm font-medium text-[#FAF7F2] focus:outline-none focus:border-[#FF8A2B] focus:ring-2 focus:ring-[#FF8A2B]/25 transition-colors cursor-pointer"
                >
                  {START_LOCATION_OPTIONS.map((hub) => (
                    <option key={hub.id} value={hub.id} className="bg-[#120F0C] text-[#FAF7F2]">
                      {hub.name}
                    </option>
                  ))}
                  <option value={CUSTOM_ID} className="bg-[#120F0C] text-[#FAF7F2]">
                    Custom City / Spot...
                  </option>
                </select>
                {startId === CUSTOM_ID && (
                  <PlaceAutocompleteInput
                    id="calc-custom-start"
                    placeholder="Search city or spot (e.g., Salem, Karur)"
                    ariaLabel="Custom start city"
                    query={customStartCity}
                    onQueryChange={(val) => {
                      setLocationError(null);
                      setCustomStartCity(val);
                    }}
                    selectedPlace={selectedCustomStart}
                    onSelectPlace={(place) => {
                      gpsRequestIdRef.current += 1;
                      setLocationError(null);
                      setSelectedCustomStart(place);
                      setCustomStartCity(place.name);
                      setManualRoundTripKm('');
                    }}
                    onClearPlace={() => {
                      gpsRequestIdRef.current += 1;
                      setLocationError(null);
                      setSelectedCustomStart(null);
                      setCustomStartCity('');
                    }}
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
                    Custom City / Spot...
                  </option>
                </select>
                {destinationId === CUSTOM_ID && (
                  <PlaceAutocompleteInput
                    id="calc-custom-dest"
                    placeholder="Search spot (e.g., Velankanni, Yercaud, Tirupati)"
                    ariaLabel="Custom destination city"
                    query={customDestinationCity}
                    onQueryChange={setCustomDestinationCity}
                    selectedPlace={selectedCustomDest}
                    onSelectPlace={(place) => {
                      setSelectedCustomDest(place);
                      setCustomDestinationCity(place.name);
                      setManualRoundTripKm('');
                    }}
                    onClearPlace={() => {
                      setSelectedCustomDest(null);
                      setCustomDestinationCity('');
                    }}
                  />
                )}
              </div>
            </div>

            {/* Quick-pick Trichy start hubs + Use Current Location GPS pill */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={isLocating}
                  className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer bg-[#FF8A2B]/15 text-[#FFB86C] border-[#FF8A2B]/50 hover:bg-[#FF8A2B]/25 hover:text-[#FAF7F2] disabled:opacity-70 disabled:cursor-wait"
                >
                  {isLocating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{isLocating ? 'Locating...' : 'Use Current Location'}</span>
                </button>
                {START_LOCATION_OPTIONS.map((hub) => {
                  const isSelected = startId === hub.id;
                  return (
                    <button
                      key={hub.id}
                      type="button"
                      onClick={() => handleSelectStart(hub.id)}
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

              {locationError && (
                <p
                  role="alert"
                  className="rounded-xl bg-amber-500/12 border border-amber-400/35 px-3.5 py-2.5 text-xs text-amber-200 leading-relaxed"
                >
                  {locationError}
                </p>
              )}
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
        <div className="lg:col-span-5 p-4 sm:p-8 bg-[#0C0907] flex flex-col justify-between gap-5 sm:gap-6 rounded-b-3xl lg:rounded-bl-none lg:rounded-br-3xl">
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
                {startLabel} → {destinationLabel}
                <span className="block font-mono tabular-nums text-[#FFB86C]/90 mt-0.5">
                  {routeLookupState.loading
                    ? 'Calculating road distance...'
                    : `~${estimate.oneWayKm} km one-way · ~${estimate.roundTripKm} km round trip`}
                </span>
                <span className="block mt-0.5">
                  Total:{' '}
                  <strong className="font-mono tabular-nums text-[#FAF7F2]">
                    {formatINR(estimate.totalEstimatedCost)}
                  </strong>
                </span>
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
