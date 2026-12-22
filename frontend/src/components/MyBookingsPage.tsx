import React, { useCallback, useEffect, useState } from 'react';
import type { User as FirebaseUser } from 'firebase/auth';
import { motion } from 'motion/react';
import {
  CalendarClock,
  Car,
  CheckCircle2,
  Clock,
  LogIn,
  MapPin,
  MessageCircle,
  Navigation,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { apiUrl } from '../lib/api';
import {
  loadCachedCustomerBookings,
  type CachedCustomerBooking,
} from '../utils/myBookingsCache';
import { formatFriendlyDateTime, formatINR } from '../utils/rental';
import { CHOREO_EASE, MaskedReveal } from './ScrollReveal';

interface MyBookingsPageProps {
  currentUser: FirebaseUser | null;
  onOpenAuthModal: (reason?: string) => void;
  onBrowseCars: () => void;
}

const STATUS_BADGE_MAP: Record<
  CachedCustomerBooking['status'],
  { label: string; className: string; icon: React.ComponentType<{ className?: string }> }
> = {
  pending: {
    label: 'Pending',
    className: 'bg-amber-500/15 text-amber-300 border-amber-400/35',
    icon: Clock,
  },
  confirmed: {
    label: 'Confirmed',
    className: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
    icon: CheckCircle2,
  },
  completed: {
    label: 'Completed',
    className: 'bg-sky-500/15 text-sky-300 border-sky-400/35',
    icon: CheckCircle2,
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-red-500/15 text-red-300 border-red-400/35',
    icon: XCircle,
  },
};

function buildGoogleMapsDirectionsUrl(pickupLocation: string): string {
  const query = pickupLocation?.trim()
    ? `${pickupLocation.trim()}, Tiruchirappalli, Tamil Nadu`
    : 'No. 305, Keelavayalur, Somarasampettai, Tiruchirappalli - 620102, Tamil Nadu';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function buildExtendOrCancelWhatsAppUrl(booking: CachedCustomerBooking): string {
  const text = `Hi GUNA Rent A Car, I would like to extend or cancel my booking.\nRef Code: ${booking.referenceCode}\nVehicle: ${booking.vehicleLabel}\nPickup: ${formatFriendlyDateTime(booking.pickupDateTime)}`;
  return `https://wa.me/919597683160?text=${encodeURIComponent(text)}`;
}

export function MyBookingsPage({
  currentUser,
  onOpenAuthModal,
  onBrowseCars,
}: MyBookingsPageProps) {
  const [bookings, setBookings] = useState<CachedCustomerBooking[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [serverConfigured, setServerConfigured] = useState(true);

  const fetchBookings = useCallback(async () => {
    if (!currentUser) {
      setBookings([]);
      return;
    }

    const email = currentUser.email || '';
    const cached = loadCachedCustomerBookings(email);
    setBookings(cached);
    setLoading(true);
    setErrorText(null);

    try {
      const idToken = await currentUser.getIdToken();
      const response = await fetch(apiUrl('/api/my-bookings'), {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setErrorText(
          cached.length > 0
            ? null
            : data.error || 'Could not refresh live booking status right now.',
        );
        return;
      }

      const data = (await response.json()) as {
        configured?: boolean;
        bookings?: CachedCustomerBooking[];
      };

      const isConfigured = data.configured !== false;
      setServerConfigured(isConfigured);

      const serverItems = Array.isArray(data.bookings) ? data.bookings : [];
      if (isConfigured) {
        // Merge server items (authoritative status) with any fresh local-only entries
        const byRef = new Map<string, CachedCustomerBooking>();
        for (const item of cached) byRef.set(item.referenceCode, item);
        for (const item of serverItems) byRef.set(item.referenceCode, item);
        const merged = Array.from(byRef.values()).sort((a, b) => {
          const ta = Date.parse(a.createdAt || a.pickupDateTime || '') || 0;
          const tb = Date.parse(b.createdAt || b.pickupDateTime || '') || 0;
          return tb - ta;
        });
        setBookings(merged);
      } else {
        setBookings(cached);
      }
    } catch {
      if (cached.length === 0) {
        setErrorText('Unable to connect right now. Showing bookings saved on this device.');
      }
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void fetchBookings();
  }, [fetchBookings]);

  return (
    <section
      data-nav-theme="dark"
      className="relative min-h-[80vh] bg-[#070707] text-[#FAF7F2] pt-28 sm:pt-32 pb-20 px-6 overflow-x-clip"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[780px] h-[280px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,146,56,0.14)_0%,transparent_70%)] blur-3xl"
      />

      <div className="relative max-w-5xl mx-auto">
        <MaskedReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs sm:text-sm font-semibold text-[#FF8A2B] tracking-wide mb-2">
              Customer Portal
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#FAF7F2]">
              My Bookings
            </h1>
            <p className="mt-2 text-sm text-[#A89E96] max-w-xl">
              Track your Pay at Pickup reservations, get pickup hub directions, or message us on
              WhatsApp to extend or cancel.
            </p>
          </div>
          {currentUser && (
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => void fetchBookings()}
                disabled={loading}
                className="btn-obsidian-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#FAF7F2] cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#FF8A2B] ${loading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={onBrowseCars}
                className="btn-amber-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                <Car className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Book Another</span>
              </button>
            </div>
          )}
        </MaskedReveal>

        {!currentUser ? (
          <div className="obsidian-bento-glow rounded-3xl p-8 sm:p-12 text-center max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[#FF8A2B] flex items-center justify-center mx-auto mb-5">
              <LogIn className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2 className="text-xl font-bold text-[#FAF7F2]">Sign in to view your bookings</h2>
            <p className="mt-2 text-sm text-[#A89E96] leading-relaxed">
              Sign in with the email address you used when booking to see your reservation status,
              pickup directions, and WhatsApp support links.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onOpenAuthModal('Sign in to view and manage your GUNA bookings.')}
                className="btn-amber-pill inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold cursor-pointer"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={onBrowseCars}
                className="btn-obsidian-pill px-6 py-3 text-sm font-semibold text-[#FAF7F2] cursor-pointer"
              >
                Browse Fleet
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            {!serverConfigured && (
              <div className="rounded-2xl bg-[#1C140E]/90 border border-[#FF8A2B]/25 px-4 py-3 text-xs text-[#E7DED4]">
                Showing bookings saved on this device for{' '}
                <strong className="text-[#FFB86C]">{currentUser.email}</strong>. Need live status
                for an older booking? Tap{' '}
                <strong className="text-[#FAF7F2]">WhatsApp</strong> at the bottom-left with your
                Ref Code.
              </div>
            )}

            {errorText && (
              <div className="rounded-2xl bg-red-500/10 border border-red-400/30 px-4 py-3 text-xs text-red-200">
                {errorText}
              </div>
            )}

            {loading && bookings.length === 0 ? (
              <div className="obsidian-bento-glow rounded-3xl p-10 text-center text-sm text-[#A89E96]">
                Loading your bookings...
              </div>
            ) : bookings.length === 0 ? (
              <div className="obsidian-bento-glow rounded-3xl p-8 sm:p-12 text-center max-w-xl mx-auto">
                <div className="w-12 h-12 rounded-2xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[#FF8A2B] flex items-center justify-center mx-auto mb-5">
                  <CalendarClock className="w-5 h-5" aria-hidden="true" />
                </div>
                <h2 className="text-xl font-bold text-[#FAF7F2]">No bookings found yet</h2>
                <p className="mt-2 text-sm text-[#A89E96] leading-relaxed">
                  Once you confirm a car with Pay at Pickup using{' '}
                  <strong className="text-[#FAF7F2]">{currentUser.email}</strong>, it will appear
                  here automatically.
                </p>
                <div className="mt-6">
                  <button
                    type="button"
                    onClick={onBrowseCars}
                    className="btn-amber-pill inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold cursor-pointer"
                  >
                    <Car className="w-4 h-4" aria-hidden="true" />
                    <span>Browse &amp; Book Cars</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5">
                {bookings.map((booking, idx) => {
                  const statusMeta = STATUS_BADGE_MAP[booking.status] || STATUS_BADGE_MAP.pending;
                  const StatusIcon = statusMeta.icon;
                  return (
                    <motion.article
                      key={booking.referenceCode}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.35, delay: Math.min(idx * 0.05, 0.25), ease: CHOREO_EASE }}
                      className="obsidian-bento-glow rounded-3xl p-6 sm:p-7"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-white/[0.08]">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2.5">
                            <span className="font-mono text-xs font-bold text-[#FFB86C] bg-[#FF8A2B]/12 border border-[#FF8A2B]/30 px-2.5 py-1 rounded-full">
                              {booking.referenceCode}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${statusMeta.className}`}
                            >
                              <StatusIcon className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{statusMeta.label}</span>
                            </span>
                          </div>
                          <h2 className="text-xl font-bold text-[#FAF7F2]">{booking.vehicleLabel}</h2>
                          <p className="text-xs sm:text-sm text-[#A89E96]">
                            {booking.packageSummary} · {booking.includedKm.toLocaleString('en-IN')}{' '}
                            km included
                          </p>
                        </div>

                        <div className="sm:text-right shrink-0">
                          <p className="text-[11px] uppercase tracking-wider text-[#8F857D]">
                            Estimated Rent
                          </p>
                          <p className="font-mono text-2xl font-bold text-[#FFB86C] tabular-nums">
                            {formatINR(booking.estimatedTotal)}
                          </p>
                          <p className="text-[11px] text-emerald-400 font-medium">
                            Pay at Pickup (Cash / UPI / Card)
                          </p>
                        </div>
                      </div>

                      <div className="py-4 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs sm:text-sm">
                        <div>
                          <p className="text-[#8F857D] text-xs mb-1">Pickup</p>
                          <p className="text-[#FAF7F2] font-medium">
                            {formatFriendlyDateTime(booking.pickupDateTime)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#8F857D] text-xs mb-1">Return</p>
                          <p className="text-[#FAF7F2] font-medium">
                            {formatFriendlyDateTime(booking.dropoffDateTime)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#8F857D] text-xs mb-1">Pickup Hub</p>
                          <p className="text-[#E7DED4] font-medium inline-flex items-start gap-1.5">
                            <MapPin
                              className="w-3.5 h-3.5 text-[#FF8A2B] mt-0.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{booking.pickupLocation}</span>
                          </p>
                        </div>
                      </div>

                      <div className="pt-4 border-t border-white/[0.08] flex flex-wrap items-center gap-3">
                        <a
                          href={buildGoogleMapsDirectionsUrl(booking.pickupLocation)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-obsidian-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#FAF7F2]"
                        >
                          <Navigation className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
                          <span>Get Directions</span>
                        </a>
                        <a
                          href={buildExtendOrCancelWhatsAppUrl(booking)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#25D366]/14 border border-[#25D366]/40 hover:border-[#25D366] text-xs font-semibold text-[#7CF0A6] hover:text-white transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Extend / Cancel on WhatsApp</span>
                        </a>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
