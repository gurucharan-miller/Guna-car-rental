import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { BadgeCheck, Camera, ExternalLink, MapPin, Quote, Star } from 'lucide-react';
import {
  CUSTOMER_REVIEWS,
  GOOGLE_REVIEW_SUMMARY,
  HAPPY_CUSTOMER_PHOTOS,
} from '../data/reviewsAndTrips';
import { resolveBackendAssetUrl } from '../lib/api';
import type { VehicleRecord } from '../types/rental';
import { VehicleEditorialVisual } from './GunaBrandMark';
import { CHOREO_EASE, MaskedReveal, SCROLL_VIEWPORT } from './ScrollReveal';

interface CustomerReviewsSectionProps {
  vehicles: VehicleRecord[];
}

function isAiStudioPresetPath(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.includes('/src/assets/images/premium_') ||
    lower.includes('/src/assets/images/car_') ||
    lower.includes('/src/assets/images/hero_')
  );
}

function getUploadedPhotoForVehicle(vehicle: VehicleRecord | undefined): string {
  if (!vehicle) return '';
  if (vehicle.primaryPhotoUrl) {
    const trimmed = vehicle.primaryPhotoUrl.trim();
    if (trimmed && !isAiStudioPresetPath(trimmed)) {
      return resolveBackendAssetUrl(trimmed);
    }
  }
  if (Array.isArray(vehicle.photos) && vehicle.photos.length > 0) {
    const ordered = [...vehicle.photos].sort(
      (a, b) => Number(Boolean(b?.isPrimary)) - Number(Boolean(a?.isPrimary)),
    );
    for (const entry of ordered) {
      const trimmed = typeof entry?.url === 'string' ? entry.url.trim() : '';
      if (trimmed && !isAiStudioPresetPath(trimmed)) {
        return resolveBackendAssetUrl(trimmed);
      }
    }
  }
  return '';
}

export const CustomerReviewsSection: React.FC<CustomerReviewsSectionProps> = ({ vehicles }) => {
  const [failedPhotoIds, setFailedPhotoIds] = useState<Record<string, boolean>>({});

  const deliveryCards = useMemo(() => {
    return HAPPY_CUSTOMER_PHOTOS.map((slot) => {
      const matchedVehicle = vehicles.find((v) => {
        const hay = `${v.make} ${v.model}`.toLowerCase();
        return hay.includes(slot.matchModel.toLowerCase());
      });
      const realPhotoUrl =
        (slot.overridePhotoUrl && slot.overridePhotoUrl.trim()) ||
        getUploadedPhotoForVehicle(matchedVehicle);

      return {
        ...slot,
        matchedVehicle,
        realPhotoUrl,
      };
    });
  }, [vehicles]);

  return (
    <section
      id="reviews"
      data-nav-theme="dark"
      className="relative py-12 sm:py-24 bg-[#070707] text-[#FAF7F2] border-t border-white/[0.08] overflow-x-clip"
    >
      {/* Subtle golden-orange ambient glow matching dark obsidian system */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[760px] h-[280px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,138,43,0.12)_0%,transparent_72%)] blur-3xl"
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6">
        {/* Section Header + Compact Google Rating Summary */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 sm:gap-6 mb-8 sm:mb-12">
          <MaskedReveal className="max-w-2xl">
            <p className="text-xs sm:text-sm font-semibold text-[#FF8A2B] tracking-wide mb-2">
              Verified Reviews &amp; Deliveries
            </p>
            <h2 className="text-2xl sm:text-3xl lg:text-5xl font-bold tracking-tight text-[#FAF7F2]">
              Loved by Trichy drivers{' '}
              <span className="text-[#8F857D]">every single trip</span>
            </h2>
            <p className="mt-3.5 text-sm sm:text-base text-[#C9BEB2] leading-relaxed">
              {GOOGLE_REVIEW_SUMMARY.subline}
            </p>
          </MaskedReveal>

          {/* Compact Google Rating Summary Card */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={SCROLL_VIEWPORT}
            transition={{ duration: 0.45, ease: CHOREO_EASE }}
            className="obsidian-bento-glow rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center gap-4 lg:shrink-0"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl bg-[#FF8A2B]/15 border border-[#FF8A2B]/35 flex flex-col items-center justify-center shrink-0">
                <span className="font-mono tabular-nums text-lg font-bold leading-none text-[#FFB86C]">
                  {GOOGLE_REVIEW_SUMMARY.rating}
                </span>
                <Star className="w-3 h-3 text-[#FF8A2B] fill-[#FF8A2B] mt-0.5" aria-hidden="true" />
              </div>
              <div>
                <div className="flex items-center gap-0.5 mb-1" aria-label="4.9 out of 5 stars">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star
                      key={i}
                      className="w-3.5 h-3.5 text-[#FFB86C] fill-[#FFB86C]"
                      aria-hidden="true"
                    />
                  ))}
                </div>
                <p className="text-xs sm:text-sm font-semibold text-[#FAF7F2]">
                  {GOOGLE_REVIEW_SUMMARY.totalLabel}
                </p>
              </div>
            </div>

            <a
              href={GOOGLE_REVIEW_SUMMARY.writeReviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-amber-pill w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <span>Write a Review on Google</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </motion.div>
        </div>

        {/* Reviews: Horizontal snap carousel on mobile, clean responsive 3-col grid on desktop */}
        <div
          className="flex md:grid md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 overflow-x-auto md:overflow-visible snap-x snap-mandatory scroll-pl-4 no-scrollbar pb-4 md:pb-0 -mx-4 px-4 sm:-mx-6 sm:px-6 md:mx-0 md:px-0"
          role="list"
          aria-label="Customer reviews"
        >
          {CUSTOMER_REVIEWS.map((review, idx) => (
            <motion.article
              key={review.id}
              role="listitem"
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={SCROLL_VIEWPORT}
              transition={{
                duration: 0.44,
                delay: Math.min(idx * 0.05, 0.25),
                ease: CHOREO_EASE,
              }}
              className="obsidian-bento hover-lift-desktop rounded-3xl p-5 sm:p-6 flex flex-col justify-between shrink-0 w-[82vw] max-w-[330px] md:w-auto md:max-w-none snap-start"
            >
              <div>
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div className="flex items-center gap-0.5" aria-label={`${review.rating} out of 5 stars`}>
                    {Array.from({ length: review.rating }).map((_, i) => (
                      <Star
                        key={i}
                        className="w-3.5 h-3.5 text-[#FFB86C] fill-[#FFB86C]"
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                  <Quote className="w-4 h-4 text-[#FF8A2B]/60 shrink-0" aria-hidden="true" />
                </div>

                <p className="text-sm text-[#E0D6CB] leading-relaxed">
                  &ldquo;{review.quote}&rdquo;
                </p>
              </div>

              <footer className="mt-5 pt-4 border-t border-white/[0.08]">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#FAF7F2] truncate">{review.name}</p>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FFB86C] whitespace-nowrap shrink-0">
                    <BadgeCheck className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
                    {review.dateLabel}
                  </span>
                </div>
                <p className="text-xs text-[#A89E96] mt-1">
                  {review.vehicle} · {review.tripRoute}
                </p>
                <p className="text-[11px] text-[#8F857D] mt-0.5">{review.packageLabel}</p>
              </footer>
            </motion.article>
          ))}
        </div>

        <p className="md:hidden mt-1 text-center text-[11px] text-[#8F857D]">
          Swipe to read more Trichy driver reviews →
        </p>

        {/* Happy Customer Deliveries Photo Strip — Powered by Real Uploaded Fleet Photos */}
        <div className="mt-16 pt-12 border-t border-white/[0.08]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF8A2B] tracking-wide mb-1.5">
                <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Happy Customer Deliveries</span>
              </p>
              <h3 className="text-xl sm:text-2xl font-bold text-[#FAF7F2]">
                On-time handovers across Trichy
              </h3>
            </div>
            <p className="text-xs text-[#8F857D] max-w-sm">
              Trichy Airport (TRZ) · Central Bus Stand · Srirangam · Thillai Nagar · Somarasampettai Hub
            </p>
          </div>

          <div className="flex gap-3.5 sm:gap-4 overflow-x-auto snap-x snap-mandatory scroll-pl-4 no-scrollbar pb-3 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
            {deliveryCards.map((photo, idx) => {
              const showRealImage = Boolean(photo.realPhotoUrl) && !failedPhotoIds[photo.id];
              return (
                <motion.figure
                  key={photo.id}
                  initial={{ opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={SCROLL_VIEWPORT}
                  transition={{
                    duration: 0.42,
                    delay: Math.min(idx * 0.04, 0.24),
                    ease: CHOREO_EASE,
                  }}
                  className="group relative rounded-2xl overflow-hidden border border-white/[0.1] bg-[#0D0A08] shrink-0 w-[66vw] max-w-[245px] sm:w-[235px] snap-start flex flex-col"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#120F0C]">
                    {showRealImage ? (
                      <img
                        src={photo.realPhotoUrl}
                        alt={photo.alt}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedPhotoIds((prev) => ({ ...prev, [photo.id]: true }))
                        }
                        className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                      />
                    ) : (
                      <VehicleEditorialVisual
                        make={photo.matchedVehicle?.make || photo.carLabel.split(' ')[0]}
                        model={
                          photo.matchedVehicle?.model ||
                          photo.carLabel.split(' ').slice(1).join(' ')
                        }
                        category={photo.matchedVehicle?.category || 'Compact SUV'}
                        seatingCapacity={photo.matchedVehicle?.seatingCapacity || 0}
                      />
                    )}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-[#0A0806] to-transparent"
                    />
                  </div>
                  <figcaption className="p-3.5 relative bg-[#0A0806] flex-1">
                    <p className="text-xs font-semibold text-[#FAF7F2] truncate">{photo.carLabel}</p>
                    <p className="text-[11px] text-[#C9BEB2] truncate mt-0.5">{photo.caption}</p>
                    <p className="inline-flex items-center gap-1 text-[10px] text-[#FFB86C] mt-1">
                      <MapPin className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{photo.location}</span>
                    </p>
                  </figcaption>
                </motion.figure>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
