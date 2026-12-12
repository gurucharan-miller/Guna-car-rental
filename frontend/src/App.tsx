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
    const onScroll = () => setIsScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('popstate', syncLocation);
      window.removeEventListener('hashchange', syncLocation);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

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
          <div className="min-h-screen bg-[#0b0b0d] text-zinc-300 flex items-center justify-center text-sm">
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

  return (
    <div className="min-h-screen bg-[#0b0b0d] text-zinc-100">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-colors duration-300 ${
          isScrolled || mobileMenuOpen
            ? 'bg-[#080b12]/92 backdrop-blur-md border-b border-white/10'
            : 'bg-gradient-to-b from-[#060911]/85 via-[#060911]/35 to-transparent border-b border-transparent'
        }`}
      >
        <div className="max-w-7xl mx-auto px-6 sm:px-8 h-20 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Official GUNA Logo Mark */}
          <a
            href="#top"
            className="whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5B869] rounded"
            aria-label="GUNA Rent A Car Home"
          >
            <GunaLogoMark inverted />
          </a>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-zinc-200/90"
          >
            <a
              href="#fleet"
              className="hover:text-[#FDE6B0] transition-colors whitespace-nowrap shrink-0"
            >
              Fleet
            </a>
            <a
              href="#rates"
              className="hover:text-[#FDE6B0] transition-colors whitespace-nowrap shrink-0"
            >
              Rates & Terms
            </a>
            <a
              href="#destinations"
              className="hover:text-[#FDE6B0] transition-colors whitespace-nowrap shrink-0"
            >
              Destinations
            </a>
            <a
              href="#how-it-works"
              className="hover:text-[#FDE6B0] transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#contact"
              className="hover:text-[#FDE6B0] transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          {/* Zone 3: 1 primary CTA matching reference warm champagne-gold BOOK NOW button */}
          <div className="flex items-center gap-3 shrink-0">
            <motion.button
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              type="button"
              onClick={() => scrollToSection('fleet')}
              className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 text-xs font-bold uppercase tracking-[0.12em] text-[#090b10] bg-gradient-to-r from-[#F0C97E] via-[#E5B45F] to-[#D49A42] hover:brightness-110 rounded-md shadow-[0_8px_24px_-6px_rgba(229,180,95,0.55)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              Book Now
            </motion.button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-2 text-zinc-200 hover:text-white rounded-lg cursor-pointer"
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
              className="md:hidden bg-[#0c0f17] border-t border-white/10 px-6 py-4 space-y-3"
            >
              <div className="flex flex-col space-y-2.5 text-sm font-medium text-zinc-200">
                <a href="#fleet" onClick={() => setMobileMenuOpen(false)} className="py-1">
                  Fleet
                </a>
                <a href="#rates" onClick={() => setMobileMenuOpen(false)} className="py-1">
                  Rates & Terms
                </a>
                <a href="#destinations" onClick={() => setMobileMenuOpen(false)} className="py-1">
                  Destinations
                </a>
                <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)} className="py-1">
                  How It Works
                </a>
                <a href="#contact" onClick={() => setMobileMenuOpen(false)} className="py-1">
                  Contact
                </a>
              </div>
              <button
                type="button"
                onClick={() => scrollToSection('fleet')}
                className="w-full py-2.5 text-xs font-bold uppercase tracking-[0.12em] text-[#090b10] bg-gradient-to-r from-[#F0C97E] via-[#E5B45F] to-[#D49A42] rounded-md transition-all"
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

        {/* Popular Destinations from Trichy */}
        <section id="destinations" className="py-20 bg-[#101013] border-b border-white/10">
          <div className="max-w-7xl mx-auto px-6">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-2xl mb-12"
            >
              <p className="text-xs sm:text-sm font-semibold text-[#E8761A] tracking-wide mb-2">
                South India Road Trips
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Popular self-drive routes starting from Trichy
              </h2>
              <p className="mt-3 text-base text-zinc-400 leading-relaxed">
                From hill-station hairpins to coastal temple towns, pick a destination below to
                pre-fill your enquiry note.
              </p>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {DESTINATIONS_FROM_TRICHY.map((route, idx) => (
                <motion.article
                  key={route.name}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{
                    duration: 0.45,
                    delay: Math.min(idx * 0.06, 0.3),
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  whileHover={{ y: -4 }}
                  className="bg-[#16161b] border border-white/10 hover:border-[#E8761A]/50 rounded-2xl p-6 flex flex-col justify-between transition-colors"
                >
                  <div>
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-lg font-bold text-white">{route.name}</h3>
                      <span className="font-mono tabular-nums text-xs font-semibold text-[#FACC15]">
                        ~{route.distanceKm} km
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-1">
                      {route.region} · {route.driveTime} drive
                    </p>
                    <p className="mt-3 text-sm text-zinc-300 leading-relaxed">{route.highlight}</p>
                  </div>

                  <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between gap-3">
                    <span className="text-xs text-zinc-400 truncate">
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
                      className="text-xs font-semibold text-[#E8761A] hover:text-[#FACC15] hover:underline whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                    >
                      Plan Route
                    </button>
                  </div>
                </motion.article>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works & Testimonials */}
        <section id="how-it-works" className="py-20 bg-[#0b0b0d] border-b border-white/10">
          <div className="max-w-7xl mx-auto px-6">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-2xl mb-12"
            >
              <p className="text-xs sm:text-sm font-semibold text-[#E8761A] tracking-wide mb-2">
                Simple Handover Process
              </p>
              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Four clear steps from search to highway
              </h2>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-20">
              {HOW_IT_WORKS_STEPS.map((step, idx) => (
                <motion.div
                  key={step.number}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{
                    duration: 0.45,
                    delay: idx * 0.07,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  whileHover={{ y: -3 }}
                  className="bg-[#141418] border border-white/10 hover:border-[#E8761A]/45 rounded-2xl p-6 transition-colors"
                >
                  <p className="font-mono tabular-nums text-sm font-bold text-[#E8761A] mb-3">
                    {step.number}.
                  </p>
                  <h3 className="text-base font-bold text-white mb-2">{step.title}</h3>
                  <p className="text-sm text-zinc-400 leading-relaxed">{step.description}</p>
                </motion.div>
              ))}
            </div>

            {/* Adjacent Customer Proof */}
            <div className="pt-14 border-t border-white/10">
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className="max-w-2xl mb-10"
              >
                <p className="text-xs sm:text-sm font-semibold text-[#E8761A] tracking-wide mb-2">
                  Driver Feedback
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  Trusted by families and travellers across Trichy
                </h2>
              </motion.div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {TESTIMONIALS.map((item, idx) => (
                  <motion.blockquote
                    key={item.name}
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{
                      duration: 0.45,
                      delay: idx * 0.08,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    whileHover={{ y: -3 }}
                    className="bg-[#141418] border border-white/10 rounded-2xl p-6 flex flex-col justify-between"
                  >
                    <p className="text-sm text-zinc-300 leading-relaxed">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                    <footer className="mt-5 pt-4 border-t border-white/10">
                      <p className="text-sm font-bold text-white">{item.name}</p>
                      <p className="text-xs text-zinc-400 mt-0.5">{item.trip}</p>
                    </footer>
                  </motion.blockquote>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* FAQ Section */}
        <section className="py-20 bg-[#101013] border-b border-white/10">
          <div className="max-w-4xl mx-auto px-6">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="mb-10"
            >
              <p className="text-xs sm:text-sm font-semibold text-[#E8761A] tracking-wide mb-2">
                Common Questions
              </p>
              <h2 className="text-3xl font-bold tracking-tight text-white">
                Everything to know before pick-up
              </h2>
            </motion.div>

            <div className="divide-y divide-white/10 border-t border-b border-white/10">
              {FAQ_ITEMS.map((faq, idx) => {
                const isOpen = openFaqIndex === idx;
                return (
                  <div key={faq.question}>
                    <button
                      type="button"
                      onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full py-5 flex items-center justify-between gap-4 text-left cursor-pointer group"
                    >
                      <span className="text-base font-semibold text-zinc-100 group-hover:text-[#E8761A] transition-colors">
                        {faq.question}
                      </span>
                      <ChevronDown
                        className={`w-5 h-5 text-zinc-400 shrink-0 transition-transform duration-200 ${
                          isOpen ? 'rotate-180 text-[#E8761A]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.2 }}
                          className="pb-5 pr-8 text-sm text-zinc-400 leading-relaxed"
                        >
                          {faq.answer}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Contact Us Section */}
        <section id="contact" className="py-20 bg-[#141418] text-white">
          <div className="max-w-7xl mx-auto px-6">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
              className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 pb-12 border-b border-white/10"
            >
              <div className="max-w-2xl">
                <p className="text-sm font-semibold text-[#E8761A] tracking-wide mb-2">
                  Contact Us
                </p>
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                  {BUSINESS_INFO.brandName}
                </h2>
                <p className="mt-1.5 text-sm font-medium text-zinc-300">
                  Operated by {BUSINESS_INFO.legalEntityName}
                </p>
                <p className="mt-2 text-base italic text-zinc-300">
                  &ldquo;{BUSINESS_INFO.tagline}&rdquo;
                </p>
                <p className="mt-4 text-sm text-zinc-300">
                  <span className="font-semibold text-white">{BUSINESS_INFO.managerName}</span>,{' '}
                  {BUSINESS_INFO.managerRole}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <motion.a
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.985 }}
                  href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#E8761A] hover:bg-[#f0832a] rounded-xl shadow-[0_10px_25px_-8px_rgba(232,118,26,0.65)] transition-colors whitespace-nowrap shrink-0"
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
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 hover:border-[#E8761A]/60 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="w-4 h-4 text-[#E8761A]" aria-hidden="true" />
                  <span>WhatsApp</span>
                </motion.a>
                <motion.a
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.985 }}
                  href={BUSINESS_INFO.googleMapsDirectionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 hover:border-[#E8761A]/60 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <Navigation className="w-4 h-4 text-[#E8761A]" aria-hidden="true" />
                  <span>Get Directions</span>
                </motion.a>
              </div>
            </motion.div>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
              {/* Phone Card */}
              <motion.div
                whileHover={{ y: -4 }}
                className="group bg-[#1c1c22] border border-white/10 hover:border-[#E8761A]/60 rounded-2xl p-6 transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-[#E8761A]/15 text-[#E8761A] flex items-center justify-center mb-5">
                  <Phone className="w-5 h-5" aria-hidden="true" />
                </div>
                <p className="text-xs font-medium text-zinc-400">Phone</p>
                <p className="mt-1 text-sm text-zinc-300">
                  {BUSINESS_INFO.managerName}, {BUSINESS_INFO.managerRole}
                </p>
                <div className="mt-4 flex flex-col gap-2 font-mono tabular-nums text-base font-semibold text-white">
                  <a
                    href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                    className="hover:text-[#E8761A] transition-colors w-fit"
                  >
                    {BUSINESS_INFO.phones[0]}
                  </a>
                  <a
                    href={`tel:${BUSINESS_INFO.phoneLinks[1]}`}
                    className="hover:text-[#E8761A] transition-colors w-fit"
                  >
                    {BUSINESS_INFO.phones[1]}
                  </a>
                </div>
              </motion.div>

              {/* Email Card */}
              <motion.div
                whileHover={{ y: -4 }}
                className="group bg-[#1c1c22] border border-white/10 hover:border-[#E8761A]/60 rounded-2xl p-6 transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-[#E8761A]/15 text-[#E8761A] flex items-center justify-center mb-5">
                  <Mail className="w-5 h-5" aria-hidden="true" />
                </div>
                <p className="text-xs font-medium text-zinc-400">Email</p>
                <p className="mt-1 text-sm text-zinc-300">{BUSINESS_INFO.fullLegalBrandName}</p>
                <a
                  href={`mailto:${BUSINESS_INFO.email}`}
                  className="mt-4 inline-block text-base font-semibold text-white hover:text-[#E8761A] transition-colors break-all"
                >
                  {BUSINESS_INFO.email}
                </a>
              </motion.div>

              {/* Location Card */}
              <motion.div
                whileHover={{ y: -4 }}
                className="group bg-[#1c1c22] border border-white/10 hover:border-[#E8761A]/60 rounded-2xl p-6 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="w-11 h-11 rounded-xl bg-[#E8761A]/15 text-[#E8761A] flex items-center justify-center mb-5">
                    <MapPin className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <p className="text-xs font-medium text-zinc-400">Address</p>
                  <p className="mt-2 text-base font-medium text-white leading-relaxed">
                    {BUSINESS_INFO.address}
                  </p>
                </div>
                <a
                  href={BUSINESS_INFO.googleMapsDirectionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#E8761A] hover:text-[#FACC15] hover:underline w-fit transition-colors"
                >
                  <Navigation className="w-4 h-4" aria-hidden="true" />
                  <span>Get Directions</span>
                </a>
              </motion.div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-[#09090b] text-zinc-300 border-t border-white/10">
        <div className="max-w-7xl mx-auto px-6 py-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-white/10">
            <div className="md:col-span-5">
              <GunaLogoMark inverted />
              <p className="mt-3 text-sm font-semibold text-white">
                {BUSINESS_INFO.fullLegalBrandName}
              </p>
              <p className="mt-1 text-sm italic text-zinc-400">
                &ldquo;{BUSINESS_INFO.tagline}&rdquo;
              </p>
              <p className="mt-3 text-xs text-zinc-400">
                {BUSINESS_INFO.managerName}, {BUSINESS_INFO.managerRole}
              </p>
            </div>

            <div className="md:col-span-4 space-y-2.5 text-sm">
              <div className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-[#E8761A] mt-0.5 shrink-0" aria-hidden="true" />
                <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono tabular-nums text-white">
                  <a
                    href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                    className="hover:text-[#E8761A] transition-colors"
                  >
                    {BUSINESS_INFO.phones[0]}
                  </a>
                  <span className="text-zinc-600">·</span>
                  <a
                    href={`tel:${BUSINESS_INFO.phoneLinks[1]}`}
                    className="hover:text-[#E8761A] transition-colors"
                  >
                    {BUSINESS_INFO.phones[1]}
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[#E8761A] mt-0.5 shrink-0" aria-hidden="true" />
                <a
                  href={`mailto:${BUSINESS_INFO.email}`}
                  className="text-zinc-300 hover:text-[#E8761A] transition-colors break-all"
                >
                  {BUSINESS_INFO.email}
                </a>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#E8761A] mt-0.5 shrink-0" aria-hidden="true" />
                <p className="text-zinc-400 leading-relaxed">{BUSINESS_INFO.address}</p>
              </div>
            </div>

            <div className="md:col-span-3 flex flex-wrap md:flex-col md:items-end gap-x-6 gap-y-2 text-sm text-zinc-300">
              <a href="#fleet" className="hover:text-[#E8761A] transition-colors">
                Search Cars
              </a>
              <a href="#rates" className="hover:text-[#E8761A] transition-colors">
                Rates & Terms
              </a>
              <a href="#destinations" className="hover:text-[#E8761A] transition-colors">
                Destinations
              </a>
              <a href="#contact" className="hover:text-[#E8761A] transition-colors">
                Contact
              </a>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-zinc-500">
            <p>
              © {new Date().getFullYear()} {BUSINESS_INFO.fullLegalBrandName}. All rights reserved.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <a
                href={COMPLIANCE_ROUTES.about}
                onClick={(e) => handleInternalLinkClick(e, COMPLIANCE_ROUTES.about)}
                className="hover:text-[#E8761A] transition-colors"
              >
                About Us
              </a>
              <a
                href={COMPLIANCE_ROUTES.privacy}
                onClick={(e) => handleInternalLinkClick(e, COMPLIANCE_ROUTES.privacy)}
                className="hover:text-[#E8761A] transition-colors"
              >
                Privacy Policy
              </a>
              <a
                href={COMPLIANCE_ROUTES.refund}
                onClick={(e) => handleInternalLinkClick(e, COMPLIANCE_ROUTES.refund)}
                className="hover:text-[#E8761A] transition-colors"
              >
                Refund &amp; Cancellation
              </a>
              <a
                href={COMPLIANCE_ROUTES.terms}
                onClick={(e) => handleInternalLinkClick(e, COMPLIANCE_ROUTES.terms)}
                className="hover:text-[#E8761A] transition-colors"
              >
                Terms &amp; Conditions
              </a>
              <button
                type="button"
                onClick={() => setActivePolicy('terms')}
                className="text-zinc-400 hover:text-[#E8761A] transition-colors cursor-pointer"
              >
                Quick Policy View
              </button>
              <span className="text-zinc-700" aria-hidden="true">
                |
              </span>
              <a
                href={BUSINESS_INFO.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#E8761A] transition-colors"
              >
                WhatsApp
              </a>
              <a
                href={BUSINESS_INFO.googleMapsDirectionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-[#E8761A] transition-colors"
              >
                Get Directions
              </a>
            </div>
          </div>
        </div>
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
