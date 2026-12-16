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
  CreditCard,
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
  PaymentGatewayConfig,
  RentPackage,
  SeaterFilter,
  VehicleDateAvailability,
  VehicleRecord,
} from '../types/rental';
import {
  calculatePaymentBreakdown,
  calculateRentalEstimate,
  DEFAULT_RAZORPAY_FEE_PERCENT,
  ENQUIRY_PHONE_REGEX,
  evaluateVehicleAvailability,
  formatINR,
  getDefaultDateTimeRange,
  getFallbackStudioPhotoForVehicle,
  getGalleryPhotosForVehicle,
  matchesSeaterFilter,
  RENT_PACKAGE_META,
  sanitizeText,
} from '../utils/rental';
import { VehicleEditorialVisual } from './GunaBrandMark';
import { CHOREO_EASE, MaskedReveal, SCROLL_VIEWPORT } from './ScrollReveal';

interface RazorpayHandlerResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: { color?: string };
  modal?: { ondismiss?: () => void };
  handler: (response: RazorpayHandlerResponse) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => {
      open: () => void;
    };
  }
}

function loadRazorpayCheckoutScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

function formatWhatsAppReceiptDateTime(dateTimeStr: string): string {
  const parsed = Date.parse(dateTimeStr);
  if (Number.isNaN(parsed)) {
    return dateTimeStr.replace('T', ' at ');
  }
  const d = new Date(parsed);
  const datePart = d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart} at ${timePart}`;
}

function buildCustomerWhatsAppReceiptUrl(receipt: {
  referenceCode: string;
  customerName: string;
  vehicleLabel: string;
  rentAmount: number;
  totalPaidAmount?: number;
  razorpayPaymentId?: string;
  paidOnline: boolean;
  pickupLocation: string;
  pickupDateTime: string;
  dropoffDateTime: string;
}): string {
  const paymentSummary = receipt.paidOnline
    ? `${formatINR(receipt.totalPaidAmount ?? receipt.rentAmount)} · PAID${
        receipt.razorpayPaymentId ? ` (Razorpay ID: ${receipt.razorpayPaymentId})` : ''
      }`
    : `${formatINR(receipt.rentAmount)} · PENDING`;

  const lines = [
    '*GUNA RENT A CAR — BOOKING RECEIPT*',
    '━━━━━━━━━━━━━━━━━━━━',
    '',
    `Hello *${receipt.customerName || 'Customer'}*, thank you for booking with us!`,
    '',
    `*Booking Ref:* ${receipt.referenceCode}`,
    `*Vehicle:* ${receipt.vehicleLabel}`,
    `*Pickup:* ${formatWhatsAppReceiptDateTime(receipt.pickupDateTime)}`,
    `*Return:* ${formatWhatsAppReceiptDateTime(receipt.dropoffDateTime)}`,
    `*Hub:* ${receipt.pickupLocation}`,
    '',
    '*PAYMENT & DEPOSIT*',
    `• *Rental Fare / Paid:* ${paymentSummary}`,
    '• *Security Deposit:* ₹10,000 Refundable OR Two-Wheeler with Original RC (offline at pickup)',
    '',
    '*MANDATORY DOCUMENTS (NO CHEQUE LEAF)*',
    '• Original Driving Licence + Original Aadhaar Card',
    '• Original Ration Card OR Original Passport',
    '',
    '*FUEL POLICY*',
    '• Full-to-Full (Provided full tank, return full tank)',
    '',
    '━━━━━━━━━━━━━━━━━━━━',
    '*24/7 Support:* 95976 83160 / 98424 07150',
  ];

  return `https://wa.me/919597683160?text=${encodeURIComponent(lines.join('\n'))}`;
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
  onSignOut: () => Promise<void>;
  autoSearchSignal?: number;
  isStandalonePage?: boolean;
}

const PACKAGE_OPTIONS: RentPackage[] = ['hourly', 'daily', 'weekly', 'monthly'];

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

      {/* Multi-Image Gallery Controls (only shown when vehicle has 2+ photos) */}
      {totalPhotos > 1 && (
        <>
          {/* Photo Counter Badge (Top Right) */}
          <span
            aria-live="polite"
            className="absolute top-3 right-3 z-20 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-[11px] font-mono font-semibold text-[#FAF7F2] tabular-nums pointer-events-none"
          >
            <Images className="w-3 h-3 text-[#FF8A2B]" aria-hidden="true" />
            <span>
              {safeIndex + 1} / {totalPhotos}
            </span>
          </span>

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
  onSignOut,
  autoSearchSignal = 0,
  isStandalonePage = false,
}: FleetSectionProps) {
  const [hasSearched, setHasSearched] = useState(false);
  const [committedCriteria, setCommittedCriteria] = useState<CarSearchCriteria | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Customer details inside the same single unified column
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [notes, setNotes] = useState('');

  // Razorpay payment config & state
  const [paymentConfig, setPaymentConfig] = useState<PaymentGatewayConfig>({
    configured: false,
    keyId: null,
    feePercent: DEFAULT_RAZORPAY_FEE_PERCENT,
    mode: 'unconfigured',
  });
  const [payingOnline, setPayingOnline] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bookingStep, setBookingStep] = useState<1 | 2 | 3>(1);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<{
    referenceCode: string;
    customerName: string;
    vehicleLabel: string;
    packageSummary: string;
    rentAmount: number;
    platformFeeAmount: number;
    totalPaidAmount?: number;
    razorpayPaymentId?: string;
    paidOnline: boolean;
    includedKm: number;
    pickupLocation: string;
    pickupDateTime: string;
    dropoffDateTime: string;
  } | null>(null);

  const [dateAvailabilityMap, setDateAvailabilityMap] = useState<
    Record<string, VehicleDateAvailability>
  >({});
  const [checkingDateAvailability, setCheckingDateAvailability] = useState(false);

  const hasManualSelectionRef = useRef(false);
  const pendingSearchAfterAuthRef = useRef(false);
  const lastAutoSearchSignalRef = useRef(0);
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

  useEffect(() => {
    let active = true;
    void fetch(apiUrl('/api/payments/config'))
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PaymentGatewayConfig | null) => {
        if (active && data && typeof data.feePercent === 'number') {
          setPaymentConfig(data);
        }
      })
      .catch(() => {
        // Keep safe defaults
      });
    return () => {
      active = false;
    };
  }, []);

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
    if (!currentUser) {
      if (hasSearched) {
        setHasSearched(false);
        setCommittedCriteria(null);
        setBookingStep(1);
        setTermsAccepted(false);
      }
      return;
    }

    const shouldRunPending = pendingSearchAfterAuthRef.current;
    const shouldRunSignal = autoSearchSignal > lastAutoSearchSignalRef.current;
    if (!shouldRunPending && !shouldRunSignal) return;

    pendingSearchAfterAuthRef.current = false;
    lastAutoSearchSignalRef.current = autoSearchSignal;
    hasManualSelectionRef.current = false;
    setSearchError(null);
    setBookingError(null);
    setSubmittedRef(null);
    commitSearchResults(searchCriteria);
  });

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

    if (!currentUser) {
      pendingSearchAfterAuthRef.current = true;
      onOpenAuthModal('Sign in to search and view available cars.');
      return;
    }

    commitSearchResults(searchCriteria);
  }

  function handleResetSearch() {
    hasManualSelectionRef.current = false;
    pendingSearchAfterAuthRef.current = false;
    setDateAvailabilityMap({});
    setHasSearched(false);
    setCommittedCriteria(null);
    setBookingStep(1);
    setTermsAccepted(false);
    setSearchError(null);
    setBookingError(null);
    setSubmittedRef(null);
  }

  const matchedResults = useMemo(() => {
    if (!currentUser || !hasSearched || !committedCriteria) return [];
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
        const isDateBookedOut =
          availability.canPayOnlineNow &&
          Boolean(dateAvail) &&
          (!dateAvail.isAvailable || dateAvail.remainingUnits <= 0);
        const canBookForDates = availability.canPayOnlineNow && !isDateBookedOut;
        const dateBadgeText = !availability.canPayOnlineNow
          ? availability.badgeText
          : isDateBookedOut
            ? 'Booked for Selected Dates'
            : checkingDateAvailability && !dateAvail
              ? 'Checking dates...'
              : `${remainingUnits} ${remainingUnits === 1 ? 'Unit' : 'Units'} Available for Selected Dates`;
        const dateDetailText = isDateBookedOut
          ? `All ${totalUnits === 1 ? 'units' : `${totalUnits} units`} of ${vehicle.make} ${vehicle.model} are already booked during your selected dates. Choose different dates or select another available car.`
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
  }, [vehicles, hasSearched, committedCriteria, dateAvailabilityMap, checkingDateAvailability]);

  const selectedMatch = useMemo(() => {
    if (matchedResults.length === 0) return null;
    return (
      matchedResults.find((m) => m.vehicle.id === selectedVehicleId) ?? matchedResults[0]
    );
  }, [matchedResults, selectedVehicleId]);

  const selectedFeeBreakdown = useMemo(() => {
    if (!selectedMatch) return null;
    return calculatePaymentBreakdown(
      selectedMatch.estimate.estimatedTotal,
      paymentConfig.feePercent,
    );
  }, [selectedMatch, paymentConfig.feePercent]);

  function handleChooseVehicle(vehicleId: string) {
    hasManualSelectionRef.current = true;
    onVehicleChange(vehicleId);
    setBookingError(null);
    setTermsAccepted(false);
    requestAnimationFrame(() => {
      confirmBarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  function handleProceedToTerms() {
    setBookingError(null);
    if (!currentUser) {
      onOpenAuthModal(
        'Sign in or create a customer account to review Terms & Conditions and complete your booking.',
      );
      return;
    }

    const activeCriteria = committedCriteria ?? searchCriteria;
    const chosenVehicle = selectedMatch?.vehicle;
    if (!chosenVehicle) {
      setBookingError('Please search and select a car first.');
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

  async function handlePayWithRazorpay(targetVehicle?: VehicleRecord) {
    setBookingError(null);
    if (!currentUser) {
      onOpenAuthModal('Please sign in to proceed with Razorpay online payment.');
      return;
    }
    if (!termsAccepted) {
      setBookingError(
        'Please tick the checkbox to accept the GUNA Rent A Car Terms & Conditions and Cancellation Policy before proceeding.',
      );
      return;
    }
    const activeCriteria = committedCriteria ?? searchCriteria;
    const chosenVehicle = targetVehicle ?? selectedMatch?.vehicle;
    if (!chosenVehicle) {
      setBookingError('Please search and select a car first.');
      return;
    }

    const avail = evaluateVehicleAvailability(chosenVehicle, activeCriteria.pickupDateTime);
    if (!avail.canPayOnlineNow) {
      setBookingError(avail.detailText);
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

    setPayingOnline(true);
    try {
      const sdkReady = await loadRazorpayCheckoutScript();
      if (!sdkReady || !window.Razorpay) {
        setBookingError(
          'Could not load Razorpay Checkout right now. Please check your connection or submit a free enquiry.',
        );
        setPayingOnline(false);
        return;
      }

      const orderRes = await fetch(apiUrl('/api/payments/create-order'), {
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
        }),
      });

      const orderData = (await orderRes.json().catch(() => ({}))) as {
        error?: string;
        keyId?: string;
        orderId?: string;
        amountPaise?: number;
        currency?: string;
        referenceCode?: string;
        vehicleLabel?: string;
        packageSummary?: string;
        includedKm?: number;
        breakdown?: {
          rentAmount: number;
          platformFeeAmount: number;
          totalPayable: number;
        };
      };

      if (!orderRes.ok || !orderData.orderId || !orderData.keyId || !orderData.amountPaise) {
        if (orderRes.status === 409) {
          void refreshDateAvailability(
            activeCriteria.pickupDateTime,
            activeCriteria.dropoffDateTime,
          );
        }
        setBookingError(
          orderData.error || 'Unable to start Razorpay checkout. You can submit an enquiry below.',
        );
        setPayingOnline(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amountPaise,
        currency: orderData.currency || 'INR',
        name: 'GUNA Self Drive — Trichy',
        description: `${orderData.vehicleLabel} · ${orderData.packageSummary}`,
        order_id: orderData.orderId,
        prefill: {
          name: check.cleanName,
          email: check.cleanEmail || undefined,
          contact: check.cleanPhone,
        },
        notes: {
          referenceCode: orderData.referenceCode || '',
          vehicle: orderData.vehicleLabel || '',
        },
        theme: { color: '#E8761A' },
        modal: {
          ondismiss: () => {
            setPayingOnline(false);
          },
        },
        handler: (rzpResponse: RazorpayHandlerResponse) => {
          void (async () => {
            try {
              const verifyRes = await fetch(apiUrl('/api/payments/verify'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(rzpResponse),
              });
              const verifyData = (await verifyRes.json().catch(() => ({}))) as {
                verified?: boolean;
                error?: string;
                referenceCode?: string;
                vehicleLabel?: string;
                packageSummary?: string;
                includedKm?: number;
                rentAmount?: number;
                platformFeeAmount?: number;
                totalPaidAmount?: number;
                razorpayPaymentId?: string;
              };

              if (!verifyRes.ok || !verifyData.verified) {
                setBookingError(
                  verifyData.error ||
                    'Payment verification failed. Please contact Vijay at 95976 83160 with your Razorpay Payment ID.',
                );
                return;
              }

              setSubmittedRef({
                referenceCode: verifyData.referenceCode || orderData.referenceCode || '',
                customerName: check.cleanName,
                vehicleLabel: verifyData.vehicleLabel || orderData.vehicleLabel || '',
                packageSummary: verifyData.packageSummary || orderData.packageSummary || '',
                rentAmount: verifyData.rentAmount ?? orderData.breakdown?.rentAmount ?? 0,
                platformFeeAmount:
                  verifyData.platformFeeAmount ?? orderData.breakdown?.platformFeeAmount ?? 0,
                totalPaidAmount:
                  verifyData.totalPaidAmount ?? orderData.breakdown?.totalPayable ?? 0,
                razorpayPaymentId:
                  verifyData.razorpayPaymentId || rzpResponse.razorpay_payment_id,
                paidOnline: true,
                includedKm: verifyData.includedKm ?? orderData.includedKm ?? 300,
                pickupLocation: activeCriteria.pickupLocation,
                pickupDateTime: activeCriteria.pickupDateTime,
                dropoffDateTime: activeCriteria.dropoffDateTime,
              });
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
                'Network error while confirming payment. Share your Razorpay receipt with Vijay at 95976 83160.',
              );
            } finally {
              setPayingOnline(false);
            }
          })();
        },
      });

      rzp.open();
    } catch {
      setBookingError('Could not launch Razorpay Checkout. Please try again or call 95976 83160.');
      setPayingOnline(false);
    }
  }

  async function handleConfirmEnquiryOnly(targetVehicle?: VehicleRecord) {
    setBookingError(null);
    if (!currentUser) {
      onOpenAuthModal('Please sign in to confirm your booking enquiry.');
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
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        referenceCode?: string;
        vehicleLabel?: string;
        packageSummary?: string;
        rentAmount?: number;
        platformFeeAmount?: number;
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
            'Could not submit your enquiry right now. Please try again or call 95976 83160 directly.',
        );
        return;
      }

      setSubmittedRef({
        referenceCode: data.referenceCode,
        customerName: check.cleanName,
        vehicleLabel: data.vehicleLabel || `${chosenVehicle.make} ${chosenVehicle.model}`,
        packageSummary: data.packageSummary || estimate.packageSummary,
        rentAmount: data.rentAmount ?? estimate.estimatedTotal,
        platformFeeAmount:
          data.platformFeeAmount ??
          calculatePaymentBreakdown(estimate.estimatedTotal, paymentConfig.feePercent)
            .platformFeeAmount,
        paidOnline: false,
        includedKm: data.includedKm ?? estimate.includedKm,
        pickupLocation: activeCriteria.pickupLocation,
        pickupDateTime: activeCriteria.pickupDateTime,
        dropoffDateTime: activeCriteria.dropoffDateTime,
      });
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
        'Could not submit your enquiry right now. Please try again or call 95976 83160 directly.',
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
            below to see live car availability, real photos, and instant Razorpay checkout.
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
                    className={`px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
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
                    className={`px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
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
              className="light-input w-full h-12 px-4 text-sm rounded-xl"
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
              className="light-input w-full h-12 px-4 text-sm rounded-xl tabular-nums"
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
              className="light-input w-full h-12 px-4 text-sm rounded-xl tabular-nums"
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
                  Browse &amp; search cars freely. <strong className="text-[#0B0908]">Sign in</strong> to auto-fill your details and complete your booking.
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

        {/* Results Gate: NO car photos shown until customer signs in and submits search */}
        <div ref={resultsSectionRef} className="mt-12 scroll-mt-24">
          {/* Clean 3-Step Booking Progress Bar */}
          {((Boolean(currentUser) && hasSearched) || submittedRef) && (
            <nav
              aria-label="Booking progress"
              className="max-w-3xl mx-auto mb-8 light-bento rounded-2xl px-4 py-3.5 sm:px-6"
            >
              <ol className="grid grid-cols-3 gap-2 sm:gap-4">
                {[
                  { num: 1 as const, label: 'Select Car & Details' },
                  { num: 2 as const, label: 'Terms & Conditions' },
                  {
                    num: 3 as const,
                    label: paymentConfig.configured ? 'Payment & Confirm' : 'Confirm Booking',
                  },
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
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
                  <div className="flex items-start gap-4">
                    <CheckCircle2
                      className="w-7 h-7 text-emerald-600 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-xs font-semibold text-emerald-700">
                        {submittedRef.paidOnline
                          ? `Payment Verified & Booking Confirmed · ${submittedRef.referenceCode}`
                          : `Enquiry Recorded · Reference ${submittedRef.referenceCode}`}
                      </p>
                      <h3 className="text-xl font-bold text-[#0B0908] mt-1">
                        {submittedRef.paidOnline
                          ? 'Your Razorpay payment is confirmed!'
                          : 'Thank you — your booking enquiry has been saved'}
                      </h3>
                      <p className="text-sm text-[#4A433E] mt-2 max-w-xl leading-relaxed">
                        {submittedRef.paidOnline ? (
                          <>
                            Paid{' '}
                            <strong className="text-[#D95B0E]">
                              {formatINR(submittedRef.totalPaidAmount ?? submittedRef.rentAmount)}
                            </strong>{' '}
                            for <strong className="text-[#0B0908]">{submittedRef.vehicleLabel}</strong>{' '}
                            ({submittedRef.packageSummary}, {submittedRef.includedKm.toLocaleString('en-IN')}{' '}
                            kms included). Rental fare{' '}
                            <strong className="text-[#0B0908]">
                              {formatINR(submittedRef.rentAmount)}
                            </strong>{' '}
                            + online payment fee {formatINR(submittedRef.platformFeeAmount)}.
                          </>
                        ) : (
                          <>
                            Our team at GUNA Trichy will confirm vehicle availability and share
                            final pre-booking payment steps for the{' '}
                            <strong className="text-[#0B0908]">{submittedRef.vehicleLabel}</strong> (
                            {submittedRef.packageSummary}, rental fare{' '}
                            <strong className="text-[#D95B0E]">
                              {formatINR(submittedRef.rentAmount)}
                            </strong>{' '}
                            including {submittedRef.includedKm.toLocaleString('en-IN')} kms).
                          </>
                        )}
                      </p>
                      {submittedRef.razorpayPaymentId && (
                        <p className="mt-2 font-mono text-xs text-emerald-700">
                          Razorpay Payment ID: {submittedRef.razorpayPaymentId}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap sm:flex-col gap-3 shrink-0">
                    <a
                      href={buildCustomerWhatsAppReceiptUrl(submittedRef)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold shadow-sm transition-colors whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Share / Save Confirmation on WhatsApp</span>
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
                  car availability updated daily by our manager and pay securely via Razorpay.
                </p>

                <div className="mt-8 pt-6 border-t border-black/[0.08] grid grid-cols-2 sm:grid-cols-4 gap-5 text-left">
                  <div>
                    <p className="text-xs font-semibold text-[#D95B0E]">Hourly</p>
                    <p className="mt-1 text-xs sm:text-sm text-[#4A433E]">Flexible · Min 4 hrs</p>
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
            ) : bookingStep === 2 && selectedMatch && selectedFeeBreakdown && committedCriteria ? (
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
                        {committedCriteria.pickupLocation} · {selectedMatch.estimate.includedKm.toLocaleString('en-IN')} kms included · After 300 kms: ₹{selectedMatch.vehicle.excessKmRate}/km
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
                      <span>Rental Package Fare (Manager Account)</span>
                      <span className="font-mono font-semibold text-[#0B0908]">
                        {formatINR(selectedFeeBreakdown.rentAmount)}
                      </span>
                    </div>
                    {paymentConfig.configured ? (
                      <>
                        <div className="flex items-center justify-between text-[#5A524C]">
                          <span>
                            Online Payment &amp; Platform Fee ({selectedFeeBreakdown.platformFeePercent}% incl. GST)
                          </span>
                          <span className="font-mono text-[#1C1714]">
                            + {formatINR(selectedFeeBreakdown.platformFeeAmount)}
                          </span>
                        </div>
                        <div className="pt-2 border-t border-black/[0.08] flex items-center justify-between">
                          <span className="font-semibold text-[#0B0908]">
                            Total Payable Online (UPI / Cards / NetBanking)
                          </span>
                          <span className="font-mono text-lg font-bold text-[#D95B0E]">
                            {formatINR(selectedFeeBreakdown.totalPayable)}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="pt-2 border-t border-black/[0.08] flex items-center justify-between">
                        <span className="font-semibold text-[#0B0908]">Estimated Rental Fare</span>
                        <span className="font-mono text-lg font-bold text-[#D95B0E]">
                          {formatINR(selectedFeeBreakdown.rentAmount)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Key Rental Terms & Uniform Cancellation Summary */}
                <div className="bg-white border border-black/[0.08] rounded-2xl p-5 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0B0908]">
                    <FileText className="w-4 h-4 text-[#E86614] shrink-0" aria-hidden="true" />
                    <span>Key GUNA Rent A Car Terms &amp; Cancellation Policy</span>
                  </div>

                  <ul className="space-y-2.5 text-xs sm:text-sm text-[#4A433E] leading-relaxed">
                    <li className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#E86614] shrink-0" aria-hidden="true" />
                      <span>
                        <strong className="text-[#0B0908]">24-Hr / 300 km Limit:</strong> Every standard rental covers 24 hours with 300 kms included. Distance beyond 300 kms is billed at ₹{selectedMatch.vehicle.excessKmRate}/km for this vehicle (₹6–₹8/km by model), and FASTag tolls are settled at return.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#E86614] shrink-0" aria-hidden="true" />
                      <span>
                        <strong className="text-[#0B0908]">Full-to-Full Fuel Policy:</strong> The vehicle will be provided with a <strong className="text-[#0B0908]">full tank of petrol/fuel</strong> at pickup and <strong className="text-[#0B0908]">must be returned with a full tank</strong> at drop-off.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#E86614] shrink-0" aria-hidden="true" />
                      <span>
                        <strong className="text-[#0B0908]">Original Documents &amp; Offline Deposit:</strong> <strong className="text-[#0B0908]">Original Driving Licence &amp; Original Aadhaar Card</strong> (both originals mandatory; foreign nationals must present a valid International Driving Permit + original Passport), <strong className="text-[#0B0908]">Original Ration Card OR Original Passport</strong> (either original mandatory), plus an offline refundable security deposit of either <strong className="text-[#0B0908]">₹10,000</strong> or a <strong className="text-[#0B0908]">two-wheeler with original RC</strong> held safely until post-trip inspection.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#E86614] shrink-0" aria-hidden="true" />
                      <span>
                        <strong className="text-[#0B0908]">Cancellation &amp; Refund Policy:</strong> Cancellations <strong className="text-[#0B0908]">more than 24 hours prior to pickup</strong> incur a flat <strong className="text-[#0B0908]">₹500 cancellation fee</strong>; cancellations <strong className="text-[#0B0908]">within 24 hours of pickup</strong> incur a flat <strong className="text-[#0B0908]">₹1,000 cancellation fee</strong> deducted from the base rental fare (the <strong>2.36% online payment gateway processing fee is non-refundable</strong>). <strong className="text-[#0B0908]">No refund</strong> applies for no-shows or after vehicle pickup. Approved refunds are processed back to the original payment source within <strong>5–7 working days</strong> via Razorpay.
                      </span>
                    </li>
                  </ul>

                  {/* Vehicle Offers & Discounts Summary */}
                  <div className="pt-3 border-t border-black/[0.08] space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#0B0908]">
                      <Tag className="w-3.5 h-3.5 text-[#E86614] shrink-0" aria-hidden="true" />
                      <span>Vehicle Offers &amp; Discounts</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {RENTAL_OFFERS.map((offer) => (
                        <div
                          key={offer.title}
                          className="rounded-xl bg-[#FAF8F5] border border-black/[0.07] px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <span className="font-medium text-[#1C1714]">{offer.title}</span>
                          <span className="font-mono font-bold text-[#D95B0E] shrink-0">
                            {offer.badge}
                          </span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#766D66]">Note: {RENTAL_OFFERS_NOTE}</p>
                  </div>

                  <div className="pt-3 border-t border-black/[0.08] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold">
                    <a
                      href="/terms"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#D95B0E] hover:underline"
                    >
                      <span>View Full Terms &amp; Conditions</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                    <a
                      href="/refund-policy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#D95B0E] hover:underline"
                    >
                      <span>View Refund &amp; Cancellation Policy</span>
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>
                </div>

                {/* Mandatory Unchecked Acceptance Checkbox */}
                <label
                  htmlFor="accept-rental-terms"
                  className={`flex items-start gap-3 rounded-2xl p-4 border cursor-pointer transition-colors ${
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
                  <span className="text-xs sm:text-sm font-medium text-[#0B0908] leading-relaxed select-none">
                    I have read and agree to the GUNA Rent A Car Terms &amp; Conditions and Cancellation Policy.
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
                <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setBookingError(null);
                      setBookingStep(1);
                    }}
                    className="btn-light-pill inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold whitespace-nowrap cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4 text-[#E86614]" aria-hidden="true" />
                    <span>Back</span>
                  </button>

                  <div className="flex flex-col sm:items-end gap-2.5 flex-1">
                    {paymentConfig.configured && selectedMatch.dateStatus.canBookForDates ? (
                      <>
                        <motion.button
                          whileHover={termsAccepted ? { y: -1 } : undefined}
                          whileTap={termsAccepted ? { scale: 0.985 } : undefined}
                          type="button"
                          disabled={!termsAccepted || payingOnline || submitting}
                          onClick={() => void handlePayWithRazorpay(selectedMatch.vehicle)}
                          className="btn-amber-pill w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                        >
                          {payingOnline ? (
                            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <CreditCard className="w-4 h-4" aria-hidden="true" />
                          )}
                          <span>
                            {payingOnline
                              ? 'Opening Razorpay...'
                              : `Proceed to Payment · ${formatINR(selectedFeeBreakdown.totalPayable)}`}
                          </span>
                        </motion.button>
                        <button
                          type="button"
                          disabled={!termsAccepted || submitting || payingOnline}
                          onClick={() => void handleConfirmEnquiryOnly(selectedMatch.vehicle)}
                          className="btn-light-pill w-full sm:w-auto py-2 px-4 text-xs font-medium disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {submitting
                            ? 'Confirming Enquiry...'
                            : 'Or Submit Enquiry Without Paying Now'}
                        </button>
                      </>
                    ) : (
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
                        onClick={() => void handleConfirmEnquiryOnly(selectedMatch.vehicle)}
                        className="btn-amber-pill w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 text-sm font-semibold disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                      >
                        <Send className="w-4 h-4" aria-hidden="true" />
                        <span>
                          {!selectedMatch.dateStatus.canBookForDates
                            ? 'Booked for Selected Dates'
                            : submitting
                              ? 'Confirming Enquiry...'
                              : 'Confirm Booking Enquiry'}
                        </span>
                      </motion.button>
                    )}

                    <p className="flex items-center justify-center sm:justify-end gap-1.5 text-[11px] text-[#5A524C]">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                      <span>
                        {paymentConfig.configured
                          ? `Razorpay ${paymentConfig.mode === 'test' ? 'Test Mode' : 'Secured'} · UPI, Cards & NetBanking`
                          : 'Free booking enquiry — our team confirms availability & payment directly'}
                      </span>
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
                    <span>Clear Search</span>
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
                            <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#120E0B] border-b border-black/[0.06]">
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

                            <div className="p-6 flex-1 flex flex-col">
                              <div className="flex items-start justify-between gap-4">
                                <div>
                                  <p className="text-xs text-[#766D66] mb-1">
                                    {vehicle.category} · {seatingLabel}
                                  </p>
                                  <h3 className="text-lg font-bold text-[#0B0908] tracking-tight">
                                    {vehicle.make} {vehicle.model}
                                  </h3>
                                </div>
                                <div className="text-right shrink-0">
                                  <p className="font-mono tabular-nums text-xl font-bold text-[#D95B0E]">
                                    {formatINR(estimate.estimatedTotal)}
                                  </p>
                                  <p className="text-[11px] text-[#766D66] mt-0.5">
                                    {estimate.packageSummary}
                                  </p>
                                </div>
                              </div>

                              <div className="mt-4 pt-4 border-t border-black/[0.08] flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4A433E] tabular-nums">
                                {specDetails.map((detail, idx) => (
                                  <React.Fragment key={detail}>
                                    {idx > 0 && (
                                      <span aria-hidden="true" className="text-[#C2B8B0]">
                                        ·
                                      </span>
                                    )}
                                    <span>{detail}</span>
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

                              <p className="mt-2.5 text-sm text-[#5A524C] leading-relaxed flex-1">
                                {vehicle.notes}
                              </p>

                              <div className="mt-6 pt-4 border-t border-black/[0.08] flex items-center justify-between gap-3">
                                <span className="text-xs text-[#766D66] tabular-nums truncate">
                                  Base {formatINR(vehicle.ratePer24Hours)}/24h
                                </span>
                                <button
                                  type="button"
                                  disabled={!dateStatus.canBookForDates}
                                  onClick={() => handleChooseVehicle(vehicle.id)}
                                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 ${
                                    !dateStatus.canBookForDates
                                      ? 'rounded-full bg-red-50 text-red-700 border border-red-200 cursor-not-allowed opacity-85'
                                      : isSelected
                                        ? 'btn-amber-pill cursor-pointer'
                                        : 'btn-light-pill cursor-pointer'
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
                                  ) : isSelected ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Selected</span>
                                    </>
                                  ) : (
                                    <>
                                      <span>Select Car</span>
                                      <ArrowRight className="w-3.5 h-3.5 text-[#E86614]" aria-hidden="true" />
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          </motion.article>
                        );
                      })}
                    </div>

                    {/* Inline Selected Car Razorpay Checkout & Confirmation Bar */}
                    {selectedMatch && selectedFeeBreakdown && (
                      <motion.div
                        ref={confirmBarRef}
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.38, ease: CHOREO_EASE }}
                        className="mt-8 light-bento-featured rounded-3xl p-6 sm:p-8 space-y-5"
                      >
                        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
                          {/* Left: Selected Vehicle + Transparent Customer-Borne Fee Breakdown */}
                          <div className="space-y-3 flex-1">
                            <div>
                              <p className="text-xs font-semibold text-[#D95B0E]">
                                Full-Trip Booking Breakdown · 100% Rent Credited to GUNA Self Drive
                              </p>
                              <h3 className="text-xl font-bold text-[#0B0908] mt-0.5">
                                {selectedMatch.vehicle.make} {selectedMatch.vehicle.model}{' '}
                                <span className="text-sm font-medium text-[#766D66]">
                                  ({selectedMatch.estimate.packageSummary})
                                </span>
                              </h3>
                              <p className="text-xs text-[#5A524C] tabular-nums mt-1">
                                Includes {selectedMatch.estimate.includedKm.toLocaleString('en-IN')}{' '}
                                kms · After 300 kms: ₹{selectedMatch.vehicle.excessKmRate}/km ·
                                FASTag settled on return
                              </p>
                            </div>

                            <div className="bg-[#FAF8F5] border border-black/[0.08] rounded-2xl p-4 max-w-md space-y-2 text-xs sm:text-sm tabular-nums">
                              <div className="flex items-center justify-between text-[#4A433E]">
                                <span>Rental Package Fare (Manager Account)</span>
                                <span className="font-mono font-semibold text-[#0B0908]">
                                  {formatINR(selectedFeeBreakdown.rentAmount)}
                                </span>
                              </div>
                              {paymentConfig.configured ? (
                                <>
                                  <div className="flex items-center justify-between text-[#5A524C]">
                                    <span>
                                      Online Payment &amp; Platform Fee (
                                      {selectedFeeBreakdown.platformFeePercent}% incl. GST)
                                    </span>
                                    <span className="font-mono text-[#1C1714]">
                                      + {formatINR(selectedFeeBreakdown.platformFeeAmount)}
                                    </span>
                                  </div>
                                  <div className="pt-2 border-t border-black/[0.08] flex items-center justify-between">
                                    <span className="font-semibold text-[#0B0908]">
                                      Total Payable Online (UPI / Cards / NetBanking)
                                    </span>
                                    <span className="font-mono text-lg sm:text-xl font-bold text-[#D95B0E]">
                                      {formatINR(selectedFeeBreakdown.totalPayable)}
                                    </span>
                                  </div>
                                </>
                              ) : (
                                <div className="pt-2 border-t border-black/[0.08] flex items-center justify-between">
                                  <span className="font-semibold text-[#0B0908]">
                                    Estimated Rental Fare
                                  </span>
                                  <span className="font-mono text-lg sm:text-xl font-bold text-[#D95B0E]">
                                    {formatINR(selectedFeeBreakdown.rentAmount)}
                                  </span>
                                </div>
                              )}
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
                                  ? `Next: Review rental terms before ${paymentConfig.configured ? 'payment' : 'confirming enquiry'}`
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
