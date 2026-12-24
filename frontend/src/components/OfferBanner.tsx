import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { apiUrl } from '../lib/api';

export interface OfferBannerConfig {
  enabled: boolean;
  message: string;
  ctaLabel: string;
  updatedAt?: string;
}

export const OFFER_BANNER_STORAGE_KEY = 'guna_offer_banner_v1';
const DISMISS_SESSION_KEY = 'guna_offer_banner_dismissed_v1';

export const DEFAULT_OFFER_BANNER: OfferBannerConfig = {
  enabled: true,
  message:
    '🎉 New Year & Pongal Self-Drive Bookings Open — Flat 10% OFF on 4+ Days! Book with Pay at Pickup.',
  ctaLabel: 'Book Now',
};

export function readCachedOfferBanner(): OfferBannerConfig | null {
  try {
    const raw = window.localStorage.getItem(OFFER_BANNER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfferBannerConfig>;
    if (typeof parsed.enabled !== 'boolean') return null;
    const message = typeof parsed.message === 'string' ? parsed.message.trim() : '';
    const ctaLabel = typeof parsed.ctaLabel === 'string' ? parsed.ctaLabel.trim() : '';
    return {
      enabled: parsed.enabled,
      message: message || DEFAULT_OFFER_BANNER.message,
      ctaLabel: ctaLabel || DEFAULT_OFFER_BANNER.ctaLabel,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
  } catch {
    return null;
  }
}

export function writeCachedOfferBanner(config: OfferBannerConfig): void {
  try {
    window.localStorage.setItem(OFFER_BANNER_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

interface OfferBannerProps {
  onBookNow: () => void;
  onHeightChange: (heightPx: number) => void;
}

export function OfferBanner({ onBookNow, onHeightChange }: OfferBannerProps) {
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const [config, setConfig] = useState<OfferBannerConfig>(() => {
    return readCachedOfferBanner() ?? DEFAULT_OFFER_BANNER;
  });
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem(DISMISS_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    let active = true;

    const loadBanner = async () => {
      try {
        const res = await fetch(apiUrl('/api/offer-banner'), { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as Partial<OfferBannerConfig>;
        if (!active || typeof data.enabled !== 'boolean') return;
        const next: OfferBannerConfig = {
          enabled: data.enabled,
          message:
            typeof data.message === 'string' && data.message.trim()
              ? data.message.trim()
              : DEFAULT_OFFER_BANNER.message,
          ctaLabel:
            typeof data.ctaLabel === 'string' && data.ctaLabel.trim()
              ? data.ctaLabel.trim()
              : DEFAULT_OFFER_BANNER.ctaLabel,
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
        };
        setConfig(next);
        writeCachedOfferBanner(next);
      } catch {
        // Keep cached or default banner gracefully
      }
    };

    void loadBanner();

    const onCustomUpdate = (event: Event) => {
      const detail = (event as CustomEvent<OfferBannerConfig>).detail;
      if (detail && typeof detail.enabled === 'boolean') {
        setConfig(detail);
        writeCachedOfferBanner(detail);
      }
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === OFFER_BANNER_STORAGE_KEY) {
        const cached = readCachedOfferBanner();
        if (cached) setConfig(cached);
      }
    };

    window.addEventListener('guna:offer-banner-updated', onCustomUpdate);
    window.addEventListener('storage', onStorage);
    return () => {
      active = false;
      window.removeEventListener('guna:offer-banner-updated', onCustomUpdate);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const isVisible = config.enabled && !dismissed && Boolean(config.message.trim());

  useEffect(() => {
    if (!isVisible) {
      onHeightChange(0);
      return;
    }

    const node = bannerRef.current;
    if (!node) return;

    const reportHeight = () => {
      const nextHeight = Math.ceil(node.getBoundingClientRect().height);
      onHeightChange(nextHeight);
    };

    reportHeight();

    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(reportHeight);
      observer.observe(node);
      return () => {
        observer.disconnect();
      };
    }

    window.addEventListener('resize', reportHeight, { passive: true });
    return () => {
      window.removeEventListener('resize', reportHeight);
    };
  }, [isVisible, config.message, config.ctaLabel, onHeightChange]);

  useEffect(() => {
    return () => {
      onHeightChange(0);
    };
  }, [onHeightChange]);

  if (!isVisible) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
    } catch {
      // Ignore sessionStorage errors
    }
  };

  return (
    <div
      ref={bannerRef}
      role="region"
      aria-label="Seasonal offer announcement"
      className="fixed top-0 inset-x-0 z-50 bg-[#070707] border-b border-[#FF8A2B]/35 text-[#FAF7F2] shadow-[0_6px_24px_-12px_rgba(242,107,29,0.45)]"
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-1.5 sm:py-2 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex-1 min-w-0 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-center">
          <p className="text-[11px] sm:text-xs font-medium text-[#F5ECE2] leading-tight line-clamp-2 sm:line-clamp-none">
            <span className="text-[#FFB86C] font-semibold">{config.message}</span>
          </p>
          <button
            type="button"
            onClick={onBookNow}
            className="inline-flex items-center gap-1 px-2.5 py-0.5 sm:py-1 rounded-full text-[11px] font-semibold bg-[#FF8A2B] hover:bg-[#FF9D42] text-[#070707] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{config.ctaLabel.replace(/\s*→\s*$/, '') || 'Book Now'}</span>
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Dismiss offer banner"
          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] sm:min-w-[28px] sm:min-h-[28px] -mr-1 rounded-full text-[#A89E96] hover:text-[#FAF7F2] hover:bg-white/10 transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
