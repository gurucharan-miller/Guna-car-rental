export interface CachedCustomerBooking {
  referenceCode: string;
  vehicleLabel: string;
  packageSummary: string;
  includedKm: number;
  pickupLocation: string;
  pickupDateTime: string;
  dropoffDateTime: string;
  estimatedTotal: number;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  notes?: string;
  createdAt?: string;
}

const STORAGE_PREFIX = 'guna_my_bookings_v1:';
const MAX_CACHED_BOOKINGS = 25;

function getKey(email: string): string {
  return `${STORAGE_PREFIX}${email.trim().toLowerCase()}`;
}

export function loadCachedCustomerBookings(email: string | null | undefined): CachedCustomerBooking[] {
  if (!email) return [];
  try {
    const raw = window.localStorage.getItem(getKey(email));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CachedCustomerBooking =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as CachedCustomerBooking).referenceCode === 'string',
    );
  } catch {
    return [];
  }
}

export function saveCachedCustomerBooking(
  email: string | null | undefined,
  booking: CachedCustomerBooking,
): void {
  if (!email || !booking.referenceCode) return;
  try {
    const existing = loadCachedCustomerBookings(email);
    const deduped = [
      booking,
      ...existing.filter((b) => b.referenceCode !== booking.referenceCode),
    ].slice(0, MAX_CACHED_BOOKINGS);
    window.localStorage.setItem(getKey(email), JSON.stringify(deduped));
  } catch {
    // Ignore storage quota or privacy-mode errors safely.
  }
}
