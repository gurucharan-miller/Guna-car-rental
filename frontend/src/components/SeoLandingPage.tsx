import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  CalendarCheck2,
  Car,
  ChevronDown,
  ChevronRight,
  Clock,
  Compass,
  Luggage,
  MapPin,
  Percent,
  Phone,
  PlaneLanding,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { BUSINESS_INFO } from '../data/fleetPresets';
import type { VehicleRecord } from '../types/rental';
import { calculateHalfDayRate, formatINR } from '../utils/rental';

export type SeoLandingPageKey = 'airport-trz' | 'seven-seater' | 'outstation';

export interface SeoLandingRouteMeta {
  pageKey: SeoLandingPageKey;
  slug: string;
  shortLabel: string;
  title: string;
  description: string;
}

export const SEO_LANDING_ROUTES: Record<SeoLandingPageKey, SeoLandingRouteMeta> = {
  'airport-trz': {
    pageKey: 'airport-trz',
    slug: '/trichy-airport-self-drive-cars',
    shortLabel: 'Trichy Airport (TRZ) Self-Drive',
    title: 'Trichy Airport Self-Drive Car Rental (TRZ) | GUNA Rent A Car',
    description:
      '24/7 self-drive car rental at Trichy International Airport (TRZ). Zero waiting, flight-synced terminal pickup, transparent rates & Pay at Pickup.',
  },
  'seven-seater': {
    pageKey: 'seven-seater',
    slug: '/7-seater-car-rental-trichy',
    shortLabel: '7-Seater Car Rental Trichy',
    title: '7-Seater Self-Drive Car Rental Trichy | GUNA Rent A Car',
    description:
      'Rent spacious 7-seater self-drive cars in Trichy: Ertiga, Bolero & Renault Triber. Half-Day & 24h tariffs with 300 km/day. Book with Pay at Pickup.',
  },
  outstation: {
    pageKey: 'outstation',
    slug: '/outstation-self-drive-trichy',
    shortLabel: 'Outstation Self-Drive from Trichy',
    title: 'Outstation Self-Drive Cars from Trichy | GUNA Rent A Car',
    description:
      'Plan self-drive road trips from Trichy to Ooty, Kodaikanal, Munnar, Rameswaram & Puducherry. 300 km/day included & 10% OFF on 4+ days. Pay at Pickup.',
  },
};

export const SEO_LANDING_ROUTE_LIST: SeoLandingRouteMeta[] = [
  SEO_LANDING_ROUTES['airport-trz'],
  SEO_LANDING_ROUTES['seven-seater'],
  SEO_LANDING_ROUTES.outstation,
];

interface FaqItem {
  question: string;
  answer: string;
}

const AIRPORT_FAQS: FaqItem[] = [
  {
    question: 'Do you provide 24/7 delivery at Trichy International Airport (TRZ)?',
    answer:
      'Yes. Our team hands over sanitized self-drive cars directly at TRZ terminal pickup points round-the-clock for both domestic and international arrivals, including late-night and early-morning flights.',
  },
  {
    question: 'What happens if my flight to Trichy (TRZ) is delayed?',
    answer:
      'Share your flight number when booking or message us on WhatsApp at 95976 83160. We track your flight timing and coordinate handover so there is zero stress if your arrival shifts.',
  },
  {
    question: 'Which original documents should I carry for airport pickup?',
    answer:
      'Please carry your original Driving Licence, original Aadhaar Card (or valid IDP + original Passport for foreign nationals), and original Ration Card or Passport, along with the ₹10,000 refundable deposit or a two-wheeler with original RC.',
  },
  {
    question: 'Can I pay directly at Trichy Airport instead of paying online?',
    answer:
      'Yes. Every booking on gunacars.com works on Pay at Pickup — settle the rental fare at vehicle handover via Cash, UPI, or Card with zero online booking fees.',
  },
];

const SEVEN_SEATER_FAQS: FaqItem[] = [
  {
    question: 'Which 7-seater self-drive cars are available in Trichy?',
    answer:
      'We offer three family-ready 7-seater vehicles: Renault Triber (₹2,500/24h · ₹1,500 Half-Day), Maruti Suzuki Ertiga (₹3,500/24h · ₹2,100 Half-Day), and Mahindra Bolero (₹3,500/24h · ₹2,100 Half-Day).',
  },
  {
    question: 'Are 7-seaters good for family weddings and temple circuits?',
    answer:
      'Yes. The Ertiga and Triber offer smooth highway comfort for Srirangam, Thanjavur, Rameswaram, and wedding convoys, while the Mahindra Bolero excels on rugged rural and ghat roads.',
  },
  {
    question: 'How many kilometres are included in Half-Day and 24-Hour packages?',
    answer:
      'Half-Day (12 hrs) includes 100 km and Daily (24 hrs) includes 300 km. Excess distance is billed transparently at ₹7/km for Triber and ₹8/km for Ertiga and Bolero.',
  },
  {
    question: 'Can I book a 7-seater for multi-day outstation trips from Trichy?',
    answer:
      'Yes. Multi-day bookings longer than 3 days qualify for our 10% OFF base rent offer. FASTag tolls are settled cleanly at return and fuel follows a fair Full-to-Full policy.',
  },
];

const OUTSTATION_ROUTES = [
  {
    name: 'Ooty (Udhagamandalam)',
    roundTripKm: '~630 km',
    driveTime: '6–6.5 hrs each way',
    bestCar: 'Ertiga / Bolero / Fronx',
    note: 'Cool Nilgiri hill climbs, hairpin bends, and weekend family estates.',
  },
  {
    name: 'Kodaikanal',
    roundTripKm: '~400 km',
    driveTime: '4.5–5 hrs each way',
    bestCar: 'Fronx / Ertiga / Bolero',
    note: 'Our most-booked hill station route from Trichy via Dindigul ghat roads.',
  },
  {
    name: 'Rameswaram & Dhanushkodi',
    roundTripKm: '~460 km',
    driveTime: '4.5–5 hrs each way',
    bestCar: 'Bolero / Ertiga / Dzire',
    note: 'Smooth coastal highway driving over Pamban Bridge for temple & beach trips.',
  },
  {
    name: 'Munnar',
    roundTripKm: '~530 km',
    driveTime: '6–6.5 hrs each way',
    bestCar: 'Fronx / Magnite / Ertiga',
    note: 'Scenic Western Ghats tea estates ideal for a 3-to-4-day road trip.',
  },
  {
    name: 'Puducherry',
    roundTripKm: '~430 km',
    driveTime: '4.5 hrs each way',
    bestCar: 'Baleno / Dzire / Triber',
    note: 'Relaxed weekend escape with cafés, French Quarter streets, and coastal drives.',
  },
];

const OUTSTATION_FAQS: FaqItem[] = [
  {
    question: 'What is the daily kilometre limit on outstation self-drive rentals?',
    answer:
      'Daily (24-hour) outstation bookings include 300 free km per day. Extra kilometres beyond your package allowance are billed transparently at ₹6–₹8/km depending on the chosen car model.',
  },
  {
    question: 'Do you offer a discount on longer outstation trips from Trichy?',
    answer:
      'Yes. Bookings exceeding 3 days (4+ days) automatically preview a flat 10% multi-day discount on base rent in our Outstation Trip Cost Calculator.',
  },
  {
    question: 'Can I drive GUNA self-drive cars to Kerala and Puducherry?',
    answer:
      'Yes. Our fleet travels smoothly across Tamil Nadu, Puducherry, and Kerala hill stations including Munnar, Ooty, Kodaikanal, and Rameswaram. Please mention your interstate route in booking notes.',
  },
  {
    question: 'How are fuel and FASTag tolls handled for outstation drives?',
    answer:
      'We follow a fair Full-to-Full fuel policy (handover full, return full). FASTag toll deductions during your trip are shared transparently and settled at vehicle return.',
  },
];

interface SeoLandingPageProps {
  pageKey: SeoLandingPageKey;
  vehicles: VehicleRecord[];
  onNavigate: (path: string) => void;
  onBookAirportPickup: () => void;
  onBookSevenSeater: (vehicleId: string) => void;
  onOpenTripCalculator: () => void;
  onPlanOutstationRoute: (routeNote: string) => void;
}

export function SeoLandingPage({
  pageKey,
  vehicles,
  onNavigate,
  onBookAirportPickup,
  onBookSevenSeater,
  onOpenTripCalculator,
  onPlanOutstationRoute,
}: SeoLandingPageProps) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const meta = SEO_LANDING_ROUTES[pageKey];

  const faqs = useMemo(() => {
    if (pageKey === 'airport-trz') return AIRPORT_FAQS;
    if (pageKey === 'seven-seater') return SEVEN_SEATER_FAQS;
    return OUTSTATION_FAQS;
  }, [pageKey]);

  const sevenSeaterVehicles = useMemo(() => {
    const matched = vehicles.filter(
      (v) =>
        v.seatingCapacity >= 7 ||
        v.category.includes('7-Seater') ||
        /ertiga|bolero|triber/i.test(`${v.make} ${v.model}`),
    );
    return matched.sort((a, b) => a.ratePer24Hours - b.ratePer24Hours);
  }, [vehicles]);

  useEffect(() => {
    setOpenFaqIndex(0);
  }, [pageKey]);

  // Inject dynamic FAQPage JSON-LD for rich snippet eligibility on each SEO landing page
  useEffect(() => {
    const scriptId = 'guna-seo-faq-jsonld';
    const existing = document.getElementById(scriptId);
    if (existing) existing.remove();

    const script = document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    script.text = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: item.answer,
        },
      })),
    });
    document.head.appendChild(script);

    return () => {
      const node = document.getElementById(scriptId);
      if (node) node.remove();
    };
  }, [faqs]);

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <div
      data-nav-theme="dark"
      className="relative min-h-screen bg-[#070707] text-[#FAF7F2] pt-24 sm:pt-32 pb-16 sm:pb-24 px-4 sm:px-6 overflow-x-clip"
    >
      {/* Subtle golden-orange ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 w-[720px] h-[280px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,138,43,0.16)_0%,transparent_72%)] blur-3xl"
      />

      <div className="relative z-10 max-w-6xl mx-auto space-y-12 sm:space-y-16">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-[#A89E96]">
          <a
            href="/"
            onClick={(e) => handleLink(e, '/')}
            className="hover:text-[#FFB86C] transition-colors"
          >
            Home
          </a>
          <ChevronRight className="w-3.5 h-3.5 text-[#6E655D]" aria-hidden="true" />
          <span className="text-[#FFB86C] font-medium">{meta.shortLabel}</span>
        </nav>

        {/* Page Hero */}
        {pageKey === 'airport-trz' && (
          <header className="obsidian-bento-glow rounded-3xl p-5 sm:p-10 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[11px] font-semibold text-[#FFB86C]">
              <PlaneLanding className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tiruchirappalli International Airport (TRZ)</span>
            </div>
            <div className="max-w-3xl space-y-3">
              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#FAF7F2]">
                Self-Drive Car Rental at{' '}
                <span className="text-[#FFB86C]">Trichy Airport (TRZ)</span>
              </h1>
              <p className="text-sm sm:text-base text-[#C9BEB2] leading-relaxed">
                Step off your flight and drive away without taxi queues or surge pricing. GUNA Rent
                A Car delivers sanitized 5 &amp; 7 seater self-drive cars right to Trichy
                International Airport 24/7 with transparent tariffs and Pay at Pickup.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={onBookAirportPickup}
                className="btn-amber-pill min-h-[46px] px-6 py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <PlaneLanding className="w-4 h-4" aria-hidden="true" />
                <span>Book TRZ Airport Pickup</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <a
                href="/rates"
                onClick={(e) => handleLink(e, '/rates')}
                className="btn-obsidian-pill min-h-[46px] px-6 py-3 text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <span>View 24-Hr &amp; Half-Day Rates</span>
              </a>
            </div>
          </header>
        )}

        {pageKey === 'seven-seater' && (
          <header className="obsidian-bento-glow rounded-3xl p-5 sm:p-10 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[11px] font-semibold text-[#FFB86C]">
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Family MPVs &amp; Rugged 7-Seater SUVs</span>
            </div>
            <div className="max-w-3xl space-y-3">
              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#FAF7F2]">
                7-Seater Self-Drive Car Rental{' '}
                <span className="text-[#FFB86C]">in Trichy</span>
              </h1>
              <p className="text-sm sm:text-base text-[#C9BEB2] leading-relaxed">
                Travelling with family, wedding guests, or a temple tour group? Choose from our
                maintained Renault Triber, Maruti Suzuki Ertiga, and Mahindra Bolero self-drive
                7-seaters with Half-Day (12h/100km) and Daily (24h/300km) tariffs.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
              <a
                href="/cars"
                onClick={(e) => handleLink(e, '/cars')}
                className="btn-amber-pill min-h-[46px] px-6 py-3 text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <span>Browse All Self-Drive Cars</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
              <a
                href="/rates"
                onClick={(e) => handleLink(e, '/rates')}
                className="btn-obsidian-pill min-h-[46px] px-6 py-3 text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <span>Compare Full Tariff Chart</span>
              </a>
            </div>
          </header>
        )}

        {pageKey === 'outstation' && (
          <header className="obsidian-bento-glow rounded-3xl p-5 sm:p-10 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[11px] font-semibold text-[#FFB86C]">
              <Compass className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tamil Nadu, Puducherry &amp; Kerala Road Trips</span>
            </div>
            <div className="max-w-3xl space-y-3">
              <h1 className="text-2xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#FAF7F2]">
                Outstation Self-Drive Cars{' '}
                <span className="text-[#FFB86C]">from Trichy</span>
              </h1>
              <p className="text-sm sm:text-base text-[#C9BEB2] leading-relaxed">
                Hit the highway on your own schedule to Ooty, Kodaikanal, Rameswaram, Munnar, or
                Puducherry. Every 24-hour booking includes 300 km/day, transparent excess km rates,
                and flat 10% OFF on 4+ day trips with Pay at Pickup.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
              <button
                type="button"
                onClick={onOpenTripCalculator}
                className="btn-amber-pill min-h-[46px] px-6 py-3 text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Calculator className="w-4 h-4" aria-hidden="true" />
                <span>Open Outstation Trip Calculator</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <a
                href="/cars"
                onClick={(e) => handleLink(e, '/cars')}
                className="btn-obsidian-pill min-h-[46px] px-6 py-3 text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <span>Search Available Cars</span>
              </a>
            </div>
          </header>
        )}

        {/* Main Content Section Per Landing Page */}
        {pageKey === 'airport-trz' && (
          <section className="space-y-6">
            <h2 className="text-xl sm:text-3xl font-bold text-[#FAF7F2]">
              Why flyers choose GUNA at Trichy Airport (TRZ)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
              {[
                {
                  icon: Clock,
                  title: '24/7 Flight-Synced Pickup',
                  desc: 'Landing on a midnight Gulf flight or an early Chennai hop? Share your flight number and our coordinator meets you right at TRZ arrival timing.',
                },
                {
                  icon: ShieldCheck,
                  title: 'Zero Waiting, Pay at Pickup',
                  desc: 'Reserve online in under a minute with zero advance forced on the site. Inspect your car and pay via Cash, UPI, or Card directly at handover.',
                },
                {
                  icon: MapPin,
                  title: 'All Trichy & Highway Hubs',
                  desc: 'Drive straight to Srirangam, Thillai Nagar, Thanjavur, Kodaikanal, or anywhere across Tamil Nadu with 300 km/day included.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <article key={item.title} className="obsidian-bento rounded-3xl p-5 sm:p-6 space-y-3">
                    <div className="w-10 h-10 rounded-2xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[#FF8A2B] flex items-center justify-center">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-[#FAF7F2]">{item.title}</h3>
                    <p className="text-xs sm:text-sm text-[#C9BEB2] leading-relaxed">{item.desc}</p>
                  </article>
                );
              })}
            </div>

            <div className="rounded-3xl bg-[#0C0907] border border-[#FF8A2B]/25 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#FFB86C]">Quick Terminal Coordination</p>
                <p className="text-sm sm:text-base font-bold text-[#FAF7F2]">
                  Need an urgent car at TRZ? Call {BUSINESS_INFO.phones[0]} or book online now.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={onBookAirportPickup}
                  className="btn-amber-pill min-h-[44px] px-5 py-2.5 text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  Pre-Fill TRZ Booking
                </button>
                <a
                  href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                  className="btn-obsidian-pill min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
                  <span>Call Desk</span>
                </a>
              </div>
            </div>
          </section>
        )}

        {pageKey === 'seven-seater' && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <h2 className="text-xl sm:text-3xl font-bold text-[#FAF7F2]">
                Our 7-Seater Fleet &amp; Transparent Tariffs
              </h2>
              <p className="text-xs text-[#A89E96]">
                Half-Day: 12 hrs / 100 km · Daily: 24 hrs / 300 km
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
              {sevenSeaterVehicles.map((vehicle) => {
                const halfDayRate = calculateHalfDayRate(vehicle.ratePer24Hours);
                return (
                  <article
                    key={vehicle.id}
                    className="obsidian-bento-glow rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-[#FFB86C]">
                            {vehicle.category} · 7 Seater
                          </p>
                          <h3 className="text-lg sm:text-xl font-bold text-[#FAF7F2] mt-0.5">
                            {vehicle.make} {vehicle.model}
                          </h3>
                        </div>
                        <span className="w-9 h-9 rounded-xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/30 text-[#FF8A2B] flex items-center justify-center shrink-0">
                          <Car className="w-4 h-4" aria-hidden="true" />
                        </span>
                      </div>

                      <div className="rounded-2xl bg-[#070707] border border-white/[0.1] p-3.5 space-y-2 text-xs sm:text-sm tabular-nums">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[#B8ADA2]">Daily (24 hrs / 300 km)</span>
                          <span className="font-mono font-bold text-[#FFB86C]">
                            {formatINR(vehicle.ratePer24Hours)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.08]">
                          <span className="text-[#B8ADA2]">Half-Day (12 hrs / 100 km)</span>
                          <span className="font-mono font-semibold text-[#FAF7F2]">
                            {formatINR(halfDayRate)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.08] text-xs">
                          <span className="text-[#8F857D]">Excess km charge</span>
                          <span className="font-mono text-[#D6CBC0]">₹{vehicle.excessKmRate}/km</span>
                        </div>
                      </div>

                      <p className="text-xs sm:text-sm text-[#C9BEB2] leading-relaxed">
                        {vehicle.notes}
                      </p>

                      <div className="flex flex-wrap gap-2 text-[11px] text-[#D6CBC0]">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] border border-white/[0.1] px-2.5 py-1">
                          <Users className="w-3 h-3 text-[#FF8A2B]" aria-hidden="true" />
                          <span>7 Adults</span>
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.05] border border-white/[0.1] px-2.5 py-1">
                          <Luggage className="w-3 h-3 text-[#FF8A2B]" aria-hidden="true" />
                          <span>Family Luggage Space</span>
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onBookSevenSeater(vehicle.id)}
                      className="btn-amber-pill w-full min-h-[44px] px-4 py-2.5 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Book {vehicle.model} Now</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {pageKey === 'outstation' && (
          <section className="space-y-8">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                {
                  icon: CalendarCheck2,
                  label: '300 km / Day Included',
                  sub: 'On every 24-hour outstation rental',
                },
                {
                  icon: Percent,
                  label: 'Flat 10% OFF on 4+ Days',
                  sub: 'Multi-day savings on base rental fare',
                },
                {
                  icon: ShieldCheck,
                  label: 'Pay at Pickup',
                  sub: 'Cash, UPI, or Card directly at handover',
                },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <div key={stat.label} className="obsidian-bento rounded-2xl p-4 sm:p-5 flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/30 text-[#FF8A2B] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#FAF7F2]">{stat.label}</p>
                      <p className="text-xs text-[#A89E96] mt-0.5">{stat.sub}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <h2 className="text-xl sm:text-3xl font-bold text-[#FAF7F2]">
                  Popular Outstation Routes from Trichy
                </h2>
                <button
                  type="button"
                  onClick={onOpenTripCalculator}
                  className="text-xs font-semibold text-[#FFB86C] hover:underline inline-flex items-center gap-1 w-fit cursor-pointer"
                >
                  <span>Estimate custom route &amp; fuel cost</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                {OUTSTATION_ROUTES.map((route) => (
                  <article
                    key={route.name}
                    className="obsidian-bento rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="text-base sm:text-lg font-bold text-[#FAF7F2]">
                          {route.name}
                        </h3>
                        <span className="font-mono tabular-nums text-xs font-semibold text-[#FFB86C] whitespace-nowrap">
                          {route.roundTripKm} RT
                        </span>
                      </div>
                      <p className="text-xs text-[#A89E96] mt-1">{route.driveTime}</p>
                      <p className="mt-2.5 text-xs sm:text-sm text-[#C9BEB2] leading-relaxed">
                        {route.note}
                      </p>
                    </div>

                    <div className="pt-3.5 border-t border-white/[0.08] flex items-center justify-between gap-3">
                      <span className="text-[11px] text-[#8F857D] truncate">
                        Best fit: {route.bestCar}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onPlanOutstationRoute(
                            `Outstation trip from Trichy to ${route.name} (${route.roundTripKm} round trip)`,
                          )
                        }
                        className="btn-amber-pill min-h-[38px] px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Plan Route
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Topic-Specific FAQ Accordion */}
        <section className="space-y-5">
          <h2 className="text-xl sm:text-3xl font-bold text-[#FAF7F2]">
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {faqs.map((faq, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={faq.question}
                  className={`rounded-2xl border transition-colors ${
                    isOpen
                      ? 'bg-[#120D09] border-[#FF8A2B]/55'
                      : 'bg-[#0C0907] border-white/[0.1] hover:border-[#FF8A2B]/35'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    aria-expanded={isOpen}
                    className="w-full min-h-[48px] px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-semibold text-[#FAF7F2]">
                      {faq.question}
                    </span>
                    <ChevronDown
                      className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[#FFB86C]' : 'text-[#8F857D]'
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-xs sm:text-sm text-[#C9BEB2] leading-relaxed">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Internal Cross-Links Strip */}
        <section className="pt-8 border-t border-white/[0.08] space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#FFB86C]">
            Explore More Trichy Self-Drive Guides
          </p>
          <div className="flex flex-wrap gap-2.5">
            {SEO_LANDING_ROUTE_LIST.filter((r) => r.pageKey !== pageKey).map((route) => (
              <a
                key={route.slug}
                href={route.slug}
                onClick={(e) => handleLink(e, route.slug)}
                className="btn-obsidian-pill min-h-[42px] px-4 py-2 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5"
              >
                <span>{route.shortLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
              </a>
            ))}
            <a
              href="/cars"
              onClick={(e) => handleLink(e, '/cars')}
              className="btn-obsidian-pill min-h-[42px] px-4 py-2 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5"
            >
              <span>Search All Cars</span>
            </a>
            <a
              href="/rates"
              onClick={(e) => handleLink(e, '/rates')}
              className="btn-obsidian-pill min-h-[42px] px-4 py-2 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5"
            >
              <span>Full Rates &amp; Terms</span>
            </a>
          </div>
        </section>
      </div>
    </div>
  );
}
