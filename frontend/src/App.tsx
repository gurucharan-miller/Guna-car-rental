import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'motion/react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  ChevronDown,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Navigation,
  Phone,
  User as UserIcon,
  X,
} from 'lucide-react';
import {
  AirportPickupStrip,
  type AirportPickupSubmission,
} from './components/AirportPickupStrip';
import { BrandPreloader } from './components/BrandPreloader';
import {
  COMPLIANCE_ROUTES,
  CompliancePage,
  getCompliancePageFromLocation,
} from './components/CompliancePage';
import { CustomerAuthModal } from './components/CustomerAuthModal';
import { CustomerReviewsSection } from './components/CustomerReviewsSection';
import { FleetSection } from './components/FleetSection';
import { FloatingAiAssistant } from './components/FloatingAiAssistant';
import { FloatingWhatsAppButton } from './components/FloatingWhatsAppButton';
import { GunaLogoMark } from './components/GunaBrandMark';
import { HeroShowcase } from './components/HeroShowcase';
import { MyBookingsPage } from './components/MyBookingsPage';
import { OfferBanner } from './components/OfferBanner';
import { OutstationTripCalculator } from './components/OutstationTripCalculator';
import { PolicyModal, type PolicyDocumentType } from './components/PolicyModal';
import { RatesTermsSection } from './components/RatesTermsSection';
import {
  SEO_LANDING_ROUTES,
  SEO_LANDING_ROUTE_LIST,
  SeoLandingPage,
  type SeoLandingPageKey,
} from './components/SeoLandingPage';
import {
  CHOREO_EASE,
  MaskedReveal,
  SCROLL_VIEWPORT,
  ScrollProgressBar,
  StaggerReveal,
  useIsDesktop,
} from './components/ScrollReveal';
import {
  BUSINESS_INFO,
  CONFIRMED_FLEET_PRESETS,
  DESTINATIONS_FROM_TRICHY,
  FAQ_ITEMS,
  PICKUP_LOCATIONS,
} from './data/fleetPresets';
import { apiUrl } from './lib/api';
import { auth, logOut } from './lib/firebase';
import type { CarSearchCriteria, VehicleRecord } from './types/rental';
import { getDefaultDateTimeRange } from './utils/rental';

const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);

type StorefrontPage = 'home' | 'cars' | 'rates' | 'my-bookings' | SeoLandingPageKey;

function getStorefrontPageFromPath(pathname: string): StorefrontPage {
  const normalized = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (normalized === '/cars' || normalized === '/fleet') return 'cars';
  if (normalized === '/rates' || normalized === '/tariff') return 'rates';
  if (normalized === '/my-bookings' || normalized === '/bookings') return 'my-bookings';
  if (normalized === '/trichy-airport-self-drive-cars') return 'airport-trz';
  if (normalized === '/7-seater-car-rental-trichy') return 'seven-seater';
  if (normalized === '/outstation-self-drive-trichy') return 'outstation';
  return 'home';
}

function isAdminRoute(pathname: string, hash: string): boolean {
  return pathname.startsWith('/admin') || hash.startsWith('#/admin');
}

function getInitialAdminTab(pathname: string, hash: string): 'fleet' | 'enquiries' {
  const combined = `${pathname} ${hash}`.toLowerCase();
  return combined.includes('enquir') ? 'enquiries' : 'fleet';
}

const HOW_IT_WORKS_STEPS = [
  {
    number: '01',
    title: 'Search Package, Seater & Dates',
    description:
      'Pick Half Day, Daily, Weekly, or Monthly package, choose 5 or 7 seater, pickup hub, and dates to reveal matching cars and live pricing.',
  },
  {
    number: '02',
    title: 'Confirm Booking — Pay at Pickup',
    description:
      'Reserve your car directly on the site and pay the rental fare at the pickup hub via Cash, UPI, or Card.',
  },
  {
    number: '03',
    title: 'Verify Original Documents at Delivery',
    description:
      'Present your original Driving Licence & original Aadhaar card (or IDP + Passport for foreign nationals), original Ration Card or Passport, and either a ₹10,000 refundable deposit or a two-wheeler with original RC.',
  },
  {
    number: '04',
    title: 'Drive Freely & Settle FASTag on Return',
    description:
      'Take the wheel across Tamil Nadu and Kerala on your own schedule. Distance beyond 300 kms per 24 hours (₹6–₹8/km by model) and FASTag tolls are settled clearly at return.',
  },
];

function HowItWorksStepsGrid() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 78%', 'end 68%'],
  });
  const lineProgress = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 26,
    restDelta: 0.001,
  });

  return (
    <div ref={containerRef} className="relative mb-24">
      {/* Desktop Horizontal Scroll-Driven Connector Track (lg+) */}
      <div
        aria-hidden="true"
        className="hidden lg:block pointer-events-none absolute top-[46px] left-[8%] right-[8%] h-[2px] rounded-full bg-white/[0.08] overflow-hidden"
      >
        <motion.div
          style={{ scaleX: prefersReducedMotion ? 1 : lineProgress }}
          className="h-full w-full origin-left bg-gradient-to-r from-[#C94808] via-[#F2741F] to-[#F5D01A] shadow-[0_0_12px_rgba(242,116,31,0.7)]"
        />
      </div>

      {/* Mobile / Tablet Vertical Scroll-Driven Rail (< lg) */}
      <div
        aria-hidden="true"
        className="lg:hidden pointer-events-none absolute top-6 bottom-6 left-4 w-[2px] rounded-full bg-white/[0.08] overflow-hidden"
      >
        <motion.div
          style={{ scaleY: prefersReducedMotion ? 1 : lineProgress }}
          className="w-full h-full origin-top bg-gradient-to-b from-[#C94808] via-[#F2741F] to-[#F5D01A] shadow-[0_0_10px_rgba(242,116,31,0.65)]"
        />
      </div>

      <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 pl-9 lg:pl-0">
        {HOW_IT_WORKS_STEPS.map((step, idx) => (
          <motion.div
            key={step.number}
            initial={{ opacity: 0, y: 20, scale: 0.985 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={SCROLL_VIEWPORT}
            transition={{
              duration: 0.48,
              delay: Math.min(idx * 0.07, 0.24),
              ease: CHOREO_EASE,
            }}
            className="obsidian-bento-glow hover-lift-desktop rounded-3xl p-6 flex flex-col"
          >
            <div className="w-11 h-11 rounded-full bg-gradient-to-b from-[#FF9D42]/28 to-[#C94808]/12 border border-[#FF8A2B]/45 shadow-[0_0_24px_-4px_rgba(242,107,29,0.65)] flex items-center justify-center mb-5">
              <span className="font-mono tabular-nums text-xs font-bold text-[#FFB86C]">
                {step.number}
              </span>
            </div>
            <h3 className="text-base font-bold text-[#FAF7F2] mb-2">{step.title}</h3>
            <p className="text-sm text-[#A89E96] leading-relaxed">{step.description}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

function ContactHorizonBanner({ children }: { children: React.ReactNode }) {
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const isDesktop = useIsDesktop();
  const prefersReducedMotion = useReducedMotion();
  const enableGlowShift = isDesktop && !prefersReducedMotion;

  const { scrollYProgress } = useScroll({
    target: bannerRef,
    offset: ['start end', 'end start'],
  });
  const glowOpacity = useTransform(
    scrollYProgress,
    [0, 0.5, 1],
    enableGlowShift ? [0.45, 1, 0.65] : [0.85, 0.85, 0.85],
  );

  return (
    <motion.div
      ref={bannerRef}
      initial={{ opacity: 0, y: 22, scale: 0.985 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={SCROLL_VIEWPORT}
      transition={{ duration: 0.58, ease: CHOREO_EASE }}
      className="relative obsidian-horizon-cta rounded-3xl px-6 py-14 sm:px-12 sm:py-20 text-center overflow-hidden"
    >
      <motion.div
        aria-hidden="true"
        style={{ opacity: glowOpacity }}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-[radial-gradient(ellipse_70%_80%_at_50%_100%,rgba(255,154,62,0.34)_0%,transparent_76%)]"
      />
      <div className="relative z-10">{children}</div>
    </motion.div>
  );
}

export default function App() {
  const [routePath, setRoutePath] = useState<string>(() => window.location.pathname || '/');
  const [routeHash, setRouteHash] = useState<string>(() => window.location.hash || '');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [navTheme, setNavTheme] = useState<'dark' | 'light'>('dark');

  const [vehicles, setVehicles] = useState<VehicleRecord[]>(CONFIRMED_FLEET_PRESETS);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    CONFIRMED_FLEET_PRESETS[0].id,
  );
  const [searchCriteria, setSearchCriteria] = useState<CarSearchCriteria>(() => {
    const range = getDefaultDateTimeRange('daily');
    return {
      rentPackage: 'daily',
      seater: 'all',
      pickupLocation: PICKUP_LOCATIONS[0],
      pickupDateTime: range.pickup,
      dropoffDateTime: range.dropoff,
    };
  });
  const [prefilledNote, setPrefilledNote] = useState<string>('');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [activePolicy, setActivePolicy] = useState<PolicyDocumentType | null>(null);
  const [customerUser, setCustomerUser] = useState<FirebaseUser | null>(null);
  const [authProfileTick, setAuthProfileTick] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalReason, setAuthModalReason] = useState<string | null>(null);
  const [autoSearchSignal, setAutoSearchSignal] = useState(0);
  const [postAuthBookingSignal, setPostAuthBookingSignal] = useState(0);
  const [offerBannerOffset, setOfferBannerOffset] = useState(0);
  const pendingSectionRef = useRef<string | null>(null);
  const pendingPostAuthActionRef = useRef<(() => void) | null>(null);
  const pendingBookingVehicleIdRef = useRef<string | null>(null);

  const storefrontPage = getStorefrontPageFromPath(routePath);
  const customerDisplayName = authProfileTick >= 0 ? customerUser?.displayName || '' : '';

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setCustomerUser(nextUser);
      setAuthProfileTick((t) => t + 1);
      if (nextUser && pendingPostAuthActionRef.current) {
        const pending = pendingPostAuthActionRef.current;
        pendingPostAuthActionRef.current = null;
        pending();
      }
    });
    return () => unsubscribe();
  }, []);

  const openAuthModal = useCallback((reason?: string) => {
    setAuthModalReason(reason ?? null);
    setAuthModalOpen(true);
    setMobileMenuOpen(false);
  }, []);

  const handleCustomerSignOut = useCallback(async () => {
    try {
      await logOut();
    } catch {
      // Ignore transient sign-out errors
    }
    setMobileMenuOpen(false);
  }, []);

  useEffect(() => {
    const syncLocation = () => {
      const nextPath = window.location.pathname || '/';
      const nextHash = window.location.hash || '';
      setRoutePath(nextPath);
      setRouteHash(nextHash);
      if (!nextHash) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    window.addEventListener('popstate', syncLocation);
    window.addEventListener('hashchange', syncLocation);

    // Cache themed section elements & throttle scroll probes via requestAnimationFrame
    let themedBlocks: HTMLElement[] = [];
    let rafPending = false;

    const evaluateNav = () => {
      rafPending = false;
      const nextScrolled = window.scrollY > 32;
      setIsScrolled((prev) => (prev === nextScrolled ? prev : nextScrolled));

      themedBlocks = Array.from(document.querySelectorAll<HTMLElement>('[data-nav-theme]'));
      const probeY = 56 + offerBannerOffset;
      let detected: 'dark' | 'light' = storefrontPage === 'cars' ? 'light' : 'dark';
      for (const block of themedBlocks) {
        const rect = block.getBoundingClientRect();
        if (rect.top <= probeY && rect.bottom > probeY) {
          detected = block.dataset.navTheme === 'light' ? 'light' : 'dark';
          break;
        }
      }
      setNavTheme((prev) => (prev === detected ? prev : detected));
    };

    const onScrollOrResize = () => {
      if (rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(evaluateNav);
    };

    evaluateNav();
    const initialFrame = window.requestAnimationFrame(evaluateNav);
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    return () => {
      window.cancelAnimationFrame(initialFrame);
      window.removeEventListener('popstate', syncLocation);
      window.removeEventListener('hashchange', syncLocation);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [routePath, routeHash, storefrontPage, offerBannerOffset]);

  useEffect(() => {
    if (storefrontPage !== 'home') return;
    const hashTarget =
      routeHash && !routeHash.startsWith('#/') ? routeHash.replace(/^#/, '') : null;
    const targetId = pendingSectionRef.current || hashTarget;
    if (!targetId) return;
    pendingSectionRef.current = null;
    const frameId = window.requestAnimationFrame(() => {
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [storefrontPage, routePath, routeHash]);

  useEffect(() => {
    const cleanPath = routePath === '/' ? '/' : routePath.replace(/\/+$/, '');
    const canonicalOrigin = window.location.hostname.includes('gunacars.com')
      ? 'https://www.gunacars.com'
      : window.location.origin;
    const fullUrl = `${canonicalOrigin}${cleanPath}`;
    let canonicalEl = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.rel = 'canonical';
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.href = fullUrl;

    let ogUrlEl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    if (!ogUrlEl) {
      ogUrlEl = document.createElement('meta');
      ogUrlEl.setAttribute('property', 'og:url');
      document.head.appendChild(ogUrlEl);
    }
    ogUrlEl.content = fullUrl;

    const compliance = getCompliancePageFromLocation(routePath, routeHash);
    const defaultDescription =
      'Self-drive car rental in Tiruchirappalli (Trichy) at TRZ Airport, Srirangam & Thillai Nagar. Book Fronx, Ertiga, Bolero, Baleno, Magnite, Dzire & Triber.';
    let pageTitle = 'Guna Self Drive Car Rental Trichy | GUNA Rent A Car';
    let pageDescription = defaultDescription;

    if (compliance === 'about') {
      pageTitle = 'About Us | GUNA Rent A Car Trichy';
    } else if (compliance === 'terms') {
      pageTitle = 'Terms & Conditions | GUNA Rent A Car Trichy';
    } else if (compliance === 'privacy') {
      pageTitle = 'Privacy Policy | GUNA Rent A Car Trichy';
    } else if (compliance === 'refund') {
      pageTitle = 'Refund & Cancellation Policy | GUNA Rent A Car Trichy';
    } else if (isAdminRoute(routePath, routeHash)) {
      pageTitle = 'Admin Portal | GUNA Rent A Car';
    } else if (storefrontPage === 'cars') {
      pageTitle = 'Book Self-Drive Cars in Trichy | GUNA Rent A Car';
    } else if (storefrontPage === 'rates') {
      pageTitle = 'Car Rental Rates in Trichy | GUNA Rent A Car';
    } else if (storefrontPage === 'my-bookings') {
      pageTitle = 'My Bookings | GUNA Rent A Car Trichy';
    } else if (storefrontPage in SEO_LANDING_ROUTES) {
      const seoMeta = SEO_LANDING_ROUTES[storefrontPage as SeoLandingPageKey];
      pageTitle = seoMeta.title;
      pageDescription = seoMeta.description;
    }

    document.title = pageTitle;

    let descEl = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!descEl) {
      descEl = document.createElement('meta');
      descEl.name = 'description';
      document.head.appendChild(descEl);
    }
    descEl.content = pageDescription;

    let ogTitleEl = document.querySelector<HTMLMetaElement>('meta[property="og:title"]');
    if (ogTitleEl) ogTitleEl.content = pageTitle;

    let ogDescEl = document.querySelector<HTMLMetaElement>('meta[property="og:description"]');
    if (ogDescEl) ogDescEl.content = pageDescription;
  }, [routePath, routeHash, storefrontPage]);

  const navigate = useCallback((path: string) => {
    pendingSectionRef.current = null;
    window.history.pushState({}, '', path);
    setRoutePath(path);
    setRouteHash('');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateToHomeSection = useCallback(
    (sectionId: string) => {
      setMobileMenuOpen(false);
      const isHome =
        !isAdminRoute(routePath, routeHash) &&
        !getCompliancePageFromLocation(routePath, routeHash) &&
        getStorefrontPageFromPath(routePath) === 'home';

      if (isHome) {
        window.history.replaceState({}, '', `/#${sectionId}`);
        setRouteHash(`#${sectionId}`);
        const el = document.getElementById(sectionId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
        return;
      }

      pendingSectionRef.current = sectionId;
      window.history.pushState({}, '', `/#${sectionId}`);
      setRoutePath('/');
      setRouteHash(`#${sectionId}`);
    },
    [routePath, routeHash],
  );

  const loadPublishedFleet = useCallback(async () => {
    try {
      const response = await fetch(apiUrl('/api/vehicles'));
      if (!response.ok) {
        setVehicles(CONFIRMED_FLEET_PRESETS);
        return;
      }
      const data = (await response.json()) as { vehicles?: VehicleRecord[] };
      const liveVehicles = Array.isArray(data.vehicles) ? data.vehicles : [];
      if (liveVehicles.length > 0) {
        setVehicles(liveVehicles);
        setSelectedVehicleId((prev) =>
          liveVehicles.some((v) => v.id === prev) ? prev : liveVehicles[0].id,
        );
      } else {
        setVehicles(CONFIRMED_FLEET_PRESETS);
      }
    } catch {
      setVehicles(CONFIRMED_FLEET_PRESETS);
    }
  }, []);

  useEffect(() => {
    void loadPublishedFleet();
  }, [loadPublishedFleet]);

  const requestAuthForBooking = useCallback(
    (vehicleId: string, reason?: string) => {
      pendingBookingVehicleIdRef.current = vehicleId;
      setSelectedVehicleId(vehicleId);
      pendingPostAuthActionRef.current = () => {
        const preservedId = pendingBookingVehicleIdRef.current ?? vehicleId;
        pendingBookingVehicleIdRef.current = null;
        setSelectedVehicleId(preservedId);
        navigate('/cars');
        setPostAuthBookingSignal((s) => s + 1);
      };
      openAuthModal(
        reason || 'Sign in or create a free customer account to complete your car booking.',
      );
    },
    [navigate, openAuthModal],
  );

  function scrollToBooking(vehicleId?: string, note?: string) {
    if (vehicleId) setSelectedVehicleId(vehicleId);
    if (note !== undefined) setPrefilledNote(note);
    navigate('/cars');
    setAutoSearchSignal((s) => s + 1);
  }

  function handleCheckAvailabilityFromTariff(vehicle: VehicleRecord) {
    const isSevenSeater =
      vehicle.seatingCapacity >= 7 || vehicle.category.includes('7-Seater');
    setSearchCriteria((prev) => ({
      ...prev,
      seater: isSevenSeater ? '7' : '5',
    }));
    setSelectedVehicleId(vehicle.id);
    navigate('/cars');
    setAutoSearchSignal((s) => s + 1);
  }

  function handleAirportPickupSubmit({
    vehicleId,
    pickupDateTime,
    flightNumber,
  }: AirportPickupSubmission) {
    const range = getDefaultDateTimeRange('daily', pickupDateTime);
    setSelectedVehicleId(vehicleId);
    setSearchCriteria((prev) => ({
      ...prev,
      rentPackage: 'daily',
      seater: 'all',
      pickupLocation: PICKUP_LOCATIONS[1],
      pickupDateTime: range.pickup,
      dropoffDateTime: range.dropoff,
    }));
    const trimmedFlight = flightNumber.trim();
    setPrefilledNote(
      trimmedFlight
        ? `Flight: ${trimmedFlight} — Trichy Airport (TRZ) pickup`
        : 'Trichy Airport (TRZ) pickup',
    );
    navigate('/cars');
    setAutoSearchSignal((s) => s + 1);
  }

  if (isAdminRoute(routePath, routeHash)) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#050403] text-[#A89E96] flex items-center justify-center text-sm">
            Loading GUNA Admin Portal...
          </div>
        }
      >
        <AdminDashboard
          initialTab={getInitialAdminTab(routePath, routeHash)}
          onBackToHome={() => navigate('/')}
          onVehiclesChanged={() => void loadPublishedFleet()}
        />
      </Suspense>
    );
  }

  const compliancePage = getCompliancePageFromLocation(routePath, routeHash);
  if (compliancePage) {
    return <CompliancePage pageType={compliancePage} onNavigate={navigate} />;
  }

  function handleInternalLinkClick(e: React.MouseEvent<HTMLAnchorElement>, path: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(path);
  }

  function handleSectionLinkClick(e: React.MouseEvent<HTMLAnchorElement>, sectionId: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigateToHomeSection(sectionId);
  }

  const isLightNav = navTheme === 'light';

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#050403] text-[#FAF7F2] overflow-x-hidden">
        {/* Top 2.5px GPU-Composited Scroll Reading Progress Bar */}
        <ScrollProgressBar />

        {/* Non-blocking <1.2s Branded Initial Entrance Screen */}
        <BrandPreloader />

        {/* Toggleable Festival / Seasonal Offer Banner (excluded on /admin routes) */}
        <OfferBanner
          onBookNow={() => navigate('/cars')}
          onHeightChange={setOfferBannerOffset}
        />

      {/* Adaptive Glass Pill Top Bar: strictly 3 zones separated by gap-8 */}
      <header
        style={{ top: offerBannerOffset }}
        className={`fixed inset-x-0 z-40 transition-all duration-300 ${
          isScrolled ? 'px-3 sm:px-6 pt-3' : 'px-0 pt-0'
        }`}
      >
        <div
          className={`mx-auto transition-all duration-300 ${
            isScrolled
              ? `max-w-5xl rounded-full px-4 sm:px-6 h-14 sm:h-16 ${
                  isLightNav ? 'nav-pill-light' : 'nav-pill-dark'
                }`
              : `max-w-7xl px-4 sm:px-8 h-16 sm:h-20 ${
                  isLightNav
                    ? 'bg-[#FAFAFA]/92 backdrop-blur-md border-b border-black/[0.06]'
                    : mobileMenuOpen
                      ? 'bg-[#050403]/92 backdrop-blur-md border-b border-[#FF8A2B]/15'
                      : 'bg-gradient-to-b from-[#050403]/85 via-[#050403]/35 to-transparent'
                }`
          } flex items-center justify-between gap-4 sm:gap-8`}
        >
          {/* Zone 1: Single-element Official GUNA Logo Mark */}
          <a
            href="/"
            onClick={(e) => handleInternalLinkClick(e, '/')}
            className="whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF8A2B] rounded-full"
            aria-label="GUNA Rent A Car Home"
          >
            <GunaLogoMark inverted={!isLightNav} size={isScrolled ? 'sm' : 'md'} />
          </a>

          {/* Zone 2: Multi-page nav links with active-page highlighting */}
          <nav
            aria-label="Primary navigation"
            className={`hidden md:flex items-center gap-7 text-sm font-medium transition-colors duration-200 ${
              isLightNav ? 'text-[#2B2520]' : 'text-[#E7DED4]/85'
            }`}
          >
            <a
              href="/"
              onClick={(e) => handleInternalLinkClick(e, '/')}
              aria-current={storefrontPage === 'home' ? 'page' : undefined}
              className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                storefrontPage === 'home'
                  ? isLightNav
                    ? 'text-[#D95B0E] font-semibold'
                    : 'text-[#FFB86C] font-semibold'
                  : isLightNav
                    ? 'hover:text-[#D95B0E]'
                    : 'hover:text-[#FFB86C]'
              }`}
            >
              Home
              {storefrontPage === 'home' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-gradient-to-r from-[#F2741F] to-[#F5D01A]"
                />
              )}
            </a>
            <a
              href="/cars"
              onClick={(e) => handleInternalLinkClick(e, '/cars')}
              aria-current={storefrontPage === 'cars' ? 'page' : undefined}
              className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                storefrontPage === 'cars'
                  ? isLightNav
                    ? 'text-[#D95B0E] font-semibold'
                    : 'text-[#FFB86C] font-semibold'
                  : isLightNav
                    ? 'hover:text-[#D95B0E]'
                    : 'hover:text-[#FFB86C]'
              }`}
            >
              Search Cars
              {storefrontPage === 'cars' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-gradient-to-r from-[#F2741F] to-[#F5D01A]"
                />
              )}
            </a>
            <a
              href="/rates"
              onClick={(e) => handleInternalLinkClick(e, '/rates')}
              aria-current={storefrontPage === 'rates' ? 'page' : undefined}
              className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                storefrontPage === 'rates'
                  ? isLightNav
                    ? 'text-[#D95B0E] font-semibold'
                    : 'text-[#FFB86C] font-semibold'
                  : isLightNav
                    ? 'hover:text-[#D95B0E]'
                    : 'hover:text-[#FFB86C]'
              }`}
            >
              Rates &amp; Terms
              {storefrontPage === 'rates' && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-gradient-to-r from-[#F2741F] to-[#F5D01A]"
                />
              )}
            </a>
            <a
              href="/#contact"
              onClick={(e) => handleSectionLinkClick(e, 'contact')}
              className={`py-1 ${
                isLightNav ? 'hover:text-[#D95B0E]' : 'hover:text-[#FFB86C]'
              } transition-colors whitespace-nowrap shrink-0`}
            >
              Contact
            </a>
            {customerUser && (
              <a
                href="/my-bookings"
                onClick={(e) => handleInternalLinkClick(e, '/my-bookings')}
                aria-current={storefrontPage === 'my-bookings' ? 'page' : undefined}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                  storefrontPage === 'my-bookings'
                    ? isLightNav
                      ? 'text-[#D95B0E] font-semibold'
                      : 'text-[#FFB86C] font-semibold'
                    : isLightNav
                      ? 'hover:text-[#D95B0E]'
                      : 'hover:text-[#FFB86C]'
                }`}
              >
                My Bookings
                {storefrontPage === 'my-bookings' && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-gradient-to-r from-[#F2741F] to-[#F5D01A]"
                  />
                )}
              </a>
            )}
          </nav>

          {/* Zone 3: Customer auth control + Book Now CTA */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {customerUser ? (
              <div
                className={`hidden sm:inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-full border text-xs ${
                  isLightNav
                    ? 'bg-white/90 border-black/[0.1] text-[#1C1714]'
                    : 'bg-white/[0.06] border-white/[0.14] text-[#FAF7F2]'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-[#FF8A2B]/20 text-[#E86614] flex items-center justify-center shrink-0">
                  <UserIcon className="w-3 h-3" aria-hidden="true" />
                </span>
                <span className="max-w-[110px] truncate font-medium">
                  {customerDisplayName.split(' ')[0] ||
                    customerUser.email?.split('@')[0] ||
                    'Account'}
                </span>
                <button
                  type="button"
                  onClick={() => void handleCustomerSignOut()}
                  aria-label="Sign out"
                  title="Sign Out"
                  className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold transition-colors cursor-pointer ${
                    isLightNav
                      ? 'bg-black/[0.05] hover:bg-black/[0.1] text-[#4A433E]'
                      : 'bg-white/[0.08] hover:bg-white/[0.15] text-[#D8CFC7]'
                  }`}
                >
                  <LogOut className="w-3 h-3" aria-hidden="true" />
                  <span className="hidden lg:inline">Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal()}
                className={`hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                  isLightNav
                    ? 'bg-white/90 border-black/[0.12] text-[#1C1714] hover:border-[#E86614] hover:text-[#D95B0E]'
                    : 'bg-white/[0.05] border-white/[0.14] text-[#E7DED4] hover:border-[#FF8A2B]/60 hover:text-white'
                }`}
              >
                <LogIn className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
                <span>Sign In</span>
              </button>
            )}
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => navigate('/cars')}
              className="btn-amber-pill hidden sm:inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold tracking-wide whitespace-nowrap shrink-0 cursor-pointer"
            >
              Book Now
            </motion.button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className={`md:hidden p-2 rounded-lg cursor-pointer transition-colors ${
                isLightNav
                  ? 'text-[#16120F] hover:text-[#D95B0E]'
                  : 'text-[#E7DED4] hover:text-[#FAF7F2]'
              }`}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileMenuOpen && (
            <>
              <motion.div
                key="mobile-menu-backdrop"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setMobileMenuOpen(false)}
                aria-hidden="true"
                className="md:hidden fixed inset-0 z-30 bg-black/55 backdrop-blur-[2px]"
              />
              <motion.div
                key="mobile-menu-panel"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2 }}
                className={`md:hidden relative z-40 mt-2 mx-3 sm:mx-auto max-w-5xl rounded-2xl px-4 py-4 space-y-3 border ${
                  isLightNav
                    ? 'bg-white/98 backdrop-blur-md border-black/[0.08] text-[#16120F] shadow-xl'
                    : 'bg-[#0C0907]/98 backdrop-blur-md border-[#FF8A2B]/22 text-[#E7DED4] shadow-2xl'
                }`}
              >
                <div className="flex flex-col space-y-1 text-sm font-medium">
                  <a
                    href="/"
                    onClick={(e) => handleInternalLinkClick(e, '/')}
                    aria-current={storefrontPage === 'home' ? 'page' : undefined}
                    className={`min-h-[44px] flex items-center py-2 px-3.5 rounded-xl transition-colors ${
                      storefrontPage === 'home'
                        ? isLightNav
                          ? 'bg-[#FFF3E8] text-[#D95B0E] font-semibold'
                          : 'bg-[#FF8A2B]/14 text-[#FFB86C] font-semibold'
                        : isLightNav
                          ? 'hover:text-[#D95B0E]'
                          : 'hover:text-[#FFB86C]'
                    }`}
                  >
                    Home
                  </a>
                  <a
                    href="/cars"
                    onClick={(e) => handleInternalLinkClick(e, '/cars')}
                    aria-current={storefrontPage === 'cars' ? 'page' : undefined}
                    className={`min-h-[44px] flex items-center py-2 px-3.5 rounded-xl transition-colors ${
                      storefrontPage === 'cars'
                        ? isLightNav
                          ? 'bg-[#FFF3E8] text-[#D95B0E] font-semibold'
                          : 'bg-[#FF8A2B]/14 text-[#FFB86C] font-semibold'
                        : isLightNav
                          ? 'hover:text-[#D95B0E]'
                          : 'hover:text-[#FFB86C]'
                    }`}
                  >
                    Search Cars
                  </a>
                  <a
                    href="/rates"
                    onClick={(e) => handleInternalLinkClick(e, '/rates')}
                    aria-current={storefrontPage === 'rates' ? 'page' : undefined}
                    className={`min-h-[44px] flex items-center py-2 px-3.5 rounded-xl transition-colors ${
                      storefrontPage === 'rates'
                        ? isLightNav
                          ? 'bg-[#FFF3E8] text-[#D95B0E] font-semibold'
                          : 'bg-[#FF8A2B]/14 text-[#FFB86C] font-semibold'
                        : isLightNav
                          ? 'hover:text-[#D95B0E]'
                          : 'hover:text-[#FFB86C]'
                    }`}
                  >
                    Rates &amp; Terms
                  </a>
                  <a
                    href="/#contact"
                    onClick={(e) => handleSectionLinkClick(e, 'contact')}
                    className={`min-h-[44px] flex items-center py-2 px-3.5 rounded-xl transition-colors ${
                      isLightNav ? 'hover:text-[#D95B0E]' : 'hover:text-[#FFB86C]'
                    }`}
                  >
                    Contact
                  </a>
                  {customerUser && (
                    <a
                      href="/my-bookings"
                      onClick={(e) => handleInternalLinkClick(e, '/my-bookings')}
                      aria-current={storefrontPage === 'my-bookings' ? 'page' : undefined}
                      className={`min-h-[44px] flex items-center py-2 px-3.5 rounded-xl transition-colors ${
                        storefrontPage === 'my-bookings'
                          ? isLightNav
                            ? 'bg-[#FFF3E8] text-[#D95B0E] font-semibold'
                            : 'bg-[#FF8A2B]/14 text-[#FFB86C] font-semibold'
                          : isLightNav
                            ? 'hover:text-[#D95B0E]'
                            : 'hover:text-[#FFB86C]'
                      }`}
                    >
                      My Bookings
                    </a>
                  )}
                </div>
                <div className="pt-2.5 border-t border-current/10 space-y-2.5">
                  {customerUser ? (
                    <div
                      className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-xs ${
                        isLightNav
                          ? 'bg-[#FAF8F5] border-black/[0.08] text-[#1C1714]'
                          : 'bg-white/[0.04] border-white/[0.1] text-[#FAF7F2]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <UserIcon className="w-4 h-4 text-[#FF8A2B] shrink-0" aria-hidden="true" />
                        <span className="truncate font-medium">
                          {customerUser.displayName || customerUser.email}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleCustomerSignOut()}
                        className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FF8A2B]/15 text-[#FF8A2B] font-semibold shrink-0 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openAuthModal()}
                      className={`w-full min-h-[44px] py-2.5 px-4 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 border cursor-pointer ${
                        isLightNav
                          ? 'bg-white border-black/[0.12] text-[#1C1714]'
                          : 'bg-white/[0.06] border-white/[0.14] text-[#FAF7F2]'
                      }`}
                    >
                      <LogIn className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
                      <span>Sign In / Create Account</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate('/cars')}
                    className="btn-amber-pill w-full min-h-[44px] py-2.5 text-xs font-semibold tracking-wide cursor-pointer"
                  >
                    Book Now
                  </button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </header>

      <main
        id="top"
        style={
          storefrontPage !== 'home' && offerBannerOffset > 0
            ? { paddingTop: offerBannerOffset }
            : undefined
        }
      >
        {storefrontPage === 'cars' ? (
          <FleetSection
            vehicles={vehicles}
            selectedVehicleId={selectedVehicleId}
            onVehicleChange={setSelectedVehicleId}
            searchCriteria={searchCriteria}
            onCriteriaChange={setSearchCriteria}
            prefilledNote={prefilledNote}
            currentUser={customerUser}
            onOpenAuthModal={openAuthModal}
            onRequestAuthForBooking={requestAuthForBooking}
            onSignOut={handleCustomerSignOut}
            autoSearchSignal={autoSearchSignal}
            postAuthBookingSignal={postAuthBookingSignal}
            isStandalonePage
          />
        ) : storefrontPage === 'rates' ? (
          <RatesTermsSection
            vehicles={vehicles}
            onCheckAvailability={handleCheckAvailabilityFromTariff}
            onBookNow={() => navigate('/cars')}
            isStandalonePage
          />
        ) : storefrontPage === 'my-bookings' ? (
          <MyBookingsPage
            currentUser={customerUser}
            onOpenAuthModal={openAuthModal}
            onBrowseCars={() => navigate('/cars')}
          />
        ) : storefrontPage === 'airport-trz' ||
          storefrontPage === 'seven-seater' ||
          storefrontPage === 'outstation' ? (
          <SeoLandingPage
            pageKey={storefrontPage}
            vehicles={vehicles}
            onNavigate={navigate}
            onBookAirportPickup={() => {
              setSearchCriteria((prev) => ({
                ...prev,
                pickupLocation: PICKUP_LOCATIONS[1],
              }));
              setPrefilledNote('Trichy Airport (TRZ) pickup');
              navigate('/cars');
              setAutoSearchSignal((s) => s + 1);
            }}
            onBookSevenSeater={(vehicleId) => {
              setSearchCriteria((prev) => ({
                ...prev,
                seater: '7',
              }));
              setSelectedVehicleId(vehicleId);
              navigate('/cars');
              setAutoSearchSignal((s) => s + 1);
            }}
            onOpenTripCalculator={() => navigateToHomeSection('trip-calculator')}
            onPlanOutstationRoute={(routeNote) => scrollToBooking(undefined, routeNote)}
          />
        ) : (
          <>
            {/* Cinematic Moving Night-Drive Hero Stage */}
            <HeroShowcase
              vehicles={vehicles}
              onScrollToSearch={() => navigate('/cars')}
              onNavigateToRates={() => navigate('/rates')}
            />

            {/* Popular Destinations from Trichy — Crisp Light Bento Contrast */}
            <section
              id="destinations"
              data-nav-theme="light"
              className="relative py-12 sm:py-16 lg:py-24 bg-[#FAFAFA] text-[#0B0908] border-b border-black/[0.08] overflow-x-clip"
            >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[720px] h-[260px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,146,56,0.12)_0%,transparent_72%)] blur-2xl"
          />
          <div className="relative max-w-7xl mx-auto px-4 sm:px-6">
            <MaskedReveal className="max-w-2xl mx-auto text-center mb-10 sm:mb-14">
              <p className="text-xs sm:text-sm font-semibold text-[#D95B0E] tracking-wide mb-2">
                South India Road Trips
              </p>
              <h2 className="text-2xl sm:text-3xl lg:text-5xl font-bold tracking-tight text-[#0B0908]">
                Popular self-drive routes{' '}
                <span className="text-[#766D66]">starting from Trichy</span>
              </h2>
              <p className="mt-3 sm:mt-4 text-sm sm:text-base text-[#5A524C] leading-relaxed">
                From hill-station hairpins to coastal temple towns, pick a destination below to
                pre-fill your enquiry note.
              </p>
            </MaskedReveal>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {DESTINATIONS_FROM_TRICHY.map((route, idx) => (
                <motion.article
                  key={route.name}
                  initial={{ opacity: 0, y: 20, scale: 0.985 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={SCROLL_VIEWPORT}
                  transition={{
                    duration: 0.48,
                    delay: Math.min(idx * 0.055, 0.28),
                    ease: CHOREO_EASE,
                  }}
                  className="light-bento hover-lift-desktop rounded-3xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-lg font-bold text-[#0B0908]">{route.name}</h3>
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#D95B0E] whitespace-nowrap">
                        ~{route.distanceKm} km
                      </span>
                    </div>
                    <p className="text-xs text-[#766D66] mt-1">
                      {route.region} · {route.driveTime} drive
                    </p>
                    <p className="mt-3 text-sm text-[#4A433E] leading-relaxed">{route.highlight}</p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-black/[0.08] flex items-center justify-between gap-3">
                    <span className="text-xs text-[#766D66] truncate">
                      Best fit: {route.recommendedFor}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        scrollToBooking(
                          undefined,
                          `Trip to ${route.name} (~${route.distanceKm} km from Trichy)`,
                        )
                      }
                      className="btn-light-pill px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Plan Route
                    </button>
                  </div>
                </motion.article>
              ))}
            </div>

            <OutstationTripCalculator
              vehicles={vehicles}
              onBookVehicle={(vehicleId, note) => scrollToBooking(vehicleId, note)}
            />
          </div>
        </section>

        {/* How It Works & Testimonials — Pitch Obsidian Stage */}
        <section
          id="how-it-works"
          data-nav-theme="dark"
          className="relative py-12 sm:py-16 lg:py-24 bg-[#050403] border-b border-white/[0.08] overflow-x-clip"
        >
          <div
            aria-hidden="true"
            className="amber-diagonal-beam absolute -top-20 -left-32 w-[560px] h-[480px] opacity-35 mix-blend-screen"
          />
          <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6">
            <MaskedReveal className="max-w-2xl mx-auto text-center mb-10 sm:mb-14">
              <p className="text-xs sm:text-sm font-semibold text-[#FF8A2B] tracking-wide mb-2">
                Simple Handover Process
              </p>
              <h2 className="text-2xl sm:text-3xl lg:text-5xl font-bold tracking-tight text-[#FAF7F2]">
                Four clear steps{' '}
                <span className="text-[#8F857D]">from search to highway</span>
              </h2>
            </MaskedReveal>

            <HowItWorksStepsGrid />
          </div>
        </section>

        {/* Trichy Airport (TRZ) Flight Pickup Quick-Booking Strip */}
        <AirportPickupStrip
          vehicles={vehicles}
          onReserveAirportPickup={handleAirportPickupSubmit}
        />

        {/* FAQ Section — Crisp Light Individual Accordion Cards with Zero-Jank Grid Transition */}
        <section
          data-nav-theme="light"
          className="py-12 sm:py-16 lg:py-24 bg-[#FAFAFA] text-[#0B0908] border-b border-black/[0.08] overflow-x-clip"
        >
          <div className="max-w-3xl mx-auto px-4 sm:px-6">
            <MaskedReveal className="text-center mb-8 sm:mb-12">
              <p className="text-xs sm:text-sm font-semibold text-[#D95B0E] tracking-wide mb-2">
                Common Questions
              </p>
              <h2 className="text-2xl sm:text-3xl lg:text-5xl font-bold tracking-tight text-[#0B0908]">
                Everything to know{' '}
                <span className="text-[#766D66]">before pick-up</span>
              </h2>
            </MaskedReveal>

            <div className="space-y-3">
              {FAQ_ITEMS.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <StaggerReveal key={faq.question} index={idx} stepDelay={0.045} maxDelay={0.22}>
                    <div
                      className={`rounded-2xl transition-all duration-250 ${
                        isOpen
                          ? 'light-faq-open'
                          : 'bg-white border border-black/[0.09] hover:border-[#F26B1D]/45 shadow-[0_2px_10px_-6px_rgba(15,11,8,0.08)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                        aria-expanded={isOpen}
                        className="w-full px-6 py-5 flex items-center justify-between gap-4 text-left cursor-pointer group"
                      >
                        <span
                          className={`text-sm sm:text-base font-semibold transition-colors ${
                            isOpen
                              ? 'text-[#0B0908]'
                              : 'text-[#1C1714] group-hover:text-[#D95B0E]'
                          }`}
                        >
                          {faq.question}
                        </span>
                        <ChevronDown
                          className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                            isOpen ? 'rotate-180 text-[#E86614]' : 'text-[#766D66]'
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                      <div className="faq-grid-panel" data-open={isOpen ? 'true' : 'false'}>
                        <div className="faq-grid-inner">
                          <div className="px-6 pb-5 pr-10 text-sm text-[#4A433E] leading-relaxed">
                            {faq.answer}
                          </div>
                        </div>
                      </div>
                    </div>
                  </StaggerReveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* Verified Google Reviews & Happy Customer Deliveries */}
        <CustomerReviewsSection vehicles={vehicles} />

        {/* Contact Us Section — Video-Style Obsidian Bottom Horizon Glow CTA Banner + Bento Contact Cards */}
        <section
          id="contact"
          data-nav-theme="dark"
          className="py-12 sm:py-16 lg:py-24 bg-[#050403] text-[#FAF7F2] overflow-x-clip"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <ContactHorizonBanner>
              <MaskedReveal className="max-w-2xl mx-auto">
                <p className="text-xs sm:text-sm font-semibold text-[#FF8A2B] tracking-wide mb-2.5">
                  Contact Us
                </p>
                <h2 className="text-2xl sm:text-3xl lg:text-5xl font-bold tracking-tight text-[#FAF7F2]">
                  {BUSINESS_INFO.brandName}
                </h2>
                <p className="mt-2.5 text-sm font-medium text-[#D6CBC0]">
                  Operated by {BUSINESS_INFO.legalEntityName}
                </p>
                <p className="mt-2 text-base italic text-[#C9BEB2]">
                  &ldquo;{BUSINESS_INFO.tagline}&rdquo;
                </p>
                <p className="mt-4 text-sm text-[#E7DED4]">
                  <span className="font-semibold text-[#FAF7F2]">{BUSINESS_INFO.managerName}</span>,{' '}
                  {BUSINESS_INFO.managerRole}
                </p>

                <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                  <motion.a
                    whileTap={{ scale: 0.985 }}
                    href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                    className="btn-amber-pill inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold whitespace-nowrap shrink-0"
                  >
                    <Phone className="w-4 h-4" aria-hidden="true" />
                    <span>Call Now</span>
                  </motion.a>
                  <motion.a
                    whileTap={{ scale: 0.985 }}
                    href={BUSINESS_INFO.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-obsidian-pill inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold whitespace-nowrap shrink-0"
                  >
                    <MessageCircle className="w-4 h-4 text-[#FF8A2B]" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </motion.a>
                  <motion.a
                    whileTap={{ scale: 0.985 }}
                    href={BUSINESS_INFO.googleMapsDirectionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-obsidian-pill inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold whitespace-nowrap shrink-0"
                  >
                    <Navigation className="w-4 h-4 text-[#FF8A2B]" aria-hidden="true" />
                    <span>Get Directions</span>
                  </motion.a>
                </div>
              </MaskedReveal>
            </ContactHorizonBanner>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Phone Card */}
              <StaggerReveal index={0} stepDelay={0.07}>
                <div className="group obsidian-bento-glow hover-lift-desktop rounded-3xl p-6 h-full">
                  <div className="w-11 h-11 rounded-2xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[#FF8A2B] flex items-center justify-center mb-5 shadow-[0_0_20px_-6px_rgba(242,107,29,0.55)]">
                    <Phone className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <p className="text-xs font-medium text-[#8F857D]">Phone</p>
                  <p className="mt-1 text-sm text-[#C9BEB2]">
                    {BUSINESS_INFO.managerName}, {BUSINESS_INFO.managerRole}
                  </p>
                  <div className="mt-4 flex flex-col gap-3 font-mono tabular-nums text-base font-semibold text-[#FAF7F2]">
                    <a
                      href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                      className="inline-flex items-center gap-2 py-1 hover:text-[#FFB86C] transition-colors w-fit whitespace-nowrap"
                    >
                      <span>+91 {BUSINESS_INFO.phones[0]}</span>
                    </a>
                    <a
                      href={`tel:${BUSINESS_INFO.phoneLinks[1]}`}
                      className="inline-flex items-center gap-2 py-1 hover:text-[#FFB86C] transition-colors w-fit whitespace-nowrap"
                    >
                      <span>+91 {BUSINESS_INFO.phones[1]}</span>
                    </a>
                  </div>
                </div>
              </StaggerReveal>

              {/* Email Card */}
              <StaggerReveal index={1} stepDelay={0.07}>
                <div className="group obsidian-bento-glow hover-lift-desktop rounded-3xl p-6 h-full">
                  <div className="w-11 h-11 rounded-2xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[#FF8A2B] flex items-center justify-center mb-5 shadow-[0_0_20px_-6px_rgba(242,107,29,0.55)]">
                    <Mail className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <p className="text-xs font-medium text-[#8F857D]">Email</p>
                  <p className="mt-1 text-sm text-[#C9BEB2]">{BUSINESS_INFO.fullLegalBrandName}</p>
                  <a
                    href={`mailto:${BUSINESS_INFO.email}`}
                    className="mt-4 inline-block text-base font-semibold text-[#FAF7F2] hover:text-[#FFB86C] transition-colors break-all"
                  >
                    {BUSINESS_INFO.email}
                  </a>
                </div>
              </StaggerReveal>

              {/* Location Card */}
              <StaggerReveal index={2} stepDelay={0.07}>
                <div className="group obsidian-bento-glow hover-lift-desktop rounded-3xl p-6 h-full flex flex-col justify-between">
                  <div>
                    <div className="w-11 h-11 rounded-2xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[#FF8A2B] flex items-center justify-center mb-5 shadow-[0_0_20px_-6px_rgba(242,107,29,0.55)]">
                      <MapPin className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <p className="text-xs font-medium text-[#8F857D]">Address</p>
                    <p className="mt-2 text-base font-medium text-[#FAF7F2] leading-relaxed">
                      {BUSINESS_INFO.address}
                    </p>
                  </div>
                  <a
                    href={BUSINESS_INFO.googleMapsDirectionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#FF8A2B] hover:text-[#FFB86C] hover:underline w-fit transition-colors"
                  >
                    <Navigation className="w-4 h-4" aria-hidden="true" />
                    <span>Get Directions</span>
                  </a>
                </div>
              </StaggerReveal>
            </div>
          </div>
        </section>
          </>
        )}
      </main>

      {/* Glowing Warm-Amber Framed Footer Banner */}
      <footer
        data-nav-theme="dark"
        className="bg-[#050403] text-[#C9BEB2] px-4 sm:px-6 pb-24 sm:pb-10 pt-2 overflow-x-clip"
      >
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={SCROLL_VIEWPORT}
          transition={{ duration: 0.55, ease: CHOREO_EASE }}
          className="max-w-7xl mx-auto obsidian-footer-banner rounded-3xl px-6 py-10 sm:px-10 sm:py-12"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-white/[0.12]">
            <div className="md:col-span-5">
              <GunaLogoMark inverted size="lg" />
              <p className="mt-3 text-sm font-semibold text-[#FAF7F2]">
                {BUSINESS_INFO.fullLegalBrandName}
              </p>
              <p className="mt-1 text-sm italic text-[#D6CBC0]">
                &ldquo;{BUSINESS_INFO.tagline}&rdquo;
              </p>
              <p className="mt-3 text-xs text-[#C9BEB2]">
                {BUSINESS_INFO.managerName}, {BUSINESS_INFO.managerRole}
              </p>
              <div className="mt-5">
                <button
                  type="button"
                  onClick={() => navigate('/cars')}
                  className="btn-amber-pill inline-flex items-center justify-center px-5 py-2 text-xs font-semibold cursor-pointer"
                >
                  Book Now
                </button>
              </div>
            </div>

            <div className="md:col-span-4 space-y-2.5 text-sm">
              <div className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-[#FFB86C] mt-0.5 shrink-0" aria-hidden="true" />
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-4 gap-y-2 font-mono tabular-nums text-[#FAF7F2]">
                  <a
                    href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                    className="hover:text-[#FFB86C] transition-colors whitespace-nowrap"
                  >
                    +91 {BUSINESS_INFO.phones[0]}
                  </a>
                  <span aria-hidden="true" className="hidden sm:inline text-white/35">
                    |
                  </span>
                  <a
                    href={`tel:${BUSINESS_INFO.phoneLinks[1]}`}
                    className="hover:text-[#FFB86C] transition-colors whitespace-nowrap"
                  >
                    +91 {BUSINESS_INFO.phones[1]}
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[#FFB86C] mt-0.5 shrink-0" aria-hidden="true" />
                <a
                  href={`mailto:${BUSINESS_INFO.email}`}
                  className="text-[#E7DED4] hover:text-[#FFB86C] transition-colors break-all"
                >
                  {BUSINESS_INFO.email}
                </a>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#FFB86C] mt-0.5 shrink-0" aria-hidden="true" />
                <p className="text-[#D6CBC0] leading-relaxed">{BUSINESS_INFO.address}</p>
              </div>
            </div>

            <div className="md:col-span-3 flex flex-wrap md:flex-col md:items-end gap-x-6 gap-y-2 text-sm text-[#E7DED4]">
              <a
                href="/cars"
                onClick={(e) => handleInternalLinkClick(e, '/cars')}
                className="hover:text-[#FFB86C] transition-colors"
              >
                Search Cars
              </a>
              <a
                href="/rates"
                onClick={(e) => handleInternalLinkClick(e, '/rates')}
                className="hover:text-[#FFB86C] transition-colors"
              >
                Rates &amp; Terms
              </a>
              <a
                href="/#destinations"
                onClick={(e) => handleSectionLinkClick(e, 'destinations')}
                className="hover:text-[#FFB86C] transition-colors"
              >
                Destinations
              </a>
              <a
                href="/#contact"
                onClick={(e) => handleSectionLinkClick(e, 'contact')}
                className="hover:text-[#FFB86C] transition-colors"
              >
                Contact
              </a>
            </div>
          </div>

          <div className="py-5 border-b border-white/[0.1] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#FFB86C] whitespace-nowrap">
              Popular Trichy Rentals
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-[#E7DED4]">
              {SEO_LANDING_ROUTE_LIST.map((seoRoute) => (
                <a
                  key={seoRoute.slug}
                  href={seoRoute.slug}
                  onClick={(e) => handleInternalLinkClick(e, seoRoute.slug)}
                  className="hover:text-[#FFB86C] transition-colors"
                >
                  {seoRoute.shortLabel}
                </a>
              ))}
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#A89E96]">
            <p>
              © {new Date().getFullYear()} {BUSINESS_INFO.fullLegalBrandName}. All rights reserved.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <a
                href={COMPLIANCE_ROUTES.about}
                onClick={(e) => handleInternalLinkClick(e, COMPLIANCE_ROUTES.about)}
                className="hover:text-[#FFB86C] transition-colors"
              >
                About Us
              </a>
              <a
                href={COMPLIANCE_ROUTES.privacy}
                onClick={(e) => handleInternalLinkClick(e, COMPLIANCE_ROUTES.privacy)}
                className="hover:text-[#FFB86C] transition-colors"
              >
                Privacy Policy
              </a>
              <a
                href={COMPLIANCE_ROUTES.refund}
                onClick={(e) => handleInternalLinkClick(e, COMPLIANCE_ROUTES.refund)}
                className="hover:text-[#FFB86C] transition-colors"
              >
                Refund &amp; Cancellation
              </a>
              <a
                href={COMPLIANCE_ROUTES.terms}
                onClick={(e) => handleInternalLinkClick(e, COMPLIANCE_ROUTES.terms)}
                className="hover:text-[#FFB86C] transition-colors"
              >
                Terms &amp; Conditions
              </a>
              <button
                type="button"
                onClick={() => setActivePolicy('terms')}
                className="text-[#D6CBC0] hover:text-[#FFB86C] transition-colors cursor-pointer"
              >
                Quick Policy View
              </button>
              <span className="text-white/25" aria-hidden="true">
                |
              </span>
              <a
                href={BUSINESS_INFO.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#FFB86C] transition-colors"
              >
                WhatsApp
              </a>
              <a
                href={BUSINESS_INFO.googleMapsDirectionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#FFB86C] transition-colors"
              >
                Get Directions
              </a>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-white/[0.08] flex items-center justify-center sm:justify-end">
            <p className="text-xs text-[#8F857D]">
              Powered by{' '}
              <a
                href="https://www.instagram.com/the.gurucharan?gwpx=YTA1MTloN2JwYjVs"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#FF8A2B] hover:underline transition-colors font-medium"
              >
                the.gurucharan
              </a>
            </p>
          </div>
        </motion.div>
      </footer>

      <FloatingWhatsAppButton />
      <FloatingAiAssistant onGoToBooking={() => navigate('/cars')} />
      <PolicyModal
        activePolicy={activePolicy}
        onClose={() => setActivePolicy(null)}
        onOpenFullPage={navigate}
      />
      <CustomerAuthModal
        open={authModalOpen}
        reason={authModalReason}
        onSuccess={(signedInUser) => {
          setCustomerUser(signedInUser);
          setAuthProfileTick((t) => t + 1);
          if (pendingPostAuthActionRef.current) {
            const pending = pendingPostAuthActionRef.current;
            pendingPostAuthActionRef.current = null;
            pending();
          }
        }}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthModalReason(null);
          pendingPostAuthActionRef.current = null;
          pendingBookingVehicleIdRef.current = null;
        }}
      />
      </div>
    </MotionConfig>
  );
}
