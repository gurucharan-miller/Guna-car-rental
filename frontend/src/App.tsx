import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Navigation,
  Phone,
  X,
} from 'lucide-react';
import { BrandPreloader } from './components/BrandPreloader';
import {
  COMPLIANCE_ROUTES,
  CompliancePage,
  getCompliancePageFromLocation,
} from './components/CompliancePage';
import { FleetSection } from './components/FleetSection';
import { FloatingAiAssistant } from './components/FloatingAiAssistant';
import { GunaLogoMark } from './components/GunaBrandMark';
import { HeroShowcase } from './components/HeroShowcase';
import { PolicyModal, type PolicyDocumentType } from './components/PolicyModal';
import { RatesTermsSection } from './components/RatesTermsSection';
import { CHOREO_EASE, MaskedReveal, SCROLL_VIEWPORT, StaggerReveal } from './components/ScrollReveal';
import {
  BUSINESS_INFO,
  CONFIRMED_FLEET_PRESETS,
  DESTINATIONS_FROM_TRICHY,
  FAQ_ITEMS,
  PICKUP_LOCATIONS,
  TESTIMONIALS,
} from './data/fleetPresets';
import { apiUrl } from './lib/api';
import type { CarSearchCriteria, VehicleRecord } from './types/rental';
import { getDefaultDateTimeRange } from './utils/rental';

const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
);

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
      'Pick Hourly, Daily, Weekly, or Monthly package, choose 5 or 7 seater, pickup hub, and dates to reveal matching cars and live pricing.',
  },
  {
    number: '02',
    title: 'Submit Enquiry & Confirm Payment',
    description:
      'Send your booking enquiry online or call Vijay directly. Pre-booking is confirmed once the full trip amount is settled before delivery.',
  },
  {
    number: '03',
    title: 'Verify Original Documents at Delivery',
    description:
      'Present your original Aadhaar card, driving licence or passport, signed cheque leaf, and either a two-wheeler or ₹10,000 security deposit.',
  },
  {
    number: '04',
    title: 'Drive Freely & Settle FASTag on Return',
    description:
      'Take the wheel across Tamil Nadu and Kerala on your own schedule. Distance beyond 300 kms per 24 hours (₹6–₹8/km by model) and FASTag tolls are settled clearly at return.',
  },
];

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

  useEffect(() => {
    const syncLocation = () => {
      setRoutePath(window.location.pathname || '/');
      setRouteHash(window.location.hash || '');
    };
    window.addEventListener('popstate', syncLocation);
    window.addEventListener('hashchange', syncLocation);

    const updateNavFromScroll = () => {
      setIsScrolled(window.scrollY > 32);
      const themedBlocks = document.querySelectorAll<HTMLElement>('[data-nav-theme]');
      const probeY = 56;
      let detected: 'dark' | 'light' = 'dark';
      for (const block of themedBlocks) {
        const rect = block.getBoundingClientRect();
        if (rect.top <= probeY && rect.bottom > probeY) {
          detected = block.dataset.navTheme === 'light' ? 'light' : 'dark';
          break;
        }
      }
      setNavTheme(detected);
    };

    updateNavFromScroll();
    window.addEventListener('scroll', updateNavFromScroll, { passive: true });
    window.addEventListener('resize', updateNavFromScroll, { passive: true });
    return () => {
      window.removeEventListener('popstate', syncLocation);
      window.removeEventListener('hashchange', syncLocation);
      window.removeEventListener('scroll', updateNavFromScroll);
      window.removeEventListener('resize', updateNavFromScroll);
    };
  }, [routePath, routeHash]);

  useEffect(() => {
    const cleanPath = routePath === '/' ? '/' : routePath.replace(/\/+$/, '');
    const fullUrl = `${window.location.origin}${cleanPath}`;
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
    if (compliance === 'about') {
      document.title = 'About Us — GUNA Rent A Car Tiruchirappalli';
    } else if (compliance === 'terms') {
      document.title = 'Terms & Conditions — GUNA Rent A Car Tiruchirappalli';
    } else if (compliance === 'privacy') {
      document.title = 'Privacy Policy — GUNA Rent A Car Tiruchirappalli';
    } else if (compliance === 'refund') {
      document.title = 'Refund & Cancellation Policy — GUNA Rent A Car Tiruchirappalli';
    } else if (isAdminRoute(routePath, routeHash)) {
      document.title = 'Admin Portal — GUNA Rent A Car';
    } else {
      document.title = 'GUNA Rent A Car Tiruchirappalli — Self-Drive Car Rental';
    }
  }, [routePath, routeHash]);

  const navigate = useCallback((path: string) => {
    window.history.pushState({}, '', path);
    setRoutePath(path);
    setRouteHash('');
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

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

  function scrollToSection(sectionId: string) {
    setMobileMenuOpen(false);
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function scrollToBooking(vehicleId?: string, note?: string) {
    if (vehicleId) setSelectedVehicleId(vehicleId);
    if (note !== undefined) setPrefilledNote(note);
    scrollToSection('fleet');
  }

  function handleCheckAvailabilityFromTariff(vehicle: VehicleRecord) {
    const isSevenSeater =
      vehicle.seatingCapacity >= 7 || vehicle.category.includes('7-Seater');
    setSearchCriteria((prev) => ({
      ...prev,
      seater: isSevenSeater ? '7' : '5',
    }));
    setSelectedVehicleId(vehicle.id);
    scrollToSection('fleet');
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

  const isLightNav = isScrolled && navTheme === 'light';

  return (
    <div className="min-h-screen bg-[#050403] text-[#FAF7F2]">
      {/* Non-blocking <1.2s Branded Initial Entrance Screen */}
      <BrandPreloader />

      {/* Adaptive Glass Pill Top Bar: strictly 3 zones separated by gap-8 */}
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 ${
          isScrolled ? 'px-3 sm:px-6 pt-3' : 'px-0 pt-0'
        }`}
      >
        <div
          className={`mx-auto transition-all duration-300 ${
            isScrolled
              ? `max-w-5xl rounded-full px-5 sm:px-6 h-16 ${
                  isLightNav ? 'nav-pill-light' : 'nav-pill-dark'
                }`
              : `max-w-7xl px-6 sm:px-8 h-20 ${
                  mobileMenuOpen
                    ? 'bg-[#050403]/92 backdrop-blur-md border-b border-[#FF8A2B]/15'
                    : 'bg-gradient-to-b from-[#050403]/85 via-[#050403]/35 to-transparent'
                }`
          } flex items-center justify-between gap-8`}
        >
          {/* Zone 1: Single-element Official GUNA Logo Mark */}
          <a
            href="#top"
            className="whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FF8A2B] rounded-full"
            aria-label="GUNA Rent A Car Home"
          >
            <GunaLogoMark inverted={!isLightNav} size={isScrolled ? 'sm' : 'md'} />
          </a>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className={`hidden md:flex items-center gap-7 text-sm font-medium transition-colors duration-200 ${
              isLightNav ? 'text-[#2B2520]' : 'text-[#E7DED4]/85'
            }`}
          >
            <a
              href="#fleet"
              className={`${
                isLightNav ? 'hover:text-[#D95B0E]' : 'hover:text-[#FFB86C]'
              } transition-colors whitespace-nowrap shrink-0`}
            >
              Fleet
            </a>
            <a
              href="#rates"
              className={`${
                isLightNav ? 'hover:text-[#D95B0E]' : 'hover:text-[#FFB86C]'
              } transition-colors whitespace-nowrap shrink-0`}
            >
              Rates & Terms
            </a>
            <a
              href="#destinations"
              className={`${
                isLightNav ? 'hover:text-[#D95B0E]' : 'hover:text-[#FFB86C]'
              } transition-colors whitespace-nowrap shrink-0`}
            >
              Destinations
            </a>
            <a
              href="#how-it-works"
              className={`${
                isLightNav ? 'hover:text-[#D95B0E]' : 'hover:text-[#FFB86C]'
              } transition-colors whitespace-nowrap shrink-0`}
            >
              How It Works
            </a>
            <a
              href="#contact"
              className={`${
                isLightNav ? 'hover:text-[#D95B0E]' : 'hover:text-[#FFB86C]'
              } transition-colors whitespace-nowrap shrink-0`}
            >
              Contact
            </a>
          </nav>

          {/* Zone 3: 1 primary CTA pill */}
          <div className="flex items-center gap-3 shrink-0">
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => scrollToSection('fleet')}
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
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2 }}
              className={`md:hidden mt-2 mx-auto max-w-5xl rounded-2xl px-6 py-4 space-y-3 border ${
                isLightNav
                  ? 'bg-white/96 backdrop-blur-md border-black/[0.08] text-[#16120F] shadow-xl'
                  : 'bg-[#0C0907]/98 backdrop-blur-md border-[#FF8A2B]/18 text-[#E7DED4] shadow-2xl'
              }`}
            >
              <div className="flex flex-col space-y-2.5 text-sm font-medium">
                <a
                  href="#fleet"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`py-1 ${isLightNav ? 'hover:text-[#D95B0E]' : 'hover:text-[#FFB86C]'}`}
                >
                  Fleet
                </a>
                <a
                  href="#rates"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`py-1 ${isLightNav ? 'hover:text-[#D95B0E]' : 'hover:text-[#FFB86C]'}`}
                >
                  Rates & Terms
                </a>
                <a
                  href="#destinations"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`py-1 ${isLightNav ? 'hover:text-[#D95B0E]' : 'hover:text-[#FFB86C]'}`}
                >
                  Destinations
                </a>
                <a
                  href="#how-it-works"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`py-1 ${isLightNav ? 'hover:text-[#D95B0E]' : 'hover:text-[#FFB86C]'}`}
                >
                  How It Works
                </a>
                <a
                  href="#contact"
                  onClick={() => setMobileMenuOpen(false)}
                  className={`py-1 ${isLightNav ? 'hover:text-[#D95B0E]' : 'hover:text-[#FFB86C]'}`}
                >
                  Contact
                </a>
              </div>
              <button
                type="button"
                onClick={() => scrollToSection('fleet')}
                className="btn-amber-pill w-full py-2.5 text-xs font-semibold tracking-wide"
              >
                Book Now
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      <main id="top">
        {/* Cinematic Moving Night-Drive Hero Stage */}
        <HeroShowcase onScrollToSearch={() => scrollToSection('fleet')} />

        {/* Single Unified Search, Details & Booking Section (Car Photos Revealed After Search) */}
        <FleetSection
          vehicles={vehicles}
          selectedVehicleId={selectedVehicleId}
          onVehicleChange={setSelectedVehicleId}
          searchCriteria={searchCriteria}
          onCriteriaChange={setSearchCriteria}
          prefilledNote={prefilledNote}
        />

        {/* Confirmed Rate Card & Rental Terms */}
        <RatesTermsSection
          vehicles={vehicles}
          onCheckAvailability={handleCheckAvailabilityFromTariff}
        />

        {/* Popular Destinations from Trichy — Crisp Light Bento Contrast */}
        <section
          id="destinations"
          data-nav-theme="light"
          className="relative py-24 bg-[#FAFAFA] text-[#0B0908] border-b border-black/[0.08] overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[720px] h-[260px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,146,56,0.12)_0%,transparent_72%)] blur-2xl"
          />
          <div className="relative max-w-7xl mx-auto px-6">
            <MaskedReveal className="max-w-2xl mx-auto text-center mb-14">
              <p className="text-xs sm:text-sm font-semibold text-[#D95B0E] tracking-wide mb-2.5">
                South India Road Trips
              </p>
              <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#0B0908]">
                Popular self-drive routes{' '}
                <span className="text-[#766D66]">starting from Trichy</span>
              </h2>
              <p className="mt-4 text-base text-[#5A524C] leading-relaxed">
                From hill-station hairpins to coastal temple towns, pick a destination below to
                pre-fill your enquiry note.
              </p>
            </MaskedReveal>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {DESTINATIONS_FROM_TRICHY.map((route, idx) => (
                <motion.article
                  key={route.name}
                  initial={{ opacity: 0, y: 22, scale: 0.985 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={SCROLL_VIEWPORT}
                  transition={{
                    duration: 0.5,
                    delay: Math.min(idx * 0.06, 0.3),
                    ease: CHOREO_EASE,
                  }}
                  whileHover={{ y: -4 }}
                  className="light-bento rounded-3xl p-6 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-lg font-bold text-[#0B0908]">{route.name}</h3>
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#D95B0E]">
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
          </div>
        </section>

        {/* How It Works & Testimonials — Pitch Obsidian Stage */}
        <section
          id="how-it-works"
          data-nav-theme="dark"
          className="relative py-24 bg-[#050403] border-b border-white/[0.08] overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="amber-diagonal-beam absolute -top-20 -left-32 w-[560px] h-[480px] opacity-35 mix-blend-screen"
          />
          <div className="relative z-10 max-w-7xl mx-auto px-6">
            <MaskedReveal className="max-w-2xl mx-auto text-center mb-14">
              <p className="text-xs sm:text-sm font-semibold text-[#FF8A2B] tracking-wide mb-2.5">
                Simple Handover Process
              </p>
              <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#FAF7F2]">
                Four clear steps{' '}
                <span className="text-[#8F857D]">from search to highway</span>
              </h2>
            </MaskedReveal>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-24">
              {HOW_IT_WORKS_STEPS.map((step, idx) => (
                <motion.div
                  key={step.number}
                  initial={{ opacity: 0, y: 22, scale: 0.985 }}
                  whileInView={{ opacity: 1, y: 0, scale: 1 }}
                  viewport={SCROLL_VIEWPORT}
                  transition={{
                    duration: 0.5,
                    delay: idx * 0.07,
                    ease: CHOREO_EASE,
                  }}
                  whileHover={{ y: -4 }}
                  className="obsidian-bento-glow rounded-3xl p-6 flex flex-col"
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

            {/* Adjacent Customer Proof */}
            <div className="pt-16 border-t border-white/[0.08]">
              <MaskedReveal className="max-w-2xl mx-auto text-center mb-12">
                <p className="text-xs sm:text-sm font-semibold text-[#FF8A2B] tracking-wide mb-2">
                  Driver Feedback
                </p>
                <h2 className="text-2xl sm:text-4xl font-bold tracking-tight text-[#FAF7F2]">
                  Trusted by families and travellers{' '}
                  <span className="text-[#8F857D]">across Trichy</span>
                </h2>
              </MaskedReveal>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {TESTIMONIALS.map((item, idx) => (
                  <motion.blockquote
                    key={item.name}
                    initial={{ opacity: 0, y: 22, scale: 0.985 }}
                    whileInView={{ opacity: 1, y: 0, scale: 1 }}
                    viewport={SCROLL_VIEWPORT}
                    transition={{
                      duration: 0.5,
                      delay: idx * 0.08,
                      ease: CHOREO_EASE,
                    }}
                    whileHover={{ y: -3 }}
                    className="obsidian-bento rounded-3xl p-6 flex flex-col justify-between"
                  >
                    <p className="text-sm text-[#D6CBC0] leading-relaxed">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                    <footer className="mt-5 pt-4 border-t border-white/[0.08]">
                      <p className="text-sm font-bold text-[#FAF7F2]">{item.name}</p>
                      <p className="text-xs text-[#8F857D] mt-0.5">{item.trip}</p>
                    </footer>
                  </motion.blockquote>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* FAQ Section — Crisp Light Individual Accordion Cards with Glowing Active Border */}
        <section
          data-nav-theme="light"
          className="py-24 bg-[#FAFAFA] text-[#0B0908] border-b border-black/[0.08]"
        >
          <div className="max-w-3xl mx-auto px-6">
            <MaskedReveal className="text-center mb-12">
              <p className="text-xs sm:text-sm font-semibold text-[#D95B0E] tracking-wide mb-2.5">
                Common Questions
              </p>
              <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#0B0908]">
                Everything to know{' '}
                <span className="text-[#766D66]">before pick-up</span>
              </h2>
            </MaskedReveal>

            <div className="space-y-3">
              {FAQ_ITEMS.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <StaggerReveal key={faq.question} index={idx} stepDelay={0.05} maxDelay={0.28}>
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
                      <AnimatePresence initial={false}>
                        {isOpen && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.24, ease: CHOREO_EASE }}
                            className="overflow-hidden"
                          >
                            <div className="px-6 pb-5 pr-10 text-sm text-[#4A433E] leading-relaxed">
                              {faq.answer}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </StaggerReveal>
                );
              })}
            </div>
          </div>
        </section>

        {/* Contact Us Section — Video-Style Obsidian Bottom Horizon Glow CTA Banner + Bento Contact Cards */}
        <section
          id="contact"
          data-nav-theme="dark"
          className="py-24 bg-[#050403] text-[#FAF7F2] overflow-hidden"
        >
          <div className="max-w-7xl mx-auto px-6">
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.985 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={SCROLL_VIEWPORT}
              transition={{ duration: 0.62, ease: CHOREO_EASE }}
              className="obsidian-horizon-cta rounded-3xl px-6 py-14 sm:px-12 sm:py-20 text-center"
            >
              <MaskedReveal className="max-w-2xl mx-auto">
                <p className="text-xs sm:text-sm font-semibold text-[#FF8A2B] tracking-wide mb-3">
                  Contact Us
                </p>
                <h2 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#FAF7F2]">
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
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.985 }}
                    href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                    className="btn-amber-pill inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold whitespace-nowrap shrink-0"
                  >
                    <Phone className="w-4 h-4" aria-hidden="true" />
                    <span>Call Now</span>
                  </motion.a>
                  <motion.a
                    whileHover={{ y: -1 }}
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
                    whileHover={{ y: -1 }}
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
            </motion.div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Phone Card */}
              <StaggerReveal index={0}>
                <motion.div
                  whileHover={{ y: -4 }}
                  className="group obsidian-bento-glow rounded-3xl p-6 h-full"
                >
                  <div className="w-11 h-11 rounded-2xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[#FF8A2B] flex items-center justify-center mb-5 shadow-[0_0_20px_-6px_rgba(242,107,29,0.55)]">
                    <Phone className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <p className="text-xs font-medium text-[#8F857D]">Phone</p>
                  <p className="mt-1 text-sm text-[#C9BEB2]">
                    {BUSINESS_INFO.managerName}, {BUSINESS_INFO.managerRole}
                  </p>
                  <div className="mt-4 flex flex-col gap-2 font-mono tabular-nums text-base font-semibold text-[#FAF7F2]">
                    <a
                      href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                      className="hover:text-[#FFB86C] transition-colors w-fit"
                    >
                      {BUSINESS_INFO.phones[0]}
                    </a>
                    <a
                      href={`tel:${BUSINESS_INFO.phoneLinks[1]}`}
                      className="hover:text-[#FFB86C] transition-colors w-fit"
                    >
                      {BUSINESS_INFO.phones[1]}
                    </a>
                  </div>
                </motion.div>
              </StaggerReveal>

              {/* Email Card */}
              <StaggerReveal index={1}>
                <motion.div
                  whileHover={{ y: -4 }}
                  className="group obsidian-bento-glow rounded-3xl p-6 h-full"
                >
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
                </motion.div>
              </StaggerReveal>

              {/* Location Card */}
              <StaggerReveal index={2}>
                <motion.div
                  whileHover={{ y: -4 }}
                  className="group obsidian-bento-glow rounded-3xl p-6 h-full flex flex-col justify-between"
                >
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
                </motion.div>
              </StaggerReveal>
            </div>
          </div>
        </section>
      </main>

      {/* Glowing Warm-Amber Framed Footer Banner */}
      <footer
        data-nav-theme="dark"
        className="bg-[#050403] text-[#C9BEB2] px-4 sm:px-6 pb-10 pt-2"
      >
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={SCROLL_VIEWPORT}
          transition={{ duration: 0.58, ease: CHOREO_EASE }}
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
                  onClick={() => scrollToSection('fleet')}
                  className="btn-amber-pill inline-flex items-center justify-center px-5 py-2 text-xs font-semibold cursor-pointer"
                >
                  Book Now
                </button>
              </div>
            </div>

            <div className="md:col-span-4 space-y-2.5 text-sm">
              <div className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-[#FFB86C] mt-0.5 shrink-0" aria-hidden="true" />
                <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono tabular-nums text-[#FAF7F2]">
                  <a
                    href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                    className="hover:text-[#FFB86C] transition-colors"
                  >
                    {BUSINESS_INFO.phones[0]}
                  </a>
                  <span className="text-white/35">·</span>
                  <a
                    href={`tel:${BUSINESS_INFO.phoneLinks[1]}`}
                    className="hover:text-[#FFB86C] transition-colors"
                  >
                    {BUSINESS_INFO.phones[1]}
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
              <a href="#fleet" className="hover:text-[#FFB86C] transition-colors">
                Search Cars
              </a>
              <a href="#rates" className="hover:text-[#FFB86C] transition-colors">
                Rates & Terms
              </a>
              <a href="#destinations" className="hover:text-[#FFB86C] transition-colors">
                Destinations
              </a>
              <a href="#contact" className="hover:text-[#FFB86C] transition-colors">
                Contact
              </a>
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
        </motion.div>
      </footer>

      <FloatingAiAssistant onGoToBooking={() => scrollToSection('fleet')} />
      <PolicyModal
        activePolicy={activePolicy}
        onClose={() => setActivePolicy(null)}
        onOpenFullPage={navigate}
      />
    </div>
  );
}
