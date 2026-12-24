import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  Images,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  PhoneCall,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Tag,
  User,
  Users,
} from 'lucide-react';
import {
  BUSINESS_INFO,
  PICKUP_LOCATIONS,
  RENTAL_OFFERS,
  RENTAL_OFFERS_NOTE,
} from '../data/fleetPresets';
import { apiUrl } from '../lib/api';
import type {
  CarSearchCriteria,
  RentPackage,
  SeaterFilter,
  VehicleDateAvailability,
  VehicleRecord,
} from '../types/rental';
import {
  calculateRentalEstimate,
  ENQUIRY_PHONE_REGEX,
  evaluateVehicleAvailability,
  formatFriendlyDateTime,
  formatINR,
  getDefaultDateTimeRange,
  getFallbackStudioPhotoForVehicle,
  getGalleryPhotosForVehicle,
  matchesSeaterFilter,
  RENT_PACKAGE_META,
  sanitizeText,
} from '../utils/rental';
import { saveCachedCustomerBooking } from '../utils/myBookingsCache';
import { VehicleEditorialVisual } from './GunaBrandMark';
import { CHOREO_EASE, MaskedReveal, SCROLL_VIEWPORT } from './ScrollReveal';

function buildCustomerWhatsAppReceiptUrl(receipt: {
  referenceCode: string;
  customerName: string;
  customerPhone: string;
  vehicleLabel: string;
  packageSummary: string;
  rentAmount: number;
  pickupLocation: string;
  pickupDateTime: string;
  dropoffDateTime: string;
}): string {
  const formattedRent = Math.max(0, Math.round(receipt.rentAmount || 0)).toLocaleString('en-IN');
  const lines = [
    'Hi GUNA Rent A Car, I just booked a car on gunacars.com!',
    '────────────────────',
    'BOOKING DETAILS',
    `• Booking Ref: ${receipt.referenceCode}`,
    `• Name: ${receipt.customerName}`,
    `• Phone: ${receipt.customerPhone}`,
    '',
    'TRIP & VEHICLE',
    `• Car: ${receipt.vehicleLabel}`,
    `• Package: ${receipt.packageSummary}`,
    `• Pickup: ${formatFriendlyDateTime(receipt.pickupDateTime)}`,
    `• Return: ${formatFriendlyDateTime(receipt.dropoffDateTime)}`,
    `• Hub: ${receipt.pickupLocation}`,
    '',
    'PAYMENT',
    `• Estimated Rent: Rs. ${formattedRent} (Pay at Pickup)`,
    '────────────────────',
    'Please confirm my booking. Thank you!',
  ];
  return `https://api.whatsapp.com/send?phone=919597683160&text=${encodeURIComponent(lines.join('\n'))}`;
}

interface FleetSectionProps {
  vehicles: VehicleRecord[];
  selectedVehicleId: string;
  onVehicleChange: (vehicleId: string) => void;
  searchCriteria: CarSearchCriteria;
  onCriteriaChange: (next: CarSearchCriteria) => void;
  prefilledNote: string;
  currentUser: FirebaseUser | null;
  onOpenAuthModal: (reason?: string) => void;
  onRequestAuthForBooking?: (vehicleId: string, reason?: string) => void;
  onSignOut: () => Promise<void>;
  autoSearchSignal?: number;
  postAuthBookingSignal?: number;
  isStandalonePage?: boolean;
}

const PACKAGE_OPTIONS: RentPackage[] = ['half_day', 'daily', 'weekly', 'monthly'];

const SEATER_OPTIONS: { id: SeaterFilter; label: string }[] = [
  { id: 'all', label: 'All Seaters' },
  { id: '5', label: '5 Seater' },
  { id: '7', label: '7 Seater' },
];

function FleetCardImage({ vehicle }: { vehicle: VehicleRecord }) {
  const galleryPhotos = useMemo(() => getGalleryPhotosForVehicle(vehicle), [vehicle]);
  const studioFallbackUrl = useMemo(() => getFallbackStudioPhotoForVehicle(vehicle), [vehicle]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [fallbackUrls, setFallbackUrls] = useState<Record<number, string | 'failed'>>({});

  useEffect(() => {
    setActiveIndex(0);
    setFallbackUrls({});
  }, [vehicle.id, galleryPhotos.length]);

  const totalPhotos = galleryPhotos.length;
  const safeIndex = totalPhotos > 0 ? Math.min(activeIndex, totalPhotos - 1) : 0;
  const currentItem = galleryPhotos[safeIndex];
  const overrideState = fallbackUrls[safeIndex];
  const resolvedSrc =
    overrideState === 'failed'
      ? ''
      : typeof overrideState === 'string'
        ? overrideState
        : currentItem?.url || '';

  const showPrev = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (totalPhotos <= 1) return;
    setActiveIndex((prev) => (prev - 1 + totalPhotos) % totalPhotos);
  };

  const showNext = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (totalPhotos <= 1) return;
    setActiveIndex((prev) => (prev + 1) % totalPhotos);
  };

  return (
    <div className="relative w-full h-full select-none">
      {!resolvedSrc ? (
        <VehicleEditorialVisual
          make={vehicle.make}
          model={vehicle.model}
          category={vehicle.category}
          seatingCapacity={vehicle.seatingCapacity}
        />
      ) : (
        <img
          key={`${vehicle.id}-${safeIndex}-${resolvedSrc}`}
          src={resolvedSrc}
          alt={`${vehicle.make} ${vehicle.model} photo ${safeIndex + 1} of ${totalPhotos} — GUNA Rent A Car Tiruchirappalli`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => {
            setFallbackUrls((prev) => {
              const currentOverride = prev[safeIndex];
              if (!currentOverride && resolvedSrc !== studioFallbackUrl) {
                return { ...prev, [safeIndex]: studioFallbackUrl };
              }
              return { ...prev, [safeIndex]: 'failed' };
            });
          }}
          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      )}

      {/* Exterior / Interior Photo Category Badge + Counter Badge (Top Right) */}
      <div className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 pointer-events-none">
        {currentItem?.category && (
          <span className="inline-flex items-center px-2 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-[10px] font-semibold uppercase tracking-wider text-[#FFD29D]">
            {currentItem.category === 'interior'
              ? 'Interior'
              : currentItem.category === 'exterior'
                ? 'Exterior'
                : 'Gallery'}
          </span>
        )}
        {totalPhotos > 1 && (
          <span
            aria-live="polite"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-[11px] font-mono font-semibold text-[#FAF7F2] tabular-nums"
          >
            <Images className="w-3 h-3 text-[#FF8A2B]" aria-hidden="true" />
            <span>
              {safeIndex + 1} / {totalPhotos}
            </span>
          </span>
        )}
      </div>

      {/* Multi-Image Gallery Controls (only shown when vehicle has 2+ photos) */}
      {totalPhotos > 1 && (
        <>

          {/* Previous Arrow */}
          <button
            type="button"
            onClick={showPrev}
            aria-label={`Previous photo of ${vehicle.make} ${vehicle.model}`}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/65 hover:bg-black/85 border border-white/20 text-white flex items-center justify-center backdrop-blur-md transition-all cursor-pointer shadow-md"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>

          {/* Next Arrow */}
          <button
            type="button"
            onClick={showNext}
            aria-label={`Next photo of ${vehicle.make} ${vehicle.model}`}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 w-8 h-8 rounded-full bg-black/65 hover:bg-black/85 border border-white/20 text-white flex items-center justify-center backdrop-blur-md transition-all cursor-pointer shadow-md"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>

          {/* Clickable Bottom Thumbnail / Dot Strip */}
          <div
            aria-label={`${vehicle.make} ${vehicle.model} gallery thumbnails`}
            className="absolute inset-x-0 bottom-2.5 z-20 flex items-center justify-center gap-1.5 px-3"
          >
            {totalPhotos <= 6 ? (
              <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-xl bg-black/55 backdrop-blur-md border border-white/15">
                {galleryPhotos.map((photo, idx) => {
                  const isActive = idx === safeIndex;
                  return (
                    <button
                      key={`${photo.url}-${idx}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveIndex(idx);
                      }}
                      aria-label={`View photo ${idx + 1} of ${totalPhotos}`}
                      aria-current={isActive ? 'true' : undefined}
                      className={`relative w-8 h-6 rounded-md overflow-hidden border transition-all cursor-pointer shrink-0 ${
                        isActive
                          ? 'border-[#FF8A2B] ring-1 ring-[#FF8A2B] scale-105 opacity-100'
                          : 'border-white/25 opacity-70 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={photo.url}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15">
                {galleryPhotos.map((photo, idx) => {
                  const isActive = idx === safeIndex;
                  return (
                    <button
                      key={`${photo.url}-${idx}`}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveIndex(idx);
                      }}
                      aria-label={`View photo ${idx + 1} of ${totalPhotos}`}
                      aria-current={isActive ? 'true' : undefined}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        isActive ? 'w-5 bg-[#FF8A2B]' : 'w-1.5 bg-white/55 hover:bg-white'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function FleetSection({
  vehicles,
  selectedVehicleId,
  onVehicleChange,
  searchCriteria,
  onCriteriaChange,
  prefilledNote,
  currentUser,
  onOpenAuthModal,
  onRequestAuthForBooking,
  onSignOut,
  autoSearchSignal = 0,
  postAuthBookingSignal = 0,
  isStandalonePage = false,
}: FleetSectionProps) {
  const [hasSearched, setHasSearched] = useState(true);
  const [committedCriteria, setCommittedCriteria] = useState<CarSearchCriteria | null>(() => ({
    ...searchCriteria,
  }));
  const [searchError, setSearchError] = useState<string | null>(null);

  // Customer details inside the same single unified column
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');

  // Pay at Pickup booking state
  const [submitting, setSubmitting] = useState(false);
  const [bookingStep, setBookingStep] = useState<1 | 2 | 3>(1);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<{
    referenceCode: string;
    customerName: string;
    customerPhone: string;
    vehicleLabel: string;
    packageSummary: string;
    rentAmount: number;
    paymentMethod: 'pay_at_pickup';
    paymentStatus: 'unpaid';
    includedKm: number;
    pickupLocation: string;
    pickupDateTime: string;
    dropoffDateTime: string;
  } | null>(null);

  const [dateAvailabilityMap, setDateAvailabilityMap] = useState<
    Record<string, VehicleDateAvailability>
  >({});
  const [selectedVehicleConflict, setSelectedVehicleConflict] = useState<{
    vehicleId: string;
    pickup: string;
    dropoff: string;
    isBookedOut: boolean;
  } | null>(null);
  const [checkingDateAvailability, setCheckingDateAvailability] = useState(false);

  const hasManualSelectionRef = useRef(false);
  const lastAutoSearchSignalRef = useRef(0);
  const lastPostAuthBookingSignalRef = useRef(0);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const resultsSectionRef = useRef<HTMLDivElement | null>(null);
  const confirmBarRef = useRef<HTMLDivElement | null>(null);

  // Auto-fill customer Name & Email once signed in via Firebase Auth
  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.displayName) {
      setCustomerName((prev) => (prev.trim() ? prev : currentUser.displayName || ''));
    }
    if (currentUser.email) {
      setCustomerEmail((prev) => (prev.trim() ? prev : currentUser.email || ''));
    }
  }, [currentUser]);

  useEffect(() => {
    if (prefilledNote) {
      setNotes(prefilledNote);
    }
  }, [prefilledNote]);

  async function refreshDateAvailability(
    pickupDateTime: string,
    dropoffDateTime: string,
  ): Promise<Record<string, VehicleDateAvailability> | null> {
    if (!pickupDateTime || !dropoffDateTime) return null;
    setCheckingDateAvailability(true);
    try {
      const qs = new URLSearchParams({ pickupDateTime, dropoffDateTime });
      const res = await fetch(apiUrl(`/api/fleet/availability?${qs.toString()}`));
      if (!res.ok) return null;
      const data = (await res.json().catch(() => null)) as {
        availability?: Record<string, VehicleDateAvailability>;
      } | null;
      if (data?.availability && typeof data.availability === 'object') {
        setDateAvailabilityMap(data.availability);
        return data.availability;
      }
      return null;
    } catch {
      return null;
    } finally {
      setCheckingDateAvailability(false);
    }
  }

  useEffect(() => {
    if (!hasSearched || !committedCriteria) return;
    let active = true;
    const pickup = committedCriteria.pickupDateTime;
    const dropoff = committedCriteria.dropoffDateTime;
    setCheckingDateAvailability(true);
    const qs = new URLSearchParams({ pickupDateTime: pickup, dropoffDateTime: dropoff });
    void fetch(apiUrl(`/api/fleet/availability?${qs.toString()}`))
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { availability?: Record<string, VehicleDateAvailability> } | null) => {
        if (!active || !data?.availability) return;
        setDateAvailabilityMap(data.availability);
        if (!hasManualSelectionRef.current) {
          const matching = vehicles.filter((v) => matchesSeaterFilter(v, committedCriteria.seater));
          const isVehicleReady = (v: VehicleRecord) => {
            const manual = evaluateVehicleAvailability(v, pickup);
            const dateInfo = data.availability?.[v.id];
            return manual.canPayOnlineNow && (dateInfo ? dateInfo.isAvailable && dateInfo.remainingUnits > 0 : true);
          };
          const currentVehicle = matching.find((v) => v.id === selectedVehicleId);
          if (!currentVehicle || !isVehicleReady(currentVehicle)) {
            const firstOpen = matching.find(isVehicleReady);
            if (firstOpen) {
              onVehicleChange(firstOpen.id);
            }
          }
        }
      })
      .catch(() => {
        // Fail silently; server enforces authoritative check on submit
      })
      .finally(() => {
        if (active) setCheckingDateAvailability(false);
      });
    return () => {
      active = false;
    };
  }, [hasSearched, committedCriteria, vehicles, selectedVehicleId, onVehicleChange]);

  // Lightweight live overlap check via GET /api/availability for the selected car & dates
  // Strictly fail-open on network errors or timeouts so bookings are never blocked by a hiccup.
  useEffect(() => {
    if (!hasSearched || !committedCriteria || !selectedVehicleId) {
      setSelectedVehicleConflict(null);
      return;
    }
    const pickup = committedCriteria.pickupDateTime;
    const dropoff = committedCriteria.dropoffDateTime;
    if (!pickup || !dropoff || Number.isNaN(Date.parse(pickup)) || Number.isNaN(Date.parse(dropoff))) {
      setSelectedVehicleConflict(null);
      return;
    }

    let active = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);
    const qs = new URLSearchParams({
      vehicleId: selectedVehicleId,
      pickup,
      dropoff,
    });

    void fetch(apiUrl(`/api/availability?${qs.toString()}`), { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            isAvailable?: boolean;
            remainingUnits?: number;
          } | null,
        ) => {
          if (!active || !data) return;
          const bookedOut =
            data.isAvailable === false ||
            (typeof data.remainingUnits === 'number' && data.remainingUnits <= 0);
          setSelectedVehicleConflict({
            vehicleId: selectedVehicleId,
            pickup,
            dropoff,
            isBookedOut: bookedOut,
          });
        },
      )
      .catch(() => {
        // Fail open gracefully on network errors/timeouts
        if (active) setSelectedVehicleConflict(null);
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
      });

    return () => {
      active = false;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [hasSearched, committedCriteria, selectedVehicleId, bookingStep]);

  function handlePackageSelect(pkg: RentPackage) {
    const adjusted = getDefaultDateTimeRange(pkg, searchCriteria.pickupDateTime);
    const next: CarSearchCriteria = {
      ...searchCriteria,
      rentPackage: pkg,
      pickupDateTime: adjusted.pickup,
      dropoffDateTime: adjusted.dropoff,
    };
    onCriteriaChange(next);
    setSearchError(null);
    setBookingError(null);
  }

  function commitSearchResults(criteria: CarSearchCriteria) {
    const probeVehicle = vehicles[0] ?? {
      ratePer24Hours: 2000,
      includedKmPer24Hours: 300,
      excessKmRate: 6,
      extraHourRate: 400,
    };
    const validation = calculateRentalEstimate(
      criteria.pickupDateTime,
      criteria.dropoffDateTime,
      probeVehicle,
      criteria.rentPackage,
    );

    if (!validation.valid) {
      setSearchError(validation.errorMessage || 'Please check your pickup and drop-off dates.');
      return;
    }

    const nextCommitted = { ...criteria };
    setDateAvailabilityMap({});
    setCommittedCriteria(nextCommitted);
    setHasSearched(true);
    setBookingStep(1);
    setTermsAccepted(false);

    const matching = vehicles.filter((v) => matchesSeaterFilter(v, nextCommitted.seater));
    if (matching.length > 0 && !matching.some((v) => v.id === selectedVehicleId)) {
      const firstAvailable = matching.find(
        (v) => evaluateVehicleAvailability(v, nextCommitted.pickupDateTime).canPayOnlineNow,
      );
      onVehicleChange((firstAvailable ?? matching[0]).id);
    }

    requestAnimationFrame(() => {
      resultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  useEffect(() => {
    if (autoSearchSignal <= lastAutoSearchSignalRef.current) return;
    lastAutoSearchSignalRef.current = autoSearchSignal;
    hasManualSelectionRef.current = false;
    setSearchError(null);
    setBookingError(null);
    setSubmittedRef(null);
    commitSearchResults(searchCriteria);
  });

  // Immediately after signing in from a "Book Now" click, return user directly to the preserved car's booking form
  useEffect(() => {
    if (!currentUser || postAuthBookingSignal <= lastPostAuthBookingSignalRef.current) return;
    lastPostAuthBookingSignalRef.current = postAuthBookingSignal;
    hasManualSelectionRef.current = true;
    setHasSearched(true);
    setBookingError(null);

    const targetVehicle = vehicles.find((v) => v.id === selectedVehicleId);
    const activeCriteria = committedCriteria ?? searchCriteria;
    if (targetVehicle && !matchesSeaterFilter(targetVehicle, activeCriteria.seater)) {
      const relaxed = { ...activeCriteria, seater: 'all' as SeaterFilter };
      onCriteriaChange(relaxed);
      setCommittedCriteria(relaxed);
    } else if (!committedCriteria) {
      setCommittedCriteria({ ...searchCriteria });
    }

    requestAnimationFrame(() => {
      confirmBarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const cleanName = customerName.trim();
      const cleanPhone = customerPhone.trim();
      const cleanEmail = (customerEmail.trim() || currentUser.email || '').trim();
      if (!cleanName || cleanName.length < 2) {
        nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        nameInputRef.current?.focus();
      } else if (!ENQUIRY_PHONE_REGEX.test(cleanPhone) || cleanPhone.replace(/\D/g, '').length < 10) {
        phoneInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        phoneInputRef.current?.focus();
      } else if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        emailInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        emailInputRef.current?.focus();
      }
    });
  }, [
    currentUser,
    postAuthBookingSignal,
    vehicles,
    selectedVehicleId,
    committedCriteria,
    searchCriteria,
    onCriteriaChange,
    customerName,
    customerPhone,
    customerEmail,
  ]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSearchError(null);
    setBookingError(null);
    setSubmittedRef(null);
    hasManualSelectionRef.current = false;

    const probeVehicle = vehicles[0] ?? {
      ratePer24Hours: 2000,
      includedKmPer24Hours: 300,
      excessKmRate: 6,
      extraHourRate: 400,
    };
    const validation = calculateRentalEstimate(
      searchCriteria.pickupDateTime,
      searchCriteria.dropoffDateTime,
      probeVehicle,
      searchCriteria.rentPackage,
    );

    if (!validation.valid) {
      setSearchError(validation.errorMessage || 'Please check your pickup and drop-off dates.');
      return;
    }

    commitSearchResults(searchCriteria);
  }

  function handleResetSearch() {
    hasManualSelectionRef.current = false;
    const resetCriteria: CarSearchCriteria = {
      ...searchCriteria,
      seater: 'all',
    };
    onCriteriaChange(resetCriteria);
    setDateAvailabilityMap({});
    setHasSearched(true);
    setCommittedCriteria(resetCriteria);
    setBookingStep(1);
    setTermsAccepted(false);
    setSearchError(null);
    setBookingError(null);
    setSubmittedRef(null);
  }

  const matchedResults = useMemo(() => {
    if (!hasSearched || !committedCriteria) return [];
    return vehicles
      .filter((v) => matchesSeaterFilter(v, committedCriteria.seater))
      .map((vehicle) => {
        const estimate = calculateRentalEstimate(
          committedCriteria.pickupDateTime,
          committedCriteria.dropoffDateTime,
          vehicle,
          committedCriteria.rentPackage,
        );
        const availability = evaluateVehicleAvailability(vehicle, committedCriteria.pickupDateTime);
        const dateAvail = dateAvailabilityMap[vehicle.id];
        const totalUnits =
          dateAvail?.totalUnits ?? Math.max(1, Math.min(50, Math.round(vehicle.totalUnits || 1)));
        const remainingUnits = !availability.canPayOnlineNow
          ? 0
          : dateAvail
            ? dateAvail.remainingUnits
            : totalUnits;
        const liveConflictMatch =
          selectedVehicleConflict &&
          selectedVehicleConflict.vehicleId === vehicle.id &&
          selectedVehicleConflict.pickup === committedCriteria.pickupDateTime &&
          selectedVehicleConflict.dropoff === committedCriteria.dropoffDateTime
            ? selectedVehicleConflict.isBookedOut
            : false;
        const isDateBookedOut =
          availability.canPayOnlineNow &&
          (liveConflictMatch ||
            (Boolean(dateAvail) &&
              (!dateAvail.isAvailable || dateAvail.remainingUnits <= 0)));
        const canBookForDates = availability.canPayOnlineNow && !isDateBookedOut;
        const dateBadgeText = !availability.canPayOnlineNow
          ? availability.badgeText
          : isDateBookedOut
            ? 'Booked for Selected Dates'
            : checkingDateAvailability && !dateAvail
              ? 'Checking dates...'
              : `${remainingUnits} ${remainingUnits === 1 ? 'Unit' : 'Units'} Available for Selected Dates`;
        const dateDetailText = isDateBookedOut
          ? 'This car is already booked for your selected dates. Please pick different dates or choose another available car.'
          : availability.detailText;

        return {
          vehicle,
          estimate,
          availability,
          dateStatus: {
            totalUnits,
            remainingUnits,
            isDateBookedOut,
            canBookForDates,
            dateBadgeText,
            dateDetailText,
          },
        };
      })
      .sort((a, b) => a.estimate.estimatedTotal - b.estimate.estimatedTotal);
  }, [
    vehicles,
    hasSearched,
    committedCriteria,
    dateAvailabilityMap,
    selectedVehicleConflict,
    checkingDateAvailability,
  ]);

  const selectedMatch = useMemo(() => {
    if (matchedResults.length === 0) return null;
    return (
      matchedResults.find((m) => m.vehicle.id === selectedVehicleId) ?? matchedResults[0]
    );
  }, [matchedResults, selectedVehicleId]);

  function handleStartBooking(vehicle: VehicleRecord) {
    hasManualSelectionRef.current = true;
    onVehicleChange(vehicle.id);
    setBookingError(null);
    setTermsAccepted(false);

    if (!currentUser) {
      const reason = `Sign in or create a free customer account to book the ${vehicle.make} ${vehicle.model}.`;
      if (onRequestAuthForBooking) {
        onRequestAuthForBooking(vehicle.id, reason);
      } else {
        onOpenAuthModal(reason);
      }
      return;
    }

    requestAnimationFrame(() => {
      confirmBarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  function handleProceedToTerms() {
    setBookingError(null);
    const activeCriteria = committedCriteria ?? searchCriteria;
    const chosenVehicle = selectedMatch?.vehicle;
    if (!chosenVehicle) {
      setBookingError('Please search and select a car first.');
      return;
    }

    if (!currentUser) {
      const reason = `Sign in or create a customer account to book the ${chosenVehicle.make} ${chosenVehicle.model} and review Terms & Conditions.`;
      if (onRequestAuthForBooking) {
        onRequestAuthForBooking(chosenVehicle.id, reason);
      } else {
        onOpenAuthModal(reason);
      }
      return;
    }

    if (selectedMatch && !selectedMatch.dateStatus.canBookForDates) {
      setBookingError(selectedMatch.dateStatus.dateDetailText);
      return;
    }

    const estimate = calculateRentalEstimate(
      activeCriteria.pickupDateTime,
      activeCriteria.dropoffDateTime,
      chosenVehicle,
      activeCriteria.rentPackage,
    );
    if (!estimate.valid) {
      setBookingError(estimate.errorMessage || 'Please check your pick-up and drop-off dates.');
      return;
    }

    const check = validateCustomerInputs();
    if (!check.valid) return;

    setTermsAccepted(false);
    setBookingStep(2);
    requestAnimationFrame(() => {
      resultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function validateCustomerInputs(): {
    valid: boolean;
    cleanName: string;
    cleanPhone: string;
    cleanEmail: string;
  } {
    const cleanName = sanitizeText(customerName, 100);
    const cleanPhone = sanitizeText(customerPhone, 18);
    const cleanEmail = sanitizeText(customerEmail, 120);

    if (cleanName.length < 2) {
      setBookingError('Please enter your Full Name in the form above before continuing.');
      nameInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      nameInputRef.current?.focus();
      return { valid: false, cleanName, cleanPhone, cleanEmail };
    }

    if (!ENQUIRY_PHONE_REGEX.test(cleanPhone) || cleanPhone.replace(/\D/g, '').length < 10) {
      setBookingError('Please enter a valid 10-digit Mobile Number in the form above.');
      phoneInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      phoneInputRef.current?.focus();
      return { valid: false, cleanName, cleanPhone, cleanEmail };
    }

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setBookingError(
        'Please enter a valid Email address in the form above for booking confirmation.',
      );
      emailInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      emailInputRef.current?.focus();
      return { valid: false, cleanName, cleanPhone, cleanEmail };
    }

    return { valid: true, cleanName, cleanPhone, cleanEmail };
  }

  async function handleConfirmPayAtPickup(targetVehicle?: VehicleRecord) {
    setBookingError(null);
    if (!currentUser) {
      onOpenAuthModal('Please sign in to confirm your Pay at Pickup booking.');
      return;
    }
    if (!termsAccepted) {
      setBookingError(
        'Please tick the checkbox to accept the GUNA Rent A Car Terms & Conditions and Cancellation Policy before confirming.',
      );
      return;
    }

    const activeCriteria = committedCriteria ?? searchCriteria;
    const chosenVehicle = targetVehicle ?? selectedMatch?.vehicle;
    if (!chosenVehicle) {
      setBookingError('Please search and select a car first.');
      return;
    }

    const estimate = calculateRentalEstimate(
      activeCriteria.pickupDateTime,
      activeCriteria.dropoffDateTime,
      chosenVehicle,
      activeCriteria.rentPackage,
    );

    if (!estimate.valid) {
      setBookingError(estimate.errorMessage || 'Please check your pick-up and drop-off dates.');
      return;
    }

    const dateAvail = dateAvailabilityMap[chosenVehicle.id];
    if (dateAvail && (!dateAvail.isAvailable || dateAvail.remainingUnits <= 0)) {
      setBookingError(
        `All units of ${chosenVehicle.make} ${chosenVehicle.model} are already booked during your selected dates. Please pick different dates or another available vehicle.`,
      );
      return;
    }

    const check = validateCustomerInputs();
    if (!check.valid) return;

    setSubmitting(true);
    try {
      const response = await fetch(apiUrl('/api/enquiries'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          vehicleId: chosenVehicle.id,
          rentPackage: activeCriteria.rentPackage,
          seater: activeCriteria.seater,
          pickupLocation: activeCriteria.pickupLocation,
          pickupDateTime: activeCriteria.pickupDateTime,
          dropoffDateTime: activeCriteria.dropoffDateTime,
          customerName: check.cleanName,
          customerPhone: check.cleanPhone,
          customerEmail: check.cleanEmail,
          notes: notes.trim(),
          paymentMethod: 'pay_at_pickup',
          paymentStatus: 'unpaid',
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        referenceCode?: string;
        vehicleLabel?: string;
        packageSummary?: string;
        rentAmount?: number;
        includedKm?: number;
      };

      if (!response.ok || !data.referenceCode) {
        if (response.status === 409) {
          void refreshDateAvailability(
            activeCriteria.pickupDateTime,
            activeCriteria.dropoffDateTime,
          );
        }
        setBookingError(
          data.error ||
            'Could not confirm your booking right now. Please try again or call 95976 83160 directly.',
        );
        return;
      }

      const resolvedVehicleLabel =
        data.vehicleLabel || `${chosenVehicle.make} ${chosenVehicle.model}`;
      const resolvedPackageSummary = data.packageSummary || estimate.packageSummary;
      const resolvedRentAmount = data.rentAmount ?? estimate.estimatedTotal;
      const resolvedIncludedKm = data.includedKm ?? estimate.includedKm;

      setSubmittedRef({
        referenceCode: data.referenceCode,
        customerName: check.cleanName,
        customerPhone: check.cleanPhone,
        vehicleLabel: resolvedVehicleLabel,
        packageSummary: resolvedPackageSummary,
        rentAmount: resolvedRentAmount,
        paymentMethod: 'pay_at_pickup',
        paymentStatus: 'unpaid',
        includedKm: resolvedIncludedKm,
        pickupLocation: activeCriteria.pickupLocation,
        pickupDateTime: activeCriteria.pickupDateTime,
        dropoffDateTime: activeCriteria.dropoffDateTime,
      });

      const cacheEmail = currentUser?.email || check.cleanEmail;
      if (cacheEmail) {
        saveCachedCustomerBooking(cacheEmail, {
          referenceCode: data.referenceCode,
          vehicleLabel: resolvedVehicleLabel,
          packageSummary: resolvedPackageSummary,
          includedKm: resolvedIncludedKm,
          pickupLocation: activeCriteria.pickupLocation,
          pickupDateTime: activeCriteria.pickupDateTime,
          dropoffDateTime: activeCriteria.dropoffDateTime,
          estimatedTotal: resolvedRentAmount,
          status: 'pending',
          notes: notes.trim() || undefined,
          createdAt: new Date().toISOString(),
        });
      }

      setBookingStep(3);
      setTermsAccepted(false);
      setCustomerName(currentUser?.displayName || '');
      setCustomerPhone('');
      setCustomerEmail(currentUser?.email || '');
      setNotes('');
      requestAnimationFrame(() => {
        resultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } catch {
      setBookingError(
        'Could not confirm your booking right now. Please try again or call 95976 83160 directly.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="fleet"
      data-nav-theme="light"
      className={`relative ${
        isStandalonePage ? 'pt-28 sm:pt-32 pb-20 sm:pb-24 min-h-[75vh]' : 'py-20 sm:py-24'
      } bg-[#FAFAFA] text-[#0B0908] border-b border-black/[0.08] overflow-x-clip`}
    >
      <div id="book" className="sr-only" aria-hidden="true" />

      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#FF8A2B]/60 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 w-[min(920px,95vw)] h-[360px] rounded-full opacity-75"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(255,146,56,0.14) 0%, rgba(242,107,29,0.05) 48%, rgba(250,250,250,0) 76%)',
          filter: 'blur(26px)',
        }}
      />

      <div className="relative max-w-7xl mx-auto px-6">
        <MaskedReveal className="max-w-2xl mx-auto text-center mb-12">
          <p className="text-xs sm:text-sm font-semibold text-[#D95B0E] tracking-wide mb-2.5">
            Search Availability &amp; Book Your Car
          </p>
          <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#0B0908]">
            Tell us your trip details{' '}
            <span className="text-[#766D66]">in one step</span>
          </h2>
          <p className="mt-4 text-base text-[#5A524C] leading-relaxed">
            Choose your rent package, seater, pickup location, travel dates, and contact details
            below to see live car availability, real photos, and confirm with Pay at Pickup.
          </p>
        </MaskedReveal>

        {/* Single Unified 1-Column Filter & Booking Details Form */}
        <motion.form
          onSubmit={handleSearchSubmit}
          initial={{ opacity: 0, y: 24, scale: 0.985 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={SCROLL_VIEWPORT}
          transition={{ duration: 0.6, delay: 0.06, ease: CHOREO_EASE }}
          className="max-w-2xl mx-auto light-bento rounded-3xl p-6 sm:p-8 space-y-5"
          noValidate
        >
          {/* 1. Rent Package */}
          <div>
            <span className="block text-xs font-semibold text-[#1C1714] mb-2">
              1. Rent Package *
            </span>
            <div
              role="radiogroup"
              aria-label="Select rental package"
              className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 bg-[#F3F1ED] border border-black/[0.08] rounded-2xl"
            >
              {PACKAGE_OPTIONS.map((pkg) => {
                const active = searchCriteria.rentPackage === pkg;
                return (
                  <button
                    key={pkg}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => handlePackageSelect(pkg)}
                    className={`min-h-[44px] px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-gradient-to-b from-[#FF9D42] via-[#F26B1D] to-[#C94808] text-white shadow-[0_6px_18px_-4px_rgba(242,107,29,0.58)] border border-[#FFBE78]/50'
                        : 'text-[#5A524C] hover:text-[#0B0908] hover:bg-white/80'
                    }`}
                  >
                    {RENT_PACKAGE_META[pkg].label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-xs text-[#766D66]">
              {RENT_PACKAGE_META[searchCriteria.rentPackage].shortDesc}
            </p>
          </div>

          {/* 2. Seater */}
          <div>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1714] mb-2">
              <Users className="w-3.5 h-3.5 text-[#E86614]" aria-hidden="true" />
              <span>2. Seater Preference *</span>
            </span>
            <div
              role="radiogroup"
              aria-label="Select seating capacity"
              className="grid grid-cols-3 gap-1.5 p-1.5 bg-[#F3F1ED] border border-black/[0.08] rounded-2xl"
            >
              {SEATER_OPTIONS.map((opt) => {
                const active = searchCriteria.seater === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => {
                      onCriteriaChange({ ...searchCriteria, seater: opt.id });
                      setSearchError(null);
                    }}
                    className={`min-h-[44px] px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#0B0908] text-[#FAF7F2] shadow-sm'
                        : 'text-[#5A524C] hover:text-[#0B0908] hover:bg-white/80'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Pick Location */}
          <div>
            <label
              htmlFor="search-pickup-location"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1714] mb-2"
            >
              <MapPin className="w-3.5 h-3.5 text-[#E86614]" aria-hidden="true" />
              <span>3. Pick Location *</span>
            </label>
            <select
              id="search-pickup-location"
              value={searchCriteria.pickupLocation}
              onChange={(e) =>
                onCriteriaChange({ ...searchCriteria, pickupLocation: e.target.value })
              }
              className="light-input w-full min-w-0 max-w-full min-h-[44px] h-12 px-3.5 sm:px-4 text-base sm:text-sm rounded-xl"
            >
              {PICKUP_LOCATIONS.map((loc) => (
                <option key={loc} value={loc} className="bg-white text-[#0B0908]">
                  {loc}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Pick Date & Time */}
          <div>
            <label
              htmlFor="search-pick-date"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1714] mb-2"
            >
              <Calendar className="w-3.5 h-3.5 text-[#E86614]" aria-hidden="true" />
              <span>4. Pick Date &amp; Time *</span>
            </label>
            <input
              id="search-pick-date"
              type="datetime-local"
              value={searchCriteria.pickupDateTime}
              onChange={(e) => {
                onCriteriaChange({ ...searchCriteria, pickupDateTime: e.target.value });
                setSearchError(null);
              }}
              required
              className="light-input w-full min-w-0 max-w-full min-h-[44px] h-12 px-3.5 sm:px-4 text-base sm:text-sm rounded-xl tabular-nums [color-scheme:light]"
            />
          </div>

          {/* 5. Drop Date & Time */}
          <div>
            <label
              htmlFor="search-drop-date"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1714] mb-2"
            >
              <Calendar className="w-3.5 h-3.5 text-[#E86614]" aria-hidden="true" />
              <span>5. Drop / Return Date &amp; Time *</span>
            </label>
            <input
              id="search-drop-date"
              type="datetime-local"
              value={searchCriteria.dropoffDateTime}
              onChange={(e) => {
                onCriteriaChange({ ...searchCriteria, dropoffDateTime: e.target.value });
                setSearchError(null);
              }}
              required
              className="light-input w-full min-w-0 max-w-full min-h-[44px] h-12 px-3.5 sm:px-4 text-base sm:text-sm rounded-xl tabular-nums [color-scheme:light]"
            />
          </div>

          <div className="pt-3 border-t border-black/[0.08] space-y-5">
            {/* Customer Account Status Strip */}
            {currentUser ? (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl bg-emerald-50/80 border border-emerald-500/30 px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-emerald-600/15 text-emerald-700 flex items-center justify-center shrink-0">
                    <User className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-emerald-900 truncate">
                      Signed in as {currentUser.displayName || currentUser.email}
                    </p>
                    {currentUser.displayName && currentUser.email && (
                      <p className="text-[11px] text-emerald-800/80 truncate">
                        {currentUser.email} · Details auto-filled below
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-emerald-500/30 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100/70 transition-colors shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3 h-3" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FFF7EF] border border-[#F26B1D]/30 px-4 py-3">
                <p className="text-xs text-[#4A433E] leading-relaxed">
                  All cars &amp; photos are open to browse. <strong className="text-[#0B0908]">Sign in</strong> only when you&apos;re ready to book.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onOpenAuthModal(
                      'Sign in or create an account to auto-fill your booking details.',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#F26B1D]/40 text-xs font-semibold text-[#D95B0E] hover:bg-[#FFF0E2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign In / Sign Up</span>
                </button>
              </div>
            )}

            {/* 6. Full Name */}
            <div>
              <label
                htmlFor="customer-name"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1714] mb-2"
              >
                <User className="w-3.5 h-3.5 text-[#E86614]" aria-hidden="true" />
                <span>6. Full Name *</span>
              </label>
              <input
                ref={nameInputRef}
                id="customer-name"
                type="text"
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  setBookingError(null);
                }}
                placeholder="e.g. Rajesh Kumar"
                maxLength={100}
                className="light-input w-full h-12 px-4 text-sm rounded-xl placeholder:text-[#948B84]"
              />
            </div>

            {/* 7. Mobile Number */}
            <div>
              <label
                htmlFor="customer-phone"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1714] mb-2"
              >
                <Phone className="w-3.5 h-3.5 text-[#E86614]" aria-hidden="true" />
                <span>7. Mobile Number *</span>
              </label>
              <input
                ref={phoneInputRef}
                id="customer-phone"
                type="tel"
                value={customerPhone}
                onChange={(e) => {
                  setCustomerPhone(e.target.value);
                  setBookingError(null);
                }}
                placeholder="10-digit mobile number"
                maxLength={18}
                className="light-input w-full h-12 px-4 text-sm rounded-xl tabular-nums placeholder:text-[#948B84]"
              />
            </div>

            {/* 8. Email (Mandatory) */}
            <div>
              <label
                htmlFor="customer-email"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1714] mb-2"
              >
                <Mail className="w-3.5 h-3.5 text-[#E86614]" aria-hidden="true" />
                <span>8. Email *</span>
              </label>
              <input
                ref={emailInputRef}
                id="customer-email"
                type="email"
                required
                value={customerEmail}
                onChange={(e) => {
                  setCustomerEmail(e.target.value);
                  setBookingError(null);
                }}
                placeholder="you@example.com"
                maxLength={120}
                className="light-input w-full h-12 px-4 text-sm rounded-xl placeholder:text-[#948B84]"
              />
            </div>

            {/* 9. Destination / Trip Notes */}
            <div>
              <label
                htmlFor="customer-notes"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1714] mb-2"
              >
                <Navigation className="w-3.5 h-3.5 text-[#E86614]" aria-hidden="true" />
                <span>9. Destination / Trip Notes (Optional)</span>
              </label>
              <input
                id="customer-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Trichy to Kodaikanal"
                maxLength={400}
                className="light-input w-full h-12 px-4 text-sm rounded-xl placeholder:text-[#948B84]"
              />
            </div>
          </div>

          {searchError && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
              className="text-xs sm:text-sm font-medium text-amber-900 bg-amber-50 border border-amber-300/80 rounded-xl px-4 py-2.5"
            >
              {searchError}
            </motion.p>
          )}

          <div className="pt-2">
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.985 }}
              type="submit"
              className="btn-amber-pill w-full h-12 px-6 inline-flex items-center justify-center gap-2 text-sm font-semibold whitespace-nowrap cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Search Available Cars</span>
            </motion.button>
          </div>
        </motion.form>

        {/* Public Fleet Gallery & Results */}
        <div ref={resultsSectionRef} className="mt-12 scroll-mt-24">
          {/* Clean 3-Step Booking Progress Bar */}
          {(hasSearched || submittedRef) && (
            <nav
              aria-label="Booking progress"
              className="max-w-3xl mx-auto mb-8 light-bento rounded-2xl px-4 py-3.5 sm:px-6"
            >
              <ol className="grid grid-cols-3 gap-2 sm:gap-4">
                {[
                  { num: 1 as const, label: 'Select Car & Details' },
                  { num: 2 as const, label: 'Terms & Conditions' },
                  { num: 3 as const, label: 'Confirm Booking' },
                ].map((stepItem) => {
                  const activeStep = submittedRef ? 3 : bookingStep;
                  const isDone = activeStep > stepItem.num || (stepItem.num === 3 && Boolean(submittedRef));
                  const isCurrent = activeStep === stepItem.num && !isDone;
                  return (
                    <li
                      key={stepItem.num}
                      className="flex items-center gap-2 sm:gap-2.5 min-w-0"
                    >
                      <span
                        className={`w-6 h-6 sm:w-7 sm:h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 transition-colors ${
                          isDone
                            ? 'bg-emerald-600 text-white'
                            : isCurrent
                              ? 'bg-gradient-to-b from-[#FF9D42] via-[#F26B1D] to-[#C94808] text-white shadow-[0_4px_12px_-2px_rgba(242,107,29,0.55)]'
                              : 'bg-[#ECE7E1] text-[#766D66]'
                        }`}
                      >
                        {isDone ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : stepItem.num}
                      </span>
                      <span
                        className={`text-[11px] sm:text-xs font-semibold leading-tight truncate ${
                          isDone
                            ? 'text-emerald-700'
                            : isCurrent
                              ? 'text-[#0B0908]'
                              : 'text-[#8F857D]'
                        }`}
                      >
                        {stepItem.label}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </nav>
          )}

          <AnimatePresence mode="wait">
            {submittedRef ? (
              <motion.div
                key="booking-confirmed"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35, ease: CHOREO_EASE }}
                className="max-w-3xl mx-auto light-bento border-emerald-500/45 rounded-3xl p-6 sm:p-8"
              >
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <CheckCircle2
                        className="w-7 h-7 text-emerald-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-xs font-semibold text-emerald-700 font-mono">
                          Booking Confirmed — Pay at Pickup · Ref {submittedRef.referenceCode}
                        </p>
                        <h3 className="text-xl font-bold text-[#0B0908] mt-1">
                          Your booking is confirmed!
                        </h3>
                        <p className="text-sm text-[#4A433E] mt-2 max-w-xl leading-relaxed">
                          Your booking details have been automatically sent to our manager (
                          <strong className="text-[#0B0908]">{BUSINESS_INFO.email}</strong>) and
                          your registered email address. Pay directly at the pickup hub via Cash,
                          UPI, or Card.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap sm:flex-col gap-2.5 shrink-0">
                      <a
                        href={buildCustomerWhatsAppReceiptUrl(submittedRef)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Send Booking Details on WhatsApp</span>
                      </a>
                      <a
                        href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                        className="btn-amber-pill inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold whitespace-nowrap"
                      >
                        <PhoneCall className="w-4 h-4" aria-hidden="true" />
                        <span>Call {BUSINESS_INFO.phones[0]}</span>
                      </a>
                      <button
                        type="button"
                        onClick={handleResetSearch}
                        className="btn-light-pill px-4 py-2 text-xs font-medium whitespace-nowrap cursor-pointer"
                      >
                        Search Another Car
                      </button>
                    </div>
                  </div>

                  {/* Clean Booking Summary Grid */}
                  <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-4 border-t border-black/[0.08] text-xs sm:text-sm">
                    <div className="rounded-2xl bg-[#FAF8F5] border border-black/[0.07] p-3.5">
                      <dt className="text-[11px] font-medium text-[#766D66]">Booking Ref Code</dt>
                      <dd className="font-mono font-bold text-[#0B0908] mt-0.5">
                        {submittedRef.referenceCode}
                      </dd>
                    </div>
                    <div className="rounded-2xl bg-[#FAF8F5] border border-black/[0.07] p-3.5">
                      <dt className="text-[11px] font-medium text-[#766D66]">Vehicle</dt>
                      <dd className="font-semibold text-[#0B0908] mt-0.5">
                        {submittedRef.vehicleLabel}
                      </dd>
                    </div>
                    <div className="rounded-2xl bg-[#FAF8F5] border border-black/[0.07] p-3.5">
                      <dt className="text-[11px] font-medium text-[#766D66]">Package &amp; km</dt>
                      <dd className="font-semibold text-[#0B0908] mt-0.5">
                        {submittedRef.packageSummary} ·{' '}
                        {submittedRef.includedKm.toLocaleString('en-IN')} km
                      </dd>
                    </div>
                    <div className="rounded-2xl bg-[#FAF8F5] border border-black/[0.07] p-3.5">
                      <dt className="text-[11px] font-medium text-[#766D66]">Pickup Date &amp; Time</dt>
                      <dd className="font-semibold text-[#0B0908] mt-0.5">
                        {formatFriendlyDateTime(submittedRef.pickupDateTime)}
                      </dd>
                    </div>
                    <div className="rounded-2xl bg-[#FAF8F5] border border-black/[0.07] p-3.5">
                      <dt className="text-[11px] font-medium text-[#766D66]">Return Date &amp; Time</dt>
                      <dd className="font-semibold text-[#0B0908] mt-0.5">
                        {formatFriendlyDateTime(submittedRef.dropoffDateTime)}
                      </dd>
                    </div>
                    <div className="rounded-2xl bg-[#FFF6EE] border border-[#F26B1D]/25 p-3.5">
                      <dt className="text-[11px] font-medium text-[#9A4E1A]">
                        Pay at Pickup Fare
                      </dt>
                      <dd className="font-mono font-bold text-[#D95B0E] mt-0.5">
                        {formatINR(submittedRef.rentAmount)}
                      </dd>
                    </div>
                    <div className="rounded-2xl bg-[#FAF8F5] border border-black/[0.07] p-3.5 sm:col-span-2 lg:col-span-3">
                      <dt className="text-[11px] font-medium text-[#766D66]">Pickup Hub</dt>
                      <dd className="font-medium text-[#0B0908] mt-0.5">
                        {submittedRef.pickupLocation}
                      </dd>
                    </div>
                  </dl>
                </div>
              </motion.div>
            ) : !hasSearched || !committedCriteria ? (
              <motion.div
                key="pre-search-prompt"
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={SCROLL_VIEWPORT}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.45, ease: CHOREO_EASE }}
                className="max-w-3xl mx-auto light-bento rounded-3xl border border-dashed border-[#F26B1D]/40 p-8 sm:p-10 text-center"
              >
                <div className="w-12 h-12 rounded-2xl bg-[#FFF3E8] border border-[#F26B1D]/25 text-[#D95B0E] mx-auto flex items-center justify-center mb-4 shadow-[0_8px_20px_-10px_rgba(242,107,29,0.45)]">
                  <SlidersHorizontal className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-[#0B0908] tracking-tight">
                  Matching cars, live availability &amp; photos appear once you search
                </h3>
                <p className="mt-2.5 text-sm sm:text-base text-[#5A524C] max-w-xl mx-auto leading-relaxed">
                  Fill in your trip details above and click{' '}
                  <strong className="text-[#0B0908]">Search Available Cars</strong> to view real-time
                  car availability updated daily by our manager and confirm with Pay at Pickup.
                </p>

                <div className="mt-8 pt-6 border-t border-black/[0.08] grid grid-cols-2 sm:grid-cols-4 gap-5 text-left">
                  <div>
                    <p className="text-xs font-semibold text-[#D95B0E]">Half Day</p>
                    <p className="mt-1 text-xs sm:text-sm text-[#4A433E]">12 hours · 100 kms</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#D95B0E]">Daily</p>
                    <p className="mt-1 text-xs sm:text-sm text-[#4A433E]">24 hours · 300 kms</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#D95B0E]">Weekly</p>
                    <p className="mt-1 text-xs sm:text-sm text-[#4A433E]">7+ days · 300 kms/day</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#D95B0E]">Monthly</p>
                    <p className="mt-1 text-xs sm:text-sm text-[#4A433E]">30+ days · 300 kms/day</p>
                  </div>
                </div>
              </motion.div>
            ) : bookingStep === 2 && selectedMatch && committedCriteria ? (
              <motion.div
                key="step-2-terms-acceptance"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease: CHOREO_EASE }}
                className="max-w-3xl mx-auto light-bento-featured rounded-3xl p-6 sm:p-8 space-y-6"
              >
                {/* Step 2 Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-black/[0.08]">
                  <div>
                    <p className="text-xs font-semibold text-[#D95B0E]">
                      Step 2 of 3 · Mandatory Terms &amp; Conditions Review
                    </p>
                    <h3 className="text-xl sm:text-2xl font-bold text-[#0B0908] mt-1">
                      Review Rental Terms Before Confirming
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setBookingError(null);
                      setBookingStep(1);
                    }}
                    className="btn-light-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold whitespace-nowrap self-start sm:self-auto cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 text-[#E86614]" aria-hidden="true" />
                    <span>Back to Edit Details</span>
                  </button>
                </div>

                {/* Selected Car, Trip & Fare Summary */}
                <div className="bg-[#FAF8F5] border border-black/[0.08] rounded-2xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#766D66]">Selected Vehicle</p>
                      <p className="text-lg font-bold text-[#0B0908]">
                        {selectedMatch.vehicle.make} {selectedMatch.vehicle.model}{' '}
                        <span className="text-sm font-medium text-[#766D66]">
                          ({selectedMatch.estimate.packageSummary})
                        </span>
                      </p>
                      <p className="text-xs text-[#5A524C] mt-1">
                        {committedCriteria.pickupLocation} · {selectedMatch.estimate.includedKm.toLocaleString('en-IN')} kms included · After{' '}
                        {selectedMatch.estimate.rentPackage === 'half_day' ? '100' : '300'} kms: ₹{selectedMatch.vehicle.excessKmRate}/km
                      </p>
                    </div>
                    <div className="sm:text-right text-xs text-[#5A524C] tabular-nums">
                      <p className="font-semibold text-[#0B0908]">{customerName.trim()}</p>
                      <p>{customerPhone.trim()}</p>
                      {customerEmail.trim() && <p className="truncate max-w-[220px]">{customerEmail.trim()}</p>}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-black/[0.08] space-y-1.5 text-xs sm:text-sm tabular-nums">
                    <div className="flex items-center justify-between text-[#4A433E]">
                      <span>Estimated Rental Fare</span>
                      <span className="font-mono text-lg font-bold text-[#D95B0E]">
                        {formatINR(selectedMatch.estimate.estimatedTotal)}
                      </span>
                    </div>
                    <div className="pt-2 border-t border-black/[0.08] flex items-center justify-between">
                      <span className="font-semibold text-[#0B0908]">Payment Mode</span>
                      <span className="font-semibold text-emerald-700">
                        Pay at Pickup (Cash / UPI / Card)
                      </span>
                    </div>
                  </div>
                </div>

                {/* Compact Scrollable Rental Terms & Cancellation Policy Box */}
                <div className="bg-white border border-black/[0.08] rounded-2xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#0B0908]">
                      <FileText className="w-4 h-4 text-[#E86614] shrink-0" aria-hidden="true" />
                      <span>Terms &amp; Cancellation Policy</span>
                    </div>
                    <span className="text-[10px] font-medium text-[#766D66] whitespace-nowrap">
                      Scroll to read
                    </span>
                  </div>

                  <div
                    tabIndex={0}
                    role="region"
                    aria-label="GUNA Rent A Car Terms and Cancellation Policy"
                    className="max-h-40 overflow-y-auto pr-2 space-y-3 rounded-xl bg-[#FAF8F5] border border-black/[0.06] p-3.5 text-xs text-[#4A433E] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[#E86614]/30"
                  >
                    <ul className="space-y-2">
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#E86614] shrink-0" aria-hidden="true" />
                        <span>
                          <strong className="text-[#0B0908]">Distance &amp; Tolls:</strong> Daily rentals cover 24 hrs / 300 km (Half Day: 12 hrs / 100 km). Extra km billed at ₹{selectedMatch.vehicle.excessKmRate}/km for this vehicle (₹6–₹8/km by model). FASTag tolls are settled at return.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#E86614] shrink-0" aria-hidden="true" />
                        <span>
                          <strong className="text-[#0B0908]">Full-to-Full Fuel Policy:</strong> Provided with a full tank at pickup and must be returned with a full tank at drop-off.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#E86614] shrink-0" aria-hidden="true" />
                        <span>
                          <strong className="text-[#0B0908]">Original Documents &amp; Deposit:</strong> Original Driving Licence &amp; Original Aadhaar Card (foreign nationals: valid IDP + original Passport), plus Original Ration Card OR Original Passport, and an offline refundable deposit of <strong className="text-[#0B0908]">₹10,000</strong> or a <strong className="text-[#0B0908]">two-wheeler with original RC</strong>.
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#E86614] shrink-0" aria-hidden="true" />
                        <span>
                          <strong className="text-[#0B0908]">Pay at Pickup &amp; Cancellation:</strong> Pay directly at the pickup hub via Cash, UPI, or Card. Cancellations <strong className="text-[#0B0908]">&gt; 24 hrs prior</strong>: ₹500 fee; <strong className="text-[#0B0908]">within 24 hrs</strong>: ₹1,000 fee. No refund after vehicle pickup. Notify us via WhatsApp or phone (95976 83160).
                        </span>
                      </li>
                    </ul>

                    <div className="pt-2.5 border-t border-black/[0.08] space-y-2">
                      <div className="flex items-center gap-1.5 font-bold text-[#0B0908]">
                        <Tag className="w-3.5 h-3.5 text-[#E86614] shrink-0" aria-hidden="true" />
                        <span>Vehicle Offers &amp; Discounts</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {RENTAL_OFFERS.map((offer) => (
                          <div
                            key={offer.title}
                            className="rounded-lg bg-white border border-black/[0.07] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="font-medium text-[#1C1714]">{offer.title}</span>
                            <span className="font-mono font-bold text-[#D95B0E] shrink-0">
                              {offer.badge}
                            </span>
                          </div>
                        ))}
                      </div>
                      <p className="text-[10.5px] text-[#766D66]">{RENTAL_OFFERS_NOTE}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-0.5 text-[11px] font-semibold">
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#D95B0E] hover:underline"
                    >
                      <span>View Full Terms &amp; Conditions</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                    <a
                      href="/refund-policy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#D95B0E] hover:underline"
                    >
                      <span>View Refund &amp; Cancellation Policy</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>
                </div>

                {/* Mandatory Unchecked Acceptance Checkbox */}
                <label
                  htmlFor="accept-rental-terms"
                  className={`min-h-[48px] flex items-start gap-3 rounded-2xl p-3.5 border cursor-pointer transition-colors ${
                    termsAccepted
                      ? 'bg-emerald-50/75 border-emerald-500/45'
                      : 'bg-[#FFF9F4] border-[#F26B1D]/35 hover:border-[#F26B1D]/60'
                  }`}
                >
                  <input
                    id="accept-rental-terms"
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => {
                      setTermsAccepted(e.target.checked);
                      if (e.target.checked) setBookingError(null);
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-black/30 accent-[#E86614] shrink-0 cursor-pointer"
                  />
                  <span className="text-xs sm:text-sm font-medium text-[#0B0908] leading-snug select-none">
                    I have read and accept the GUNA Rent A Car Terms &amp; Cancellation Policy
                  </span>
                </label>

                {!selectedMatch.dateStatus.canBookForDates && (
                  <div
                    role="alert"
                    className={`w-full flex items-start gap-2 text-xs rounded-2xl px-3.5 py-2.5 border ${
                      selectedMatch.dateStatus.isDateBookedOut
                        ? 'text-red-900 bg-red-50 border-red-300/80'
                        : 'text-amber-900 bg-amber-50 border-amber-300/80'
                    }`}
                  >
                    <AlertCircle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        selectedMatch.dateStatus.isDateBookedOut ? 'text-red-700' : 'text-amber-700'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{selectedMatch.dateStatus.dateDetailText}</span>
                  </div>
                )}

                {bookingError && (
                  <p
                    role="alert"
                    className="w-full text-xs font-medium text-amber-900 bg-amber-50 border border-amber-300/80 rounded-xl px-3.5 py-2.5"
                  >
                    {bookingError}
                  </p>
                )}

                {/* Step 3 Action Controls (Disabled until checkbox is ticked and dates are available) */}
                <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setBookingError(null);
                      setBookingStep(1);
                    }}
                    className="btn-light-pill w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold whitespace-nowrap cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4 text-[#E86614]" aria-hidden="true" />
                    <span>Back</span>
                  </button>

                  <div className="flex flex-col sm:items-end gap-2.5 flex-1">
                    <motion.button
                      whileHover={
                        termsAccepted && selectedMatch.dateStatus.canBookForDates
                          ? { y: -1 }
                          : undefined
                      }
                      whileTap={
                        termsAccepted && selectedMatch.dateStatus.canBookForDates
                          ? { scale: 0.985 }
                          : undefined
                      }
                      type="button"
                      disabled={
                        !termsAccepted || submitting || !selectedMatch.dateStatus.canBookForDates
                      }
                      onClick={() => void handleConfirmPayAtPickup(selectedMatch.vehicle)}
                      className="btn-amber-pill w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>
                        {!selectedMatch.dateStatus.canBookForDates
                          ? 'Booked for Selected Dates'
                          : submitting
                            ? 'Confirming Booking...'
                            : 'Confirm Booking (Pay at Pickup)'}
                      </span>
                    </motion.button>

                    {!termsAccepted && selectedMatch.dateStatus.canBookForDates && (
                      <p className="text-[11px] font-medium text-[#D95B0E] text-center sm:text-right">
                        Tick the Terms &amp; Cancellation Policy checkbox above to confirm your booking.
                      </p>
                    )}

                    <p className="flex items-center justify-center sm:justify-end gap-1.5 text-[11px] text-[#5A524C]">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                      <span>Zero online fees · Pay Cash, UPI, or Card directly at vehicle pickup</span>
                    </p>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`results-${committedCriteria.rentPackage}-${committedCriteria.seater}-${committedCriteria.pickupDateTime}-${committedCriteria.dropoffDateTime}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.4, ease: CHOREO_EASE }}
              >
                {/* Search Summary Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-8 border-b border-black/[0.08]">
                  <div>
                    <p className="text-xs font-semibold text-[#D95B0E]">
                      {matchedResults.length} Vehicle
                      {matchedResults.length === 1 ? '' : 's'} Matched
                    </p>
                    <p className="mt-1 text-sm text-[#4A433E]">
                      {RENT_PACKAGE_META[committedCriteria.rentPackage].label} Package ·{' '}
                      {committedCriteria.seater === 'all'
                        ? '5 & 7 Seaters'
                        : `${committedCriteria.seater} Seater`}{' '}
                      · {committedCriteria.pickupLocation}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetSearch}
                    className="btn-light-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold whitespace-nowrap self-start sm:self-auto cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-[#E86614]" aria-hidden="true" />
                    <span>Show All Cars</span>
                  </button>
                </div>

                {matchedResults.length === 0 ? (
                  <div className="py-12 text-center light-bento rounded-3xl">
                    <p className="text-sm text-[#5A524C]">
                      No published vehicles matched your current seater selection. Try switching to{' '}
                      <strong className="text-[#0B0908]">All Seaters</strong> and searching again.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                      {matchedResults.map(({ vehicle, estimate, availability, dateStatus }, index) => {
                        const isSelected = selectedMatch?.vehicle.id === vehicle.id;
                        const seatingLabel =
                          vehicle.seatingCapacity > 0
                            ? `${vehicle.seatingCapacity} Seater`
                            : '5 Seater (Confirmed on Call)';
                        const specDetails = [
                          `Mileage ${vehicle.mileageMinKmpl}–${vehicle.mileageMaxKmpl} km/L`,
                          `${estimate.includedKm.toLocaleString('en-IN')} kms included`,
                          `After 300 kms: ₹${vehicle.excessKmRate}/km`,
                        ];

                        return (
                          <motion.article
                            key={vehicle.id}
                            initial={{ opacity: 0, y: 18, scale: 0.985 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{
                              duration: 0.45,
                              delay: Math.min(index * 0.06, 0.24),
                              ease: CHOREO_EASE,
                            }}
                            className={`group flex flex-col rounded-3xl overflow-hidden hover-lift-desktop ${
                              isSelected ? 'light-bento-featured' : 'light-bento'
                            } ${dateStatus.isDateBookedOut ? 'opacity-90' : ''}`}
                          >
                            {/* Multi-Image Car Photo Gallery */}
                            <div className="relative aspect-[16/10] sm:aspect-[4/3] w-full overflow-hidden bg-[#120E0B] border-b border-black/[0.06]">
                              <FleetCardImage vehicle={vehicle} />
                              <div
                                aria-hidden="true"
                                className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/45 to-transparent pointer-events-none"
                              />
                              <span
                                className={`absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-full backdrop-blur-md border ${
                                  dateStatus.isDateBookedOut || availability.status === 'unavailable'
                                    ? 'bg-red-950/90 text-red-200 border-red-400/45'
                                    : availability.status === 'available_after' &&
                                        !availability.canPayOnlineNow
                                      ? 'bg-amber-950/85 text-amber-200 border-amber-400/40'
                                      : 'bg-emerald-950/85 text-emerald-200 border-emerald-400/40'
                                }`}
                              >
                                <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>{dateStatus.dateBadgeText}</span>
                              </span>
                            </div>

                            <div className="p-4 sm:p-6 flex-1 flex flex-col">
                              <div className="flex items-start justify-between gap-3 sm:gap-4">
                                <div className="min-w-0">
                                  <p className="text-xs text-[#766D66] mb-1">
                                    {vehicle.category} · {seatingLabel}
                                  </p>
                                  <h3 className="text-base sm:text-lg font-bold text-[#0B0908] tracking-tight">
                                    {vehicle.make} {vehicle.model}
                                  </h3>
                                </div>
                                <div className="text-right shrink-0 rounded-xl bg-[#FFF6EE] sm:bg-transparent px-2.5 py-1 sm:p-0 border border-[#F26B1D]/20 sm:border-0">
                                  <p className="font-mono tabular-nums text-lg sm:text-xl font-bold text-[#D95B0E]">
                                    {formatINR(estimate.estimatedTotal)}
                                  </p>
                                  <p className="text-[10.5px] sm:text-[11px] text-[#766D66] mt-0.5">
                                    {estimate.packageSummary}
                                  </p>
                                </div>
                              </div>

                              <div className="mt-3.5 sm:mt-4 pt-3.5 sm:pt-4 border-t border-black/[0.08] grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-2 sm:gap-y-1 text-[11px] sm:text-xs text-[#4A433E] tabular-nums">
                                {specDetails.map((detail, idx) => (
                                  <React.Fragment key={detail}>
                                    {idx > 0 && (
                                      <span aria-hidden="true" className="hidden sm:inline text-[#C2B8B0]">
                                        ·
                                      </span>
                                    )}
                                    <span className="rounded-lg bg-[#F5F2EE] sm:bg-transparent px-2 py-1 sm:p-0 text-center sm:text-left truncate">
                                      {detail}
                                    </span>
                                  </React.Fragment>
                                ))}
                              </div>

                              <p
                                className={`mt-2.5 text-xs leading-relaxed font-medium ${
                                  dateStatus.isDateBookedOut
                                    ? 'text-red-700'
                                    : dateStatus.canBookForDates
                                      ? 'text-emerald-700'
                                      : 'text-amber-700'
                                }`}
                              >
                                {dateStatus.dateDetailText}
                              </p>

                              <p className="mt-2.5 text-xs sm:text-sm text-[#5A524C] leading-relaxed flex-1">
                                {vehicle.notes}
                              </p>

                              <div className="mt-5 sm:mt-6 pt-3.5 sm:pt-4 border-t border-black/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                                <span className="text-xs text-[#766D66] tabular-nums truncate text-center sm:text-left">
                                  Base {formatINR(vehicle.ratePer24Hours)}/24h
                                </span>
                                <button
                                  type="button"
                                  disabled={!dateStatus.canBookForDates}
                                  onClick={() => handleStartBooking(vehicle)}
                                  className={`w-full sm:w-auto min-h-[44px] sm:min-h-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                                    !dateStatus.canBookForDates
                                      ? 'rounded-full bg-red-50 text-red-700 border border-red-200 cursor-not-allowed opacity-85'
                                      : 'btn-amber-pill cursor-pointer'
                                  }`}
                                >
                                  {!dateStatus.canBookForDates ? (
                                    <span>
                                      {dateStatus.isDateBookedOut
                                        ? 'Booked for Dates'
                                        : availability.status === 'unavailable'
                                          ? 'Unavailable'
                                          : 'Adjust Time'}
                                    </span>
                                  ) : isSelected && currentUser ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Selected</span>
                                    </>
                                  ) : (
                                    <>
                                      <span>Book Now</span>
                                      <ArrowRight
                                        className="w-3.5 h-3.5 text-white"
                                        aria-hidden="true"
                                      />
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          </motion.article>
                        );
                      })}
                    </div>

                    {/* Inline Selected Car Pay at Pickup Summary Bar */}
                    {selectedMatch && (
                      <motion.div
                        ref={confirmBarRef}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.38, ease: CHOREO_EASE }}
                        className="mt-8 light-bento-featured rounded-3xl p-6 sm:p-8 space-y-5"
                      >
                        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
                          {/* Left: Selected Vehicle + Transparent Pay at Pickup Fare Summary */}
                          <div className="space-y-3 flex-1">
                            <div>
                              <p className="text-xs font-semibold text-[#D95B0E]">
                                Booking Summary · Pay at Pickup (Zero Online Fees)
                              </p>
                              <h3 className="text-xl font-bold text-[#0B0908] mt-0.5">
                                {selectedMatch.vehicle.make} {selectedMatch.vehicle.model}{' '}
                                <span className="text-sm font-medium text-[#766D66]">
                                  ({selectedMatch.estimate.packageSummary})
                                </span>
                              </h3>
                              <p className="text-xs text-[#5A524C] tabular-nums mt-1">
                                Includes {selectedMatch.estimate.includedKm.toLocaleString('en-IN')}{' '}
                                kms · After{' '}
                                {selectedMatch.estimate.rentPackage === 'half_day' ? '100' : '300'}{' '}
                                kms: ₹{selectedMatch.vehicle.excessKmRate}/km · FASTag settled on
                                return
                              </p>
                            </div>

                            <div className="bg-[#FAF8F5] border border-black/[0.08] rounded-2xl p-4 max-w-md space-y-2 text-xs sm:text-sm tabular-nums">
                              <div className="flex items-center justify-between text-[#4A433E]">
                                <span>Estimated Rental Fare</span>
                                <span className="font-mono text-lg sm:text-xl font-bold text-[#D95B0E]">
                                  {formatINR(selectedMatch.estimate.estimatedTotal)}
                                </span>
                              </div>
                              <div className="pt-2 border-t border-black/[0.08] flex items-center justify-between">
                                <span className="font-semibold text-[#0B0908]">Payment Mode</span>
                                <span className="font-semibold text-emerald-700">
                                  Pay at Pickup (Cash / UPI / Card)
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Right: Continue to Step 2 Terms & Conditions CTA */}
                          <div className="flex flex-col items-stretch sm:items-end justify-center gap-3 lg:w-80 shrink-0">
                            {!selectedMatch.dateStatus.canBookForDates && (
                              <div
                                role="alert"
                                className={`w-full flex items-start gap-2 text-xs rounded-2xl px-3.5 py-2.5 border ${
                                  selectedMatch.dateStatus.isDateBookedOut
                                    ? 'text-red-900 bg-red-50 border-red-300/80'
                                    : 'text-amber-900 bg-amber-50 border-amber-300/80'
                                }`}
                              >
                                <AlertCircle
                                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                                    selectedMatch.dateStatus.isDateBookedOut
                                      ? 'text-red-700'
                                      : 'text-amber-700'
                                  }`}
                                  aria-hidden="true"
                                />
                                <span>{selectedMatch.dateStatus.dateDetailText}</span>
                              </div>
                            )}

                            {bookingError && (
                              <p
                                role="alert"
                                className="w-full text-xs font-medium text-amber-900 bg-amber-50 border border-amber-300/80 rounded-xl px-3 py-2"
                              >
                                {bookingError}
                              </p>
                            )}

                            <motion.button
                              whileHover={
                                selectedMatch.dateStatus.canBookForDates ? { y: -1 } : undefined
                              }
                              whileTap={
                                selectedMatch.dateStatus.canBookForDates ? { scale: 0.985 } : undefined
                              }
                              type="button"
                              disabled={!selectedMatch.dateStatus.canBookForDates}
                              onClick={handleProceedToTerms}
                              className="btn-amber-pill w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                            >
                              {!selectedMatch.dateStatus.canBookForDates ? (
                                <span>
                                  {selectedMatch.dateStatus.isDateBookedOut
                                    ? 'Booked for Selected Dates'
                                    : 'Select Another Date / Car'}
                                </span>
                              ) : currentUser ? (
                                <>
                                  <span>Continue to Terms &amp; Conditions</span>
                                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                                </>
                              ) : (
                                <>
                                  <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                                  <span>Sign In to Continue Booking</span>
                                </>
                              )}
                            </motion.button>

                            <p className="w-full flex items-center justify-center sm:justify-end gap-1.5 text-[11px] text-[#5A524C]">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                              <span>
                                {currentUser
                                  ? 'Next: Review rental terms & confirm Pay at Pickup booking'
                                  : 'Quick Google or Email sign-in required before confirming booking'}
                              </span>
                            </p>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
