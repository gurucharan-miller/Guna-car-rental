import { INCLUDED_KM_PER_DAY } from '../data/fleetPresets';
import { resolveBackendAssetUrl } from '../lib/api';
import type {
  BookingSlotRecord,
  RentalEstimate,
  RentPackage,
  SeaterFilter,
  VehicleRecord,
} from '../types/rental';

export const ENQUIRY_PHONE_REGEX = /^[0-9+\-\s]{10,18}$/;
export const ENQUIRY_REF_REGEX = /^GUNA-[A-Z0-9]+$/;

export const RENT_PACKAGE_META: Record<
  RentPackage,
  {
    label: string;
    shortDesc: string;
    defaultHours: number;
    minHours: number;
  }
> = {
  hourly: {
    label: 'Hourly',
    shortDesc: 'Flexible short trips · min 4 hrs',
    defaultHours: 6,
    minHours: 4,
  },
  daily: {
    label: 'Daily',
    shortDesc: '24 hours · 300 kms included',
    defaultHours: 24,
    minHours: 24,
  },
  weekly: {
    label: 'Weekly',
    shortDesc: '7+ days · 300 kms/24 hrs included',
    defaultHours: 7 * 24,
    minHours: 7 * 24,
  },
  monthly: {
    label: 'Monthly',
    shortDesc: '30+ days · 300 kms/24 hrs included',
    defaultHours: 30 * 24,
    minHours: 30 * 24,
  },
};

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function toLocalDateTimeInput(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function getDefaultDateTimeRange(
  rentPackage: RentPackage = 'daily',
  basePickup?: string,
): { pickup: string; dropoff: string } {
  let start: Date;
  if (basePickup && !Number.isNaN(Date.parse(basePickup))) {
    start = new Date(basePickup);
  } else {
    const now = new Date();
    start = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    start.setMinutes(0, 0, 0);
  }

  const durationHours = RENT_PACKAGE_META[rentPackage].defaultHours;
  const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000);

  return {
    pickup: toLocalDateTimeInput(start),
    dropoff: toLocalDateTimeInput(end),
  };
}

export function matchesSeaterFilter(vehicle: VehicleRecord, seater: SeaterFilter): boolean {
  if (seater === 'all') return true;
  const isSevenSeater =
    vehicle.seatingCapacity >= 7 || vehicle.category.includes('7-Seater');
  if (seater === '7') return isSevenSeater;
  return !isSevenSeater;
}

export function getFallbackStudioPhotoForVehicle(
  vehicle: Pick<VehicleRecord, 'category' | 'model'>,
): string {
  const modelLower = (vehicle.model || '').toLowerCase();
  if (modelLower.includes('dzire') || vehicle.category === 'Sedan') {
    return '/src/assets/images/premium_sedan_1797002701922.jpg';
  }
  if (modelLower.includes('baleno') || vehicle.category === 'Hatchback') {
    return '/src/assets/images/premium_hatchback_1797002702452.jpg';
  }
  if (modelLower.includes('bolero') || vehicle.category === '7-Seater SUV') {
    return '/src/assets/images/premium_seven_suv_1797002705184.jpg';
  }
  if (
    modelLower.includes('ertiga') ||
    modelLower.includes('triber') ||
    vehicle.category === '7-Seater MPV'
  ) {
    return '/src/assets/images/premium_family_mpv_1797002704214.jpg';
  }
  return '/src/assets/images/premium_compact_suv_1797002700209.jpg';
}

function resolveVehiclePhotoUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  // Map legacy light-studio preset paths cleanly to our upgraded dark luxury studio photography
  if (
    trimmed.includes('car_nissan_magnite') ||
    trimmed.includes('car_maruti_fronx')
  ) {
    return '/src/assets/images/premium_compact_suv_1797002700209.jpg';
  }
  if (trimmed.includes('car_maruti_baleno')) {
    return '/src/assets/images/premium_hatchback_1797002702452.jpg';
  }
  if (trimmed.includes('car_maruti_ertiga')) {
    return '/src/assets/images/premium_family_mpv_1797002704214.jpg';
  }
  if (trimmed.includes('car_mahindra_bolero')) {
    return '/src/assets/images/premium_seven_suv_1797002705184.jpg';
  }
  return resolveBackendAssetUrl(trimmed);
}

export function getDisplayPhotoForVehicle(vehicle: VehicleRecord): string {
  if (vehicle.primaryPhotoUrl) {
    const resolved = resolveVehiclePhotoUrl(vehicle.primaryPhotoUrl);
    if (resolved) return resolved;
  }

  if (Array.isArray(vehicle.photos) && vehicle.photos.length > 0) {
    const primaryEntry = vehicle.photos.find((p) => p?.isPrimary && p?.url) ?? vehicle.photos[0];
    if (primaryEntry?.url) {
      const resolved = resolveVehiclePhotoUrl(primaryEntry.url);
      if (resolved) return resolved;
    }
  }

  return getFallbackStudioPhotoForVehicle(vehicle);
}

export interface GalleryPhotoItem {
  url: string;
  category: 'exterior' | 'interior' | 'other';
  isPrimary: boolean;
}

export function getGalleryPhotosForVehicle(vehicle: VehicleRecord): GalleryPhotoItem[] {
  const items: GalleryPhotoItem[] = [];
  const seen = new Set<string>();

  const pushUnique = (
    rawUrl: string | undefined,
    category: 'exterior' | 'interior' | 'other' = 'exterior',
    isPrimary = false,
  ) => {
    if (!rawUrl) return;
    const resolved = resolveVehiclePhotoUrl(rawUrl);
    if (!resolved || seen.has(resolved)) return;
    seen.add(resolved);
    items.push({ url: resolved, category, isPrimary });
  };

  // 1. Put the explicit primary photo first
  if (vehicle.primaryPhotoUrl) {
    const matchingMeta = Array.isArray(vehicle.photos)
      ? vehicle.photos.find((p) => p?.url === vehicle.primaryPhotoUrl)
      : undefined;
    pushUnique(vehicle.primaryPhotoUrl, matchingMeta?.category ?? 'exterior', true);
  }

  // 2. Include all photos from the Firestore photos array (primary entries before secondary)
  if (Array.isArray(vehicle.photos) && vehicle.photos.length > 0) {
    const ordered = [...vehicle.photos].sort(
      (a, b) => Number(Boolean(b?.isPrimary)) - Number(Boolean(a?.isPrimary)),
    );
    for (const entry of ordered) {
      if (entry && typeof entry.url === 'string') {
        pushUnique(entry.url, entry.category ?? 'exterior', Boolean(entry.isPrimary));
      }
    }
  }

  // 3. Fallback to curated studio photo if no uploaded photos exist
  if (items.length === 0) {
    pushUnique(getFallbackStudioPhotoForVehicle(vehicle), 'exterior', true);
  }

  return items;
}

export function calculateRentalEstimate(
  pickupDateTime: string,
  dropoffDateTime: string,
  vehicle: Pick<
    VehicleRecord,
    'ratePer24Hours' | 'includedKmPer24Hours' | 'excessKmRate' | 'extraHourRate'
  >,
  rentPackage: RentPackage = 'daily',
): RentalEstimate {
  const dailyRate = vehicle.ratePer24Hours;
  const kmPerDay = vehicle.includedKmPer24Hours || INCLUDED_KM_PER_DAY;
  const excessKmRate = vehicle.excessKmRate;

  const startMs = Date.parse(pickupDateTime);
  const endMs = Date.parse(dropoffDateTime);

  const invalidResult = (errorMessage: string): RentalEstimate => ({
    valid: false,
    errorMessage,
    rentPackage,
    packageSummary: RENT_PACKAGE_META[rentPackage].label,
    savingsAmount: 0,
    totalHours: RENT_PACKAGE_META[rentPackage].defaultHours,
    billableDays: Math.max(1, Math.round(RENT_PACKAGE_META[rentPackage].defaultHours / 24)),
    extraHours: 0,
    includedKm: kmPerDay,
    dailyRate,
    extraHourFee: 0,
    excessKmRate,
    estimatedTotal: dailyRate,
  });

  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return invalidResult('Select valid pick-up and drop-off dates.');
  }

  const diffHours = Math.ceil((endMs - startMs) / (1000 * 60 * 60));

  if (diffHours <= 0) {
    return invalidResult('Drop-off date and time must be after pick-up.');
  }

  if (diffHours > 2160) {
    return invalidResult('For rentals longer than 90 days, please call Vijay directly.');
  }

  if (rentPackage === 'hourly') {
    if (diffHours < 4) {
      return invalidResult('Minimum Hourly package duration is 4 hours.');
    }
    const fullDays = Math.floor(diffHours / 24);
    const remHours = diffHours % 24;
    const proratedRem =
      remHours > 0 ? Math.min(dailyRate, Math.ceil(((dailyRate / 24) * remHours) / 50) * 50) : 0;
    const total = fullDays * dailyRate + proratedRem;
    const includedKm = fullDays * kmPerDay + Math.min(kmPerDay, Math.round((kmPerDay / 24) * remHours));
    return {
      valid: true,
      rentPackage,
      packageSummary: `${diffHours} hr Hourly Package`,
      savingsAmount: 0,
      totalHours: diffHours,
      billableDays: fullDays,
      extraHours: remHours,
      includedKm,
      dailyRate,
      extraHourFee: 0,
      excessKmRate,
      estimatedTotal: total,
    };
  }

  if (rentPackage === 'weekly') {
    if (diffHours < 7 * 24) {
      return invalidResult('Weekly package requires at least 7 days (168 hours).');
    }
    const billableDays = Math.ceil(diffHours / 24);
    const weeks = (billableDays / 7).toFixed(billableDays % 7 === 0 ? 0 : 1);
    return {
      valid: true,
      rentPackage,
      packageSummary: `${weeks} wk Weekly Package (${billableDays} days)`,
      savingsAmount: 0,
      totalHours: diffHours,
      billableDays,
      extraHours: 0,
      includedKm: billableDays * kmPerDay,
      dailyRate,
      extraHourFee: 0,
      excessKmRate,
      estimatedTotal: billableDays * dailyRate,
    };
  }

  if (rentPackage === 'monthly') {
    if (diffHours < 30 * 24) {
      return invalidResult('Monthly package requires at least 30 days.');
    }
    const billableDays = Math.ceil(diffHours / 24);
    const months = (billableDays / 30).toFixed(billableDays % 30 === 0 ? 0 : 1);
    return {
      valid: true,
      rentPackage,
      packageSummary: `${months} mo Monthly Package (${billableDays} days)`,
      savingsAmount: 0,
      totalHours: diffHours,
      billableDays,
      extraHours: 0,
      includedKm: billableDays * kmPerDay,
      dailyRate,
      extraHourFee: 0,
      excessKmRate,
      estimatedTotal: billableDays * dailyRate,
    };
  }

  // Daily package (24 hours · 300 kms included per 24 hours)
  if (diffHours < 24) {
    return invalidResult('Daily package minimum is 24 hours. Switch to Hourly for shorter trips.');
  }

  const billableDays = Math.ceil(diffHours / 24);

  return {
    valid: true,
    rentPackage,
    packageSummary: `${billableDays} × 24 hr Daily Package`,
    savingsAmount: 0,
    totalHours: diffHours,
    billableDays,
    extraHours: 0,
    includedKm: billableDays * kmPerDay,
    dailyRate,
    extraHourFee: 0,
    excessKmRate,
    estimatedTotal: billableDays * dailyRate,
  };
}

export function generateReferenceCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `GUNA-${suffix}`;
}

export function generateSafeDocId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'doc';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}-${Date.now()}-${rand}`;
}

export function isSafePhotoUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  return (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('https://')
  );
}

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

/**
 * Standard Razorpay India gateway fee (2% MDR + 18% GST on fee = 2.36%).
 * Grossed up so that after Razorpay deducts its fee on the gross total,
 * 100% of the base rental fare settles into the manager's bank account.
 */
export const DEFAULT_RAZORPAY_FEE_PERCENT = 2.36;

export function calculatePaymentBreakdown(
  rentAmount: number,
  feePercent: number = DEFAULT_RAZORPAY_FEE_PERCENT,
): {
  rentAmount: number;
  platformFeePercent: number;
  platformFeeAmount: number;
  totalPayable: number;
} {
  const safeRent = Math.max(0, Math.round(rentAmount));
  const safePercent = Math.max(0, Math.min(10, Number(feePercent) || DEFAULT_RAZORPAY_FEE_PERCENT));
  if (safeRent === 0 || safePercent === 0) {
    return {
      rentAmount: safeRent,
      platformFeePercent: safePercent,
      platformFeeAmount: 0,
      totalPayable: safeRent,
    };
  }
  const rate = safePercent / 100;
  const totalPayable = Math.ceil(safeRent / (1 - rate));
  const platformFeeAmount = Math.max(1, totalPayable - safeRent);
  return {
    rentAmount: safeRent,
    platformFeePercent: safePercent,
    platformFeeAmount,
    totalPayable,
  };
}

export function formatFriendlyDateTime(dateTimeStr?: string): string {
  if (!dateTimeStr) return '';
  const parsed = Date.parse(dateTimeStr);
  if (Number.isNaN(parsed)) return dateTimeStr;
  return new Date(parsed).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function evaluateVehicleAvailability(
  vehicle: Pick<VehicleRecord, 'availabilityStatus' | 'availableAfterDateTime' | 'availabilityNote'>,
  requestedPickupDateTime?: string,
): {
  status: 'available' | 'unavailable' | 'available_after';
  canPayOnlineNow: boolean;
  badgeText: string;
  detailText: string;
} {
  const status = vehicle.availabilityStatus ?? 'available';

  if (status === 'unavailable') {
    return {
      status: 'unavailable',
      canPayOnlineNow: false,
      badgeText: 'Unavailable Today',
      detailText:
        vehicle.availabilityNote?.trim() ||
        'Currently out on a trip. You can still submit an advance enquiry or call Vijay.',
    };
  }

  if (status === 'available_after') {
    const afterStr = vehicle.availableAfterDateTime || '';
    const formattedAfter = formatFriendlyDateTime(afterStr);
    const afterMs = Date.parse(afterStr);
    const pickupMs = requestedPickupDateTime ? Date.parse(requestedPickupDateTime) : Number.NaN;

    if (!Number.isNaN(afterMs) && !Number.isNaN(pickupMs)) {
      if (pickupMs >= afterMs) {
        return {
          status: 'available_after',
          canPayOnlineNow: true,
          badgeText: `Available after ${formattedAfter}`,
          detailText:
            vehicle.availabilityNote?.trim() ||
            `Ready in time for your selected pickup (${formattedAfter} onwards).`,
        };
      }
      return {
        status: 'available_after',
        canPayOnlineNow: false,
        badgeText: `Available after ${formattedAfter}`,
        detailText: `Your pickup is earlier than ${formattedAfter}. Adjust Pick Date & Time to ${formattedAfter} or later to book online.`,
      };
    }

    return {
      status: 'available_after',
      canPayOnlineNow: true,
      badgeText: formattedAfter ? `Available after ${formattedAfter}` : 'Available Later Today',
      detailText:
        vehicle.availabilityNote?.trim() ||
        (formattedAfter ? `Scheduled to return by ${formattedAfter}.` : 'Returning shortly.'),
    };
  }

  return {
    status: 'available',
    canPayOnlineNow: true,
    badgeText: 'Available Now',
    detailText: vehicle.availabilityNote?.trim() || 'Ready for immediate pickup at Trichy hub.',
  };
}

export function dateRangesOverlap(
  aStartStr: string,
  aEndStr: string,
  bStartStr: string,
  bEndStr: string,
): boolean {
  const aStart = Date.parse(aStartStr);
  const aEnd = Date.parse(aEndStr);
  const bStart = Date.parse(bStartStr);
  const bEnd = Date.parse(bEndStr);
  if ([aStart, aEnd, bStart, bEnd].some((ts) => Number.isNaN(ts))) {
    return false;
  }
  return aStart < bEnd && aEnd > bStart;
}

export function evaluateDateRangeVehicleAvailability(
  vehicle: Pick<
    VehicleRecord,
    | 'id'
    | 'make'
    | 'model'
    | 'totalUnits'
    | 'availabilityStatus'
    | 'availableAfterDateTime'
    | 'availabilityNote'
  >,
  activeSlots: BookingSlotRecord[],
  requestedPickupDateTime?: string,
  requestedDropoffDateTime?: string,
): {
  totalUnits: number;
  bookedUnits: number;
  remainingUnits: number;
  isAvailableForDates: boolean;
  dateBadgeText: string;
  dateConflictMessage?: string;
} {
  const totalUnits = Math.max(1, Math.min(50, Math.round(vehicle.totalUnits || 1)));
  const manualAvail = evaluateVehicleAvailability(vehicle, requestedPickupDateTime);

  if (!manualAvail.canPayOnlineNow) {
    return {
      totalUnits,
      bookedUnits: totalUnits,
      remainingUnits: 0,
      isAvailableForDates: false,
      dateBadgeText: manualAvail.badgeText,
      dateConflictMessage: manualAvail.detailText,
    };
  }

  if (!requestedPickupDateTime || !requestedDropoffDateTime) {
    return {
      totalUnits,
      bookedUnits: 0,
      remainingUnits: totalUnits,
      isAvailableForDates: true,
      dateBadgeText: `${totalUnits} ${totalUnits === 1 ? 'Unit' : 'Units'} Available`,
    };
  }

  const normalizedLabel = `${vehicle.make} ${vehicle.model}`.trim().toLowerCase();
  const overlappingBookedUnits = activeSlots.filter((slot) => {
    if (slot.status !== 'active') return false;
    const matchesVehicle =
      slot.vehicleId === vehicle.id ||
      (Boolean(slot.vehicleLabel) && slot.vehicleLabel.trim().toLowerCase() === normalizedLabel);
    if (!matchesVehicle) return false;
    return dateRangesOverlap(
      slot.pickupDateTime,
      slot.dropoffDateTime,
      requestedPickupDateTime,
      requestedDropoffDateTime,
    );
  }).length;

  const bookedUnits = Math.min(totalUnits, overlappingBookedUnits);
  const remainingUnits = Math.max(0, totalUnits - bookedUnits);

  if (remainingUnits <= 0) {
    return {
      totalUnits,
      bookedUnits,
      remainingUnits: 0,
      isAvailableForDates: false,
      dateBadgeText: 'Booked for Selected Dates',
      dateConflictMessage: `All ${totalUnits === 1 ? 'units' : `${totalUnits} units`} of ${vehicle.make} ${vehicle.model} are already booked during your selected pickup and return dates. Please choose different dates or another available vehicle.`,
    };
  }

  return {
    totalUnits,
    bookedUnits,
    remainingUnits,
    isAvailableForDates: true,
    dateBadgeText: `${remainingUnits} ${remainingUnits === 1 ? 'Unit' : 'Units'} Available for Selected Dates`,
  };
}

