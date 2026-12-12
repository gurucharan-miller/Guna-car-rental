import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Loader2,
  Mail,
  MapPin,
  Navigation,
  Phone,
  PhoneCall,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  User,
  Users,
} from 'lucide-react';
import { BUSINESS_INFO, PICKUP_LOCATIONS } from '../data/fleetPresets';
import { apiUrl } from '../lib/api';
import type {
  CarSearchCriteria,
  PaymentGatewayConfig,
  RentPackage,
  SeaterFilter,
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
  getDisplayPhotoForVehicle,
  matchesSeaterFilter,
  RENT_PACKAGE_META,
  sanitizeText,
} from '../utils/rental';
import { VehicleEditorialVisual } from './GunaBrandMark';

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

interface FleetSectionProps {
  vehicles: VehicleRecord[];
  selectedVehicleId: string;
  onVehicleChange: (vehicleId: string) => void;
  searchCriteria: CarSearchCriteria;
  onCriteriaChange: (next: CarSearchCriteria) => void;
  prefilledNote: string;
}

const PACKAGE_OPTIONS: RentPackage[] = ['hourly', 'daily', 'weekly', 'monthly'];

const SEATER_OPTIONS: { id: SeaterFilter; label: string }[] = [
  { id: 'all', label: 'All Seaters' },
  { id: '5', label: '5 Seater' },
  { id: '7', label: '7 Seater' },
];

function FleetCardImage({ vehicle }: { vehicle: VehicleRecord }) {
  const [imgFailed, setImgFailed] = useState(false);
  const photoUrl = getDisplayPhotoForVehicle(vehicle);

  if (!photoUrl || imgFailed) {
    return (
      <VehicleEditorialVisual
        make={vehicle.make}
        model={vehicle.model}
        category={vehicle.category}
        seatingCapacity={vehicle.seatingCapacity}
      />
    );
  }

  return (
    <img
      src={photoUrl}
      alt={`${vehicle.make} ${vehicle.model} ${vehicle.category} self-drive car rental in Tiruchirappalli — GUNA Rent A Car`}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
    />
  );
}

export function FleetSection({
  vehicles,
  selectedVehicleId,
  onVehicleChange,
  searchCriteria,
  onCriteriaChange,
  prefilledNote,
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
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [submittedRef, setSubmittedRef] = useState<{
    referenceCode: string;
    vehicleLabel: string;
    packageSummary: string;
    rentAmount: number;
    platformFeeAmount: number;
    totalPaidAmount?: number;
    razorpayPaymentId?: string;
    paidOnline: boolean;
    includedKm: number;
  } | null>(null);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const resultsSectionRef = useRef<HTMLDivElement | null>(null);
  const confirmBarRef = useRef<HTMLDivElement | null>(null);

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

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSearchError(null);
    setBookingError(null);
    setSubmittedRef(null);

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

    const nextCommitted = { ...searchCriteria };
    setCommittedCriteria(nextCommitted);
    setHasSearched(true);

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

  function handleResetSearch() {
    setHasSearched(false);
    setCommittedCriteria(null);
    setSearchError(null);
    setBookingError(null);
    setSubmittedRef(null);
  }

  const matchedResults = useMemo(() => {
    if (!hasSearched || !committedCriteria) return [];
    return vehicles
      .filter((v) => matchesSeaterFilter(v, committedCriteria.seater))
      .map((vehicle) => ({
        vehicle,
        estimate: calculateRentalEstimate(
          committedCriteria.pickupDateTime,
          committedCriteria.dropoffDateTime,
          vehicle,
          committedCriteria.rentPackage,
        ),
        availability: evaluateVehicleAvailability(vehicle, committedCriteria.pickupDateTime),
      }))
      .sort((a, b) => a.estimate.estimatedTotal - b.estimate.estimatedTotal);
  }, [vehicles, hasSearched, committedCriteria]);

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
    onVehicleChange(vehicleId);
    setBookingError(null);
    requestAnimationFrame(() => {
      confirmBarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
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

    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setBookingError('Please enter a valid email address or leave the email field blank.');
      return { valid: false, cleanName, cleanPhone, cleanEmail };
    }

    return { valid: true, cleanName, cleanPhone, cleanEmail };
  }

  async function handlePayWithRazorpay(targetVehicle?: VehicleRecord) {
    setBookingError(null);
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
              });
              setCustomerName('');
              setCustomerPhone('');
              setCustomerEmail('');
              setNotes('');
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
        setBookingError(
          data.error ||
            'Could not submit your enquiry right now. Please try again or call 95976 83160 directly.',
        );
        return;
      }

      setSubmittedRef({
        referenceCode: data.referenceCode,
        vehicleLabel: data.vehicleLabel || `${chosenVehicle.make} ${chosenVehicle.model}`,
        packageSummary: data.packageSummary || estimate.packageSummary,
        rentAmount: data.rentAmount ?? estimate.estimatedTotal,
        platformFeeAmount:
          data.platformFeeAmount ??
          calculatePaymentBreakdown(estimate.estimatedTotal, paymentConfig.feePercent)
            .platformFeeAmount,
        paidOnline: false,
        includedKm: data.includedKm ?? estimate.includedKm,
      });
      setCustomerName('');
      setCustomerPhone('');
      setCustomerEmail('');
      setNotes('');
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
      className="relative py-16 sm:py-20 bg-[#0b0b0d] border-b border-white/10"
    >
      <div id="book" className="sr-only" aria-hidden="true" />

      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#E8761A]/50 to-transparent"
      />

      <div className="max-w-7xl mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-2xl mx-auto text-center mb-10"
        >
          <p className="text-xs sm:text-sm font-semibold text-[#E8761A] tracking-wide mb-2">
            Search Availability &amp; Book Your Car
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Tell us your trip details in one step
          </h2>
          <p className="mt-3 text-base text-zinc-400 leading-relaxed">
            Choose your rent package, seater, pickup location, travel dates, and contact details
            below to see live car availability, real photos, and instant Razorpay checkout.
          </p>
        </motion.div>

        {/* Single Unified 1-Column Filter & Booking Details Form */}
        <motion.form
          onSubmit={handleSearchSubmit}
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.6, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          className="max-w-2xl mx-auto bg-[#141418] border border-white/10 rounded-2xl p-6 sm:p-8 shadow-[0_24px_70px_-24px_rgba(0,0,0,0.85)] space-y-5"
          noValidate
        >
          {/* 1. Rent Package */}
          <div>
            <span className="block text-xs font-semibold text-zinc-300 mb-2">
              1. Rent Package *
            </span>
            <div
              role="radiogroup"
              aria-label="Select rental package"
              className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-[#0b0b0d] border border-white/10 rounded-xl"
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
                    className={`px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#E8761A] text-white shadow-[0_8px_20px_-6px_rgba(232,118,26,0.7)]'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
                    }`}
                  >
                    {RENT_PACKAGE_META[pkg].label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-xs text-zinc-400">
              {RENT_PACKAGE_META[searchCriteria.rentPackage].shortDesc}
            </p>
          </div>

          {/* 2. Seater */}
          <div>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300 mb-2">
              <Users className="w-3.5 h-3.5 text-[#E8761A]" aria-hidden="true" />
              <span>2. Seater Preference *</span>
            </span>
            <div
              role="radiogroup"
              aria-label="Select seating capacity"
              className="grid grid-cols-3 gap-1.5 p-1 bg-[#0b0b0d] border border-white/10 rounded-xl"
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
                    className={`px-3 py-2.5 text-xs sm:text-sm font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-white text-[#0b0b0d]'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.04]'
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
              className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300 mb-2"
            >
              <MapPin className="w-3.5 h-3.5 text-[#E8761A]" aria-hidden="true" />
              <span>3. Pick Location *</span>
            </label>
            <select
              id="search-pickup-location"
              value={searchCriteria.pickupLocation}
              onChange={(e) =>
                onCriteriaChange({ ...searchCriteria, pickupLocation: e.target.value })
              }
              className="w-full h-12 px-3.5 text-sm bg-[#0b0b0d] border border-white/15 rounded-xl text-white focus:outline-none focus:border-[#E8761A] transition-colors"
            >
              {PICKUP_LOCATIONS.map((loc) => (
                <option key={loc} value={loc} className="bg-[#141418] text-white">
                  {loc}
                </option>
              ))}
            </select>
          </div>

          {/* 4. Pick Date & Time */}
          <div>
            <label
              htmlFor="search-pick-date"
              className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300 mb-2"
            >
              <Calendar className="w-3.5 h-3.5 text-[#E8761A]" aria-hidden="true" />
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
              className="w-full h-12 px-3.5 text-sm bg-[#0b0b0d] border border-white/15 rounded-xl text-white tabular-nums focus:outline-none focus:border-[#E8761A] transition-colors"
            />
          </div>

          {/* 5. Drop Date & Time */}
          <div>
            <label
              htmlFor="search-drop-date"
              className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300 mb-2"
            >
              <Calendar className="w-3.5 h-3.5 text-[#E8761A]" aria-hidden="true" />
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
              className="w-full h-12 px-3.5 text-sm bg-[#0b0b0d] border border-white/15 rounded-xl text-white tabular-nums focus:outline-none focus:border-[#E8761A] transition-colors"
            />
          </div>

          <div className="pt-2 border-t border-white/10 space-y-5">
            {/* 6. Full Name */}
            <div>
              <label
                htmlFor="customer-name"
                className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300 mb-2"
              >
                <User className="w-3.5 h-3.5 text-[#E8761A]" aria-hidden="true" />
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
                className="w-full h-12 px-3.5 text-sm bg-[#0b0b0d] border border-white/15 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#E8761A] transition-colors"
              />
            </div>

            {/* 7. Mobile Number */}
            <div>
              <label
                htmlFor="customer-phone"
                className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300 mb-2"
              >
                <Phone className="w-3.5 h-3.5 text-[#E8761A]" aria-hidden="true" />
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
                className="w-full h-12 px-3.5 text-sm bg-[#0b0b0d] border border-white/15 rounded-xl text-white placeholder:text-zinc-500 tabular-nums focus:outline-none focus:border-[#E8761A] transition-colors"
              />
            </div>

            {/* 8. Email (Optional) */}
            <div>
              <label
                htmlFor="customer-email"
                className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300 mb-2"
              >
                <Mail className="w-3.5 h-3.5 text-[#E8761A]" aria-hidden="true" />
                <span>8. Email (Optional)</span>
              </label>
              <input
                id="customer-email"
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="you@example.com"
                maxLength={120}
                className="w-full h-12 px-3.5 text-sm bg-[#0b0b0d] border border-white/15 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#E8761A] transition-colors"
              />
            </div>

            {/* 9. Destination / Trip Notes */}
            <div>
              <label
                htmlFor="customer-notes"
                className="flex items-center gap-1.5 text-xs font-semibold text-zinc-300 mb-2"
              >
                <Navigation className="w-3.5 h-3.5 text-[#E8761A]" aria-hidden="true" />
                <span>9. Destination / Trip Notes (Optional)</span>
              </label>
              <input
                id="customer-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Trichy to Kodaikanal"
                maxLength={400}
                className="w-full h-12 px-3.5 text-sm bg-[#0b0b0d] border border-white/15 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#E8761A] transition-colors"
              />
            </div>
          </div>

          {searchError && (
            <motion.p
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
              className="text-xs sm:text-sm font-medium text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-lg px-4 py-2.5"
            >
              {searchError}
            </motion.p>
          )}

          <div className="pt-2">
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.985 }}
              type="submit"
              className="w-full h-12 px-6 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-gradient-to-r from-[#d9620b] via-[#E8761A] to-[#f3932e] hover:brightness-110 rounded-xl shadow-[0_12px_30px_-8px_rgba(232,118,26,0.65)] transition-all whitespace-nowrap cursor-pointer"
            >
              <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Search Available Cars</span>
            </motion.button>
          </div>
        </motion.form>

        {/* Results Gate: NO car photos shown until the customer submits their search */}
        <div ref={resultsSectionRef} className="mt-12 scroll-mt-24">
          <AnimatePresence mode="wait">
            {submittedRef ? (
              <motion.div
                key="booking-confirmed"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="max-w-3xl mx-auto bg-[#141418] border border-emerald-500/35 rounded-2xl p-6 sm:p-8"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
                  <div className="flex items-start gap-4">
                    <CheckCircle2
                      className="w-7 h-7 text-emerald-400 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-xs font-medium text-emerald-400">
                        {submittedRef.paidOnline
                          ? `Payment Verified & Booking Confirmed · ${submittedRef.referenceCode}`
                          : `Enquiry Recorded · Reference ${submittedRef.referenceCode}`}
                      </p>
                      <h3 className="text-xl font-bold text-white mt-1">
                        {submittedRef.paidOnline
                          ? 'Your Razorpay payment is confirmed!'
                          : 'Thank you — your booking enquiry has been saved'}
                      </h3>
                      <p className="text-sm text-zinc-300 mt-2 max-w-xl leading-relaxed">
                        {submittedRef.paidOnline ? (
                          <>
                            Paid{' '}
                            <strong className="text-[#FACC15]">
                              {formatINR(submittedRef.totalPaidAmount ?? submittedRef.rentAmount)}
                            </strong>{' '}
                            for <strong className="text-white">{submittedRef.vehicleLabel}</strong>{' '}
                            ({submittedRef.packageSummary}, {submittedRef.includedKm.toLocaleString('en-IN')}{' '}
                            kms included). Rental fare{' '}
                            <strong className="text-white">
                              {formatINR(submittedRef.rentAmount)}
                            </strong>{' '}
                            + online payment fee {formatINR(submittedRef.platformFeeAmount)}.
                          </>
                        ) : (
                          <>
                            Our team at GUNA Trichy will confirm vehicle availability and share
                            final pre-booking payment steps for the{' '}
                            <strong className="text-white">{submittedRef.vehicleLabel}</strong> (
                            {submittedRef.packageSummary}, rental fare{' '}
                            <strong className="text-[#FACC15]">
                              {formatINR(submittedRef.rentAmount)}
                            </strong>{' '}
                            including {submittedRef.includedKm.toLocaleString('en-IN')} kms).
                          </>
                        )}
                      </p>
                      {submittedRef.razorpayPaymentId && (
                        <p className="mt-2 font-mono text-xs text-emerald-300">
                          Razorpay Payment ID: {submittedRef.razorpayPaymentId}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap sm:flex-col gap-3 shrink-0">
                    <a
                      href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#E8761A] hover:bg-[#f0832a] rounded-xl transition-colors whitespace-nowrap"
                    >
                      <PhoneCall className="w-4 h-4" aria-hidden="true" />
                      <span>Call {BUSINESS_INFO.phones[0]}</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleResetSearch}
                      className="px-4 py-2 text-xs font-medium text-zinc-300 bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Search Another Car
                    </button>
                  </div>
                </div>
              </motion.div>
            ) : !hasSearched || !committedCriteria ? (
              <motion.div
                key="pre-search-prompt"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="max-w-3xl mx-auto rounded-2xl border border-dashed border-white/15 bg-[#121216] p-8 sm:p-10 text-center"
              >
                <div className="w-12 h-12 rounded-xl bg-[#E8761A]/15 text-[#E8761A] mx-auto flex items-center justify-center mb-4">
                  <SlidersHorizontal className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  Matching cars, live availability &amp; photos appear once you search
                </h3>
                <p className="mt-2.5 text-sm sm:text-base text-zinc-400 max-w-xl mx-auto leading-relaxed">
                  Fill in your trip details above and click{' '}
                  <strong className="text-white">Search Available Cars</strong> to view real-time
                  car availability updated daily by our manager and pay securely via Razorpay.
                </p>

                <div className="mt-8 pt-6 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-5 text-left">
                  <div>
                    <p className="text-xs font-semibold text-[#E8761A]">Hourly</p>
                    <p className="mt-1 text-xs sm:text-sm text-zinc-300">Flexible · Min 4 hrs</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#E8761A]">Daily</p>
                    <p className="mt-1 text-xs sm:text-sm text-zinc-300">24 hours · 300 kms</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#E8761A]">Weekly</p>
                    <p className="mt-1 text-xs sm:text-sm text-zinc-300">7+ days · 300 kms/day</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#E8761A]">Monthly</p>
                    <p className="mt-1 text-xs sm:text-sm text-zinc-300">30+ days · 300 kms/day</p>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`results-${committedCriteria.rentPackage}-${committedCriteria.seater}-${committedCriteria.pickupDateTime}-${committedCriteria.dropoffDateTime}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              >
                {/* Search Summary Bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 mb-8 border-b border-white/10">
                  <div>
                    <p className="text-xs font-semibold text-[#E8761A]">
                      {matchedResults.length} Vehicle
                      {matchedResults.length === 1 ? '' : 's'} Matched
                    </p>
                    <p className="mt-1 text-sm text-zinc-300">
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
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-zinc-300 hover:text-white bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 rounded-lg transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Clear Search</span>
                  </button>
                </div>

                {matchedResults.length === 0 ? (
                  <div className="py-12 text-center border border-white/10 rounded-2xl bg-[#141418]">
                    <p className="text-sm text-zinc-300">
                      No published vehicles matched your current seater selection. Try switching to{' '}
                      <strong className="text-white">All Seaters</strong> and searching again.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                      {matchedResults.map(({ vehicle, estimate, availability }, index) => {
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
                            initial={{ opacity: 0, y: 22 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.48,
                              delay: Math.min(index * 0.07, 0.35),
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            whileHover={{ y: -4 }}
                            className={`group flex flex-col bg-[#141418] rounded-2xl border transition-colors overflow-hidden ${
                              isSelected
                                ? 'border-[#E8761A] shadow-[0_18px_50px_-20px_rgba(232,118,26,0.45)]'
                                : 'border-white/10 hover:border-[#E8761A]/50'
                            }`}
                          >
                            {/* Car Photo — revealed strictly after customer search */}
                            <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0e0e11] border-b border-white/10">
                              <FleetCardImage vehicle={vehicle} />
                              <div
                                aria-hidden="true"
                                className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#141418] to-transparent pointer-events-none"
                              />
                              <span
                                className={`absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold rounded-lg backdrop-blur-md border ${
                                  availability.status === 'available'
                                    ? 'bg-emerald-950/80 text-emerald-300 border-emerald-400/40'
                                    : availability.status === 'unavailable'
                                      ? 'bg-red-950/85 text-red-200 border-red-400/40'
                                      : 'bg-amber-950/85 text-amber-200 border-amber-400/40'
                                }`}
                              >
                                <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                <span>{availability.badgeText}</span>
                              </span>
                            </div>

                            <div className="p-6 flex-1 flex flex-col">
                              <div className="flex items-start justify-between gap-4">
                                <div>
                                  <p className="text-xs text-zinc-400 mb-1">
                                    {vehicle.category} · {seatingLabel}
                                  </p>
                                  <h3 className="text-lg font-bold text-white tracking-tight">
                                    {vehicle.make} {vehicle.model}
                                  </h3>
                                </div>
                                <div className="text-right shrink-0">
                                  <p className="font-mono tabular-nums text-xl font-bold text-[#FACC15]">
                                    {formatINR(estimate.estimatedTotal)}
                                  </p>
                                  <p className="text-[11px] text-zinc-400 mt-0.5">
                                    {estimate.packageSummary}
                                  </p>
                                </div>
                              </div>

                              <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-300 tabular-nums">
                                {specDetails.map((detail, idx) => (
                                  <React.Fragment key={detail}>
                                    {idx > 0 && (
                                      <span aria-hidden="true" className="text-zinc-600">
                                        ·
                                      </span>
                                    )}
                                    <span>{detail}</span>
                                  </React.Fragment>
                                ))}
                              </div>

                              <p
                                className={`mt-2.5 text-xs leading-relaxed ${
                                  availability.canPayOnlineNow
                                    ? 'text-emerald-300/90'
                                    : 'text-amber-300/90'
                                }`}
                              >
                                {availability.detailText}
                              </p>

                              <p className="mt-2.5 text-sm text-zinc-400 leading-relaxed flex-1">
                                {vehicle.notes}
                              </p>

                              <div className="mt-6 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                                <span className="text-xs text-zinc-400 tabular-nums truncate">
                                  Base {formatINR(vehicle.ratePer24Hours)}/24h
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleChooseVehicle(vehicle.id)}
                                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                                    isSelected
                                      ? 'bg-[#E8761A] text-white hover:bg-[#f0832a]'
                                      : 'bg-white text-[#0b0b0d] hover:bg-[#E8761A] hover:text-white'
                                  }`}
                                >
                                  {isSelected ? (
                                    <>
                                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>Selected</span>
                                    </>
                                  ) : (
                                    <>
                                      <span>Select Car</span>
                                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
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
                      <div
                        ref={confirmBarRef}
                        className="mt-8 bg-[#16161b] border border-[#E8761A]/40 rounded-2xl p-6 sm:p-7 space-y-5 shadow-[0_20px_50px_-24px_rgba(232,118,26,0.35)]"
                      >
                        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
                          {/* Left: Selected Vehicle + Transparent Customer-Borne Fee Breakdown */}
                          <div className="space-y-3 flex-1">
                            <div>
                              <p className="text-xs font-semibold text-[#E8761A]">
                                Full-Trip Booking Breakdown · 100% Rent Credited to GUNA Self Drive
                              </p>
                              <h3 className="text-xl font-bold text-white mt-0.5">
                                {selectedMatch.vehicle.make} {selectedMatch.vehicle.model}{' '}
                                <span className="text-sm font-medium text-zinc-400">
                                  ({selectedMatch.estimate.packageSummary})
                                </span>
                              </h3>
                              <p className="text-xs text-zinc-400 tabular-nums mt-1">
                                Includes {selectedMatch.estimate.includedKm.toLocaleString('en-IN')}{' '}
                                kms · After 300 kms: ₹{selectedMatch.vehicle.excessKmRate}/km ·
                                FASTag settled on return
                              </p>
                            </div>

                            <div className="bg-[#0e0e12] border border-white/10 rounded-xl p-4 max-w-md space-y-2 text-xs sm:text-sm tabular-nums">
                              <div className="flex items-center justify-between text-zinc-300">
                                <span>Rental Package Fare (Manager Account)</span>
                                <span className="font-mono font-semibold text-white">
                                  {formatINR(selectedFeeBreakdown.rentAmount)}
                                </span>
                              </div>
                              <div className="flex items-center justify-between text-zinc-400">
                                <span>
                                  Online Payment &amp; Platform Fee (
                                  {selectedFeeBreakdown.platformFeePercent}% incl. GST)
                                </span>
                                <span className="font-mono text-zinc-200">
                                  + {formatINR(selectedFeeBreakdown.platformFeeAmount)}
                                </span>
                              </div>
                              <div className="pt-2 border-t border-white/10 flex items-center justify-between">
                                <span className="font-semibold text-white">
                                  Total Payable Online (UPI / Cards / NetBanking)
                                </span>
                                <span className="font-mono text-lg sm:text-xl font-bold text-[#FACC15]">
                                  {formatINR(selectedFeeBreakdown.totalPayable)}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Right: Razorpay Pay CTA + Free Enquiry Option */}
                          <div className="flex flex-col items-stretch sm:items-end justify-center gap-3 lg:w-80 shrink-0">
                            {!selectedMatch.availability.canPayOnlineNow && (
                              <div className="w-full flex items-start gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-400/30 rounded-xl px-3.5 py-2.5">
                                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                                <span>{selectedMatch.availability.detailText}</span>
                              </div>
                            )}

                            {bookingError && (
                              <p
                                role="alert"
                                className="w-full text-xs font-medium text-amber-300 bg-amber-500/10 border border-amber-400/25 rounded-lg px-3 py-2"
                              >
                                {bookingError}
                              </p>
                            )}

                            {paymentConfig.configured && selectedMatch.availability.canPayOnlineNow ? (
                              <motion.button
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.985 }}
                                type="button"
                                disabled={payingOnline || submitting}
                                onClick={() => void handlePayWithRazorpay(selectedMatch.vehicle)}
                                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-gradient-to-r from-[#d9620b] via-[#E8761A] to-[#f3932e] hover:brightness-110 disabled:opacity-50 rounded-xl shadow-[0_12px_28px_-8px_rgba(232,118,26,0.65)] transition-all whitespace-nowrap cursor-pointer"
                              >
                                {payingOnline ? (
                                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                                ) : (
                                  <CreditCard className="w-4 h-4" aria-hidden="true" />
                                )}
                                <span>
                                  {payingOnline
                                    ? 'Opening Razorpay...'
                                    : `Pay ${formatINR(selectedFeeBreakdown.totalPayable)} via Razorpay`}
                                </span>
                              </motion.button>
                            ) : (
                              <motion.button
                                whileHover={{ y: -1 }}
                                whileTap={{ scale: 0.985 }}
                                type="button"
                                disabled={submitting}
                                onClick={() => void handleConfirmEnquiryOnly(selectedMatch.vehicle)}
                                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white bg-gradient-to-r from-[#d9620b] via-[#E8761A] to-[#f3932e] hover:brightness-110 disabled:opacity-50 rounded-xl shadow-[0_12px_28px_-8px_rgba(232,118,26,0.65)] transition-all whitespace-nowrap cursor-pointer"
                              >
                                <Send className="w-4 h-4" aria-hidden="true" />
                                <span>
                                  {submitting
                                    ? 'Sending Enquiry...'
                                    : 'Submit Booking Enquiry'}
                                </span>
                              </motion.button>
                            )}

                            {paymentConfig.configured && selectedMatch.availability.canPayOnlineNow && (
                              <button
                                type="button"
                                disabled={submitting || payingOnline}
                                onClick={() => void handleConfirmEnquiryOnly(selectedMatch.vehicle)}
                                className="w-full py-2 px-4 text-xs font-medium text-zinc-300 hover:text-white bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 rounded-xl transition-colors cursor-pointer"
                              >
                                {submitting
                                  ? 'Saving Enquiry...'
                                  : 'Or Submit Enquiry Without Paying Now'}
                              </button>
                            )}

                            <p className="w-full flex items-center justify-center sm:justify-end gap-1.5 text-[11px] text-zinc-400">
                              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                              <span>
                                {paymentConfig.configured
                                  ? `Razorpay ${paymentConfig.mode === 'test' ? 'Test Mode' : 'Secured'} · UPI, Cards & NetBanking`
                                  : 'Add Razorpay keys in Secrets to activate instant UPI/Card checkout'}
                              </span>
                            </p>
                          </div>
                        </div>
                      </div>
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
