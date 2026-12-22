import React from 'react';
import {
  ArrowLeft,
  Building2,
  FileText,
  Mail,
  MapPin,
  Phone,
  RefreshCcw,
  ShieldCheck,
} from 'lucide-react';
import { BUSINESS_INFO, RENTAL_OFFERS, RENTAL_OFFERS_NOTE } from '../data/fleetPresets';
import { GunaLogoMark } from './GunaBrandMark';

export type CompliancePageType = 'about' | 'terms' | 'privacy' | 'refund';

export const COMPLIANCE_ROUTES: Record<CompliancePageType, string> = {
  about: '/about',
  terms: '/terms',
  privacy: '/privacy',
  refund: '/refund-policy',
};

export function getCompliancePageFromLocation(
  pathname: string,
  hash: string,
): CompliancePageType | null {
  const cleanPath = pathname.replace(/\/+$/, '').toLowerCase();
  const cleanHash = hash.replace(/^#/, '').replace(/\/+$/, '').toLowerCase();
  const candidates = [cleanPath, cleanHash];

  for (const candidate of candidates) {
    if (candidate === '/about' || candidate === '/about-us') return 'about';
    if (candidate === '/terms' || candidate === '/terms-and-conditions') return 'terms';
    if (candidate === '/privacy' || candidate === '/privacy-policy') return 'privacy';
    if (
      candidate === '/refund-policy' ||
      candidate === '/refund' ||
      candidate === '/cancellation-policy'
    ) {
      return 'refund';
    }
  }
  return null;
}

export function getComplianceMeta(type: CompliancePageType): {
  title: string;
  subtitle: string;
  path: string;
} {
  switch (type) {
    case 'about':
      return {
        title: 'About Us',
        subtitle: BUSINESS_INFO.fullLegalBrandName,
        path: COMPLIANCE_ROUTES.about,
      };
    case 'privacy':
      return {
        title: 'Privacy Policy',
        subtitle: `Data protection & payment privacy for ${BUSINESS_INFO.fullLegalBrandName}`,
        path: COMPLIANCE_ROUTES.privacy,
      };
    case 'refund':
      return {
        title: 'Refund & Cancellation Policy',
        subtitle: `Pay at Pickup cancellation terms & offline security deposit return policy`,
        path: COMPLIANCE_ROUTES.refund,
      };
    case 'terms':
    default:
      return {
        title: 'Terms & Conditions',
        subtitle: `Self-drive car rental tariff, KYC, usage & payment terms`,
        path: COMPLIANCE_ROUTES.terms,
      };
  }
}

export function CompliancePolicyBody({ type }: { type: CompliancePageType }) {
  if (type === 'about') {
    return (
      <div className="space-y-5 text-sm sm:text-base text-[#C9BEB2] leading-relaxed">
        <p>
          <strong className="text-[#FAF7F2]">{BUSINESS_INFO.fullLegalBrandName}</strong> is a
          registered self-drive car rental service headquartered in Tiruchirappalli, Tamil Nadu.
          Operating under the brand <strong className="text-[#FAF7F2]">{BUSINESS_INFO.brandName}</strong>
          , we provide well-maintained 5-seater and 7-seater self-drive vehicles for family trips,
          temple circuits, airport transfers, business travel, and South India road trips.
        </p>

        <div className="bg-[#0B0806]/90 border border-[#FF8A2B]/20 rounded-2xl p-5 space-y-2.5 text-sm">
          <h3 className="text-[#FAF7F2] font-semibold text-base">Legal &amp; Registered Details</h3>
          <p>
            <span className="text-[#8F857D]">Brand &amp; Legal Entity:</span>{' '}
            <strong className="text-[#FAF7F2]">{BUSINESS_INFO.fullLegalBrandName}</strong>
          </p>
          <p>
            <span className="text-[#8F857D]">Registered Office Address:</span>{' '}
            <span className="text-[#E7DED4]">{BUSINESS_INFO.address}</span>
          </p>
          <p>
            <span className="text-[#8F857D]">Operations Lead:</span>{' '}
            <span className="text-[#E7DED4]">
              {BUSINESS_INFO.managerName}, {BUSINESS_INFO.managerRole}
            </span>
          </p>
          <p>
            <span className="text-[#8F857D]">Customer Support Phone:</span>{' '}
            <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[#E7DED4]">
              <a
                href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
                className="text-[#FF8A2B] hover:text-[#FFB86C] hover:underline whitespace-nowrap"
              >
                +91 {BUSINESS_INFO.phones[0]}
              </a>
              <span aria-hidden="true" className="text-white/30">
                |
              </span>
              <a
                href={`tel:${BUSINESS_INFO.phoneLinks[1]}`}
                className="text-[#FF8A2B] hover:text-[#FFB86C] hover:underline whitespace-nowrap"
              >
                +91 {BUSINESS_INFO.phones[1]}
              </a>
            </span>
          </p>
          <p>
            <span className="text-[#8F857D]">Official Email:</span>{' '}
            <a
              href={`mailto:${BUSINESS_INFO.email}`}
              className="text-[#FF8A2B] hover:text-[#FFB86C] hover:underline"
            >
              {BUSINESS_INFO.email}
            </a>
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-[#FAF7F2] font-semibold text-base">Our Fleet &amp; Service Promise</h3>
          <ul className="list-disc pl-5 space-y-2 text-sm">
            <li>
              <strong className="text-[#FAF7F2]">Transparent Pricing:</strong> Clear Full-Day
              (24-hour, 300 kms included) and Half-Day (12-hour, 100 kms included at 60% of the
              24-hour base rate) packages, upfront per-km excess rates (₹6/km to ₹8/km depending on
              car model), and transparent FASTag settlement on return.
            </li>
            <li>
              <strong className="text-[#FAF7F2]">Fleet Range:</strong> Nissan Magnite, Maruti Suzuki
              Fronx, Maruti Suzuki Baleno, Maruti Suzuki Dzire, Renault Triber (7-Seater), Maruti
              Suzuki Ertiga (7-Seater), and Mahindra Bolero (7-Seater).
            </li>
            <li>
              <strong className="text-[#FAF7F2]">Verified Handover:</strong> Clean, road-ready cars
              delivered from our Tiruchirappalli hub with straightforward in-person original KYC
              verification.
            </li>
          </ul>
        </div>
      </div>
    );
  }

  if (type === 'privacy') {
    return (
      <div className="space-y-4 text-sm sm:text-base text-[#C9BEB2] leading-relaxed">
        <p>
          <strong className="text-[#FAF7F2]">{BUSINESS_INFO.fullLegalBrandName}</strong> respects your
          privacy and collects only the personal details strictly necessary to verify eligibility,
          confirm your self-drive car rental booking, and coordinate vehicle delivery in
          Tiruchirappalli.
        </p>

        <div className="space-y-2">
          <h3 className="text-[#FAF7F2] font-semibold text-base">1. Information We Collect</h3>
          <ul className="list-disc pl-5 space-y-1.5 text-sm">
            <li>
              Booking details submitted online or through our AI assistant: full name, 10-digit
              mobile number, optional email address, pickup location, travel dates, and trip notes.
            </li>
            <li>
              Booking confirmation details (booking reference code, chosen vehicle/package,
              estimated fare, and Pay at Pickup status).
            </li>
            <li>
              Original KYC documents (Original Driving Licence &amp; Original Aadhaar Card — or valid
              International Driving Permit &amp; original Passport for foreign nationals — plus
              Original Ration Card or Original Passport) verified strictly in person at vehicle
              delivery and returned upon safe vehicle handover and post-trip inspection.
            </li>
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="text-[#FAF7F2] font-semibold text-base">2. Pay at Pickup Policy</h3>
          <p className="text-sm">
            All reservations are confirmed with{' '}
            <strong className="text-[#FAF7F2]">Pay at Pickup</strong>. Rental payment is accepted
            directly at the Tiruchirappalli pickup hub via Cash, UPI, or Card.{' '}
            {BUSINESS_INFO.legalEntityName} never collects or stores your UPI PIN, debit/credit
            card numbers, CVV, or netbanking passwords on its servers.
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-[#FAF7F2] font-semibold text-base">
            3. Data Usage, Sharing &amp; Retention
          </h3>
          <p className="text-sm">
            Your booking data is used solely for trip confirmation, customer support, regulatory
            recordkeeping, and fraud prevention. We do not sell or rent customer contact details to
            third-party marketers.
          </p>
        </div>

        <div className="bg-[#0B0806]/90 border border-[#FF8A2B]/20 rounded-2xl p-4 text-xs sm:text-sm text-[#C9BEB2] space-y-1">
          <p className="font-semibold text-[#FAF7F2]">Grievance &amp; Privacy Contact</p>
          <p>{BUSINESS_INFO.fullLegalBrandName}</p>
          <p>
            Attn: {BUSINESS_INFO.managerName} ({BUSINESS_INFO.managerRole}) · {BUSINESS_INFO.address}
          </p>
          <p>
            Email:{' '}
            <a href={`mailto:${BUSINESS_INFO.email}`} className="text-[#FF8A2B] hover:underline">
              {BUSINESS_INFO.email}
            </a>{' '}
            · Phone:{' '}
            <a
              href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
              className="text-[#FF8A2B] hover:underline whitespace-nowrap"
            >
              +91 {BUSINESS_INFO.phones[0]}
            </a>{' '}
            /{' '}
            <a
              href={`tel:${BUSINESS_INFO.phoneLinks[1]}`}
              className="text-[#FF8A2B] hover:underline whitespace-nowrap"
            >
              +91 {BUSINESS_INFO.phones[1]}
            </a>
          </p>
        </div>
      </div>
    );
  }

  if (type === 'refund') {
    return (
      <div className="space-y-4 text-sm sm:text-base text-[#C9BEB2] leading-relaxed">
        <p>
          This Refund &amp; Cancellation Policy applies to all self-drive car rental reservations
          booked with <strong className="text-[#FAF7F2]">{BUSINESS_INFO.fullLegalBrandName}</strong>.
        </p>

        <div className="space-y-2">
          <h3 className="text-[#FAF7F2] font-semibold text-base">
            1. Booking Confirmation &amp; Pay at Pickup
          </h3>
          <p className="text-sm">
            Bookings are confirmed with <strong className="text-[#FAF7F2]">Pay at Pickup</strong> —
            pay the rental fare directly at our Tiruchirappalli pickup hub via Cash, UPI, or Card
            to {BUSINESS_INFO.legalEntityName}.
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-[#FAF7F2] font-semibold text-base">2. Cancellation Policy</h3>
          <ul className="list-disc pl-5 space-y-2 text-sm">
            <li>
              <strong className="text-[#FAF7F2]">More than 24 Hours Prior to Pickup:</strong> Please
              notify us early for cancellations or rescheduling (standard cancellation fee:{' '}
              <strong className="text-[#FAF7F2]">₹500</strong>).
            </li>
            <li>
              <strong className="text-[#FAF7F2]">Within 24 Hours of Pickup:</strong> Cancellations
              within 24 hours of scheduled pickup incur a flat{' '}
              <strong className="text-[#FAF7F2]">₹1,000 cancellation fee</strong>.
            </li>
            <li>
              <strong className="text-[#FAF7F2]">No-Show / After Pickup:</strong>{' '}
              <strong className="text-[#FAF7F2]">No refund is applicable</strong> after vehicle
              pickup, or upon failure to present mandatory original KYC documents (Original Driving
              Licence &amp; Original Aadhaar Card — or IDP + original Passport for foreign nationals
              — plus Original Ration Card or Original Passport, and offline refundable security
              deposit) at delivery.
            </li>
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="text-[#FAF7F2] font-semibold text-base">
            3. Cancellations &amp; Rescheduling
          </h3>
          <p className="text-sm">
            To cancel or reschedule your reservation, simply notify us via WhatsApp or phone with
            your Booking Reference Code. Any approved fare adjustment for a payment settled in
            person is handled directly at our Tiruchirappalli pickup hub.
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-[#FAF7F2] font-semibold text-base">
            4. Offline Refundable Security Deposit Return Terms
          </h3>
          <p className="text-sm">
            The offline refundable security deposit collected at vehicle delivery (either a{' '}
            <strong className="text-[#FAF7F2]">
              ₹10,000 refundable deposit or a two-wheeler with original RC
            </strong>
            ) is held safely until trip completion and{' '}
            <strong className="text-[#FAF7F2]">
              refunded / returned post-inspection at our Tiruchirappalli hub
            </strong>{' '}
            after deducting any applicable repairs, excess kilometres beyond 300 kms/24 hrs, fuel
            shortfall, actual FASTag tolls, late return hours, or traffic/parking fines.
          </p>
        </div>

        <div className="bg-[#0B0806]/90 border border-[#FF8A2B]/20 rounded-2xl p-4 text-xs sm:text-sm text-[#C9BEB2] space-y-1">
          <p className="font-semibold text-[#FAF7F2]">Cancellation &amp; Booking Support</p>
          <p>
            Call {BUSINESS_INFO.managerName} at{' '}
            <a
              href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
              className="text-[#FF8A2B] hover:underline whitespace-nowrap"
            >
              +91 {BUSINESS_INFO.phones[0]}
            </a>{' '}
            /{' '}
            <a
              href={`tel:${BUSINESS_INFO.phoneLinks[1]}`}
              className="text-[#FF8A2B] hover:underline whitespace-nowrap"
            >
              +91 {BUSINESS_INFO.phones[1]}
            </a>{' '}
            or email{' '}
            <a href={`mailto:${BUSINESS_INFO.email}`} className="text-[#FF8A2B] hover:underline">
              {BUSINESS_INFO.email}
            </a>{' '}
            with your Booking Reference Code (e.g. GUNA-XXXXXX).
          </p>
          <p className="text-[#8F857D]">{BUSINESS_INFO.address}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-sm sm:text-base text-[#C9BEB2] leading-relaxed">
      <p>
        By booking or operating a self-drive vehicle from{' '}
        <strong className="text-[#FAF7F2]">{BUSINESS_INFO.fullLegalBrandName}</strong>, you agree to
        the following Terms &amp; Conditions:
      </p>

      <ul className="list-disc pl-5 space-y-2.5 text-sm">
        <li>
          <strong className="text-[#FAF7F2]">Rental Packages &amp; Allowances:</strong>{' '}
          <strong className="text-[#FAF7F2]">Half Day</strong> (12 hours with 100 kms included,
          priced at 60% of the 24-hour base rate) and{' '}
          <strong className="text-[#FAF7F2]">Full Day / Standard Cycle</strong> (24 hours with 300
          kms included per 24-hour cycle). Base rental fare excludes fuel and FASTag tolls.
        </li>
        <li>
          <strong className="text-[#FAF7F2]">After 300 kms (Per-km Excess Charges):</strong> Nissan
          Magnite ₹6/km · Maruti Suzuki Fronx ₹7/km · Maruti Suzuki Baleno ₹8/km · Maruti Suzuki
          Dzire ₹8/km · Renault Triber ₹7/km · Maruti Suzuki Ertiga ₹8/km · Mahindra Bolero ₹8/km.
        </li>
        <li>
          <strong className="text-[#FAF7F2]">Fuel, Tolls &amp; Vehicle Substitution:</strong>{' '}
          <strong className="text-[#FAF7F2]">Full-to-Full Fuel Policy</strong> — the vehicle will be
          provided with a full tank of petrol/fuel at pickup and must be returned with a full tank
          at drop-off. Base fare excludes fuel and FASTag tolls (settled transparently at return).
          If a booked vehicle category is downgraded due to operational reasons, the fare difference
          will be refunded.
        </li>
        <li>
          <strong className="text-[#FAF7F2]">Expected Mileage Reference:</strong> Magnite 18–20 km/L ·
          Fronx 20–22 km/L · Baleno 22–24 km/L · Dzire 22–24 km/L · Triber / Ertiga / Bolero 15–18
          km/L.
        </li>
        <li>
          <strong className="text-[#FAF7F2]">Mandatory Original Documents &amp; Offline Deposit:</strong>{' '}
          <strong className="text-[#FAF7F2]">
            Original Driving Licence &amp; Original Aadhaar Card
          </strong>{' '}
          (both originals are mandatory at vehicle delivery; foreign nationals must present a valid
          International Driving Permit + original Passport),{' '}
          <strong className="text-[#FAF7F2]">Original Ration Card OR Original Passport</strong>{' '}
          (either original is mandatory), and an{' '}
          <strong className="text-[#FAF7F2]">offline refundable security deposit</strong> of either{' '}
          <strong className="text-[#FAF7F2]">₹10,000</strong> or a{' '}
          <strong className="text-[#FAF7F2]">two-wheeler with original RC</strong> held safely until
          trip completion and post-trip inspection.
        </li>
        <li>
          <strong className="text-[#FAF7F2]">Authorized Lead Driver &amp; Prohibited Uses:</strong>{' '}
          Only the verified lead driver is permitted to drive the vehicle, strictly for personal
          use. Commercial taxi/hire operations, racing/stunts, towing, alcohol or drug consumption
          (zero-tolerance), mobile phone usage while driving, carrying weapons or contraband,
          passenger/luggage overloading, and driving outside India or into restricted zones are
          strictly prohibited.
        </li>
        <li>
          <strong className="text-[#FAF7F2]">Pickup Inspection &amp; Key Handover:</strong>{' '}
          Customers must inspect and test-drive the vehicle at pickup and report any pre-existing
          scratches or dents with clear photos to{' '}
          <a
            href={`mailto:${BUSINESS_INFO.email}`}
            className="text-[#FF8A2B] hover:text-[#FFB86C] hover:underline"
          >
            {BUSINESS_INFO.email}
          </a>{' '}
          at trip start. The rental trip officially ends only when the vehicle and keys are returned
          at the designated Tiruchirappalli hub within agreed timings.
        </li>
        <li>
          <strong className="text-[#FAF7F2]">Damage, Theft, Deposit Refund &amp; Force Majeure:</strong>{' '}
          The customer is responsible for all repair, recovery, or loss costs for accidents, theft,
          or internal/external vehicle damage occurring during possession. The refundable security
          deposit is returned post-inspection after deducting any applicable repairs, excess km,
          fuel shortfall, FASTag tolls, or fines. {BUSINESS_INFO.legalEntityName} is not liable for
          delays or cancellations caused by force majeure events.
        </li>
        <li>
          <strong className="text-[#FAF7F2]">Traffic Rules &amp; Parking Fines:</strong> The customer
          is 100% liable for all traffic, signal-jump, overspeeding, toll-evasion, and no-parking
          fines as well as towing charges incurred during the rental period, and must submit
          official payment proof upon settlement.
        </li>
        <li>
          <strong className="text-[#FAF7F2]">Pay at Pickup &amp; Cancellation Policy:</strong>{' '}
          Bookings are confirmed with Pay at Pickup — pay the rental fare directly at the pickup hub
          via Cash, UPI, or Card. Cancellations{' '}
          <strong className="text-[#FAF7F2]">more than 24 hours prior to pickup</strong> incur a
          flat <strong className="text-[#FAF7F2]">₹500 cancellation fee</strong>; cancellations{' '}
          <strong className="text-[#FAF7F2]">within 24 hours of pickup</strong> incur a flat{' '}
          <strong className="text-[#FAF7F2]">₹1,000 cancellation fee</strong>.{' '}
          <strong className="text-[#FAF7F2]">No refund</strong> applies after vehicle pickup. To
          cancel or reschedule, simply notify us via WhatsApp or phone ({BUSINESS_INFO.phones[0]}).
        </li>
        <li>
          <strong className="text-[#FAF7F2]">Governing Law &amp; Jurisdiction:</strong> These Terms
          &amp; Conditions are governed by the laws of India, and any disputes shall be subject to
          the exclusive jurisdiction of the courts in{' '}
          <strong className="text-[#FAF7F2]">Tiruchirappalli, Tamil Nadu, India</strong>.
        </li>
      </ul>

      <div className="bg-[#0B0806]/90 border border-[#FF8A2B]/25 rounded-2xl p-5 space-y-3 text-xs sm:text-sm">
        <h3 className="text-[#FAF7F2] font-semibold text-base">Vehicle Offers &amp; Discounts</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {RENTAL_OFFERS.map((offer) => (
            <div
              key={offer.title}
              className="rounded-xl bg-white/[0.03] border border-[#FF8A2B]/18 p-3.5 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[#FAF7F2]">{offer.title}</span>
                <span className="font-mono text-xs font-bold text-[#FFB86C] shrink-0">
                  {offer.badge}
                </span>
              </div>
              <p className="text-xs text-[#A89E96]">{offer.description}</p>
            </div>
          ))}
        </div>
        <p className="text-xs text-[#8F857D] pt-1">Note: {RENTAL_OFFERS_NOTE}</p>
      </div>

      <div className="bg-[#0B0806]/90 border border-[#FF8A2B]/20 rounded-2xl p-4 text-xs sm:text-sm text-[#C9BEB2] space-y-1">
        <p className="font-semibold text-[#FAF7F2]">{BUSINESS_INFO.fullLegalBrandName}</p>
        <p>{BUSINESS_INFO.address}</p>
        <p>
          Phone:{' '}
          <a
            href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
            className="text-[#FF8A2B] hover:underline whitespace-nowrap"
          >
            +91 {BUSINESS_INFO.phones[0]}
          </a>{' '}
          /{' '}
          <a
            href={`tel:${BUSINESS_INFO.phoneLinks[1]}`}
            className="text-[#FF8A2B] hover:underline whitespace-nowrap"
          >
            +91 {BUSINESS_INFO.phones[1]}
          </a>{' '}
          · Email:{' '}
          <a href={`mailto:${BUSINESS_INFO.email}`} className="text-[#FF8A2B] hover:underline">
            {BUSINESS_INFO.email}
          </a>
        </p>
      </div>
    </div>
  );
}

interface CompliancePageProps {
  pageType: CompliancePageType;
  onNavigate: (path: string) => void;
}

export function CompliancePage({ pageType, onNavigate }: CompliancePageProps) {
  const meta = getComplianceMeta(pageType);

  const Icon =
    pageType === 'about'
      ? Building2
      : pageType === 'privacy'
        ? ShieldCheck
        : pageType === 'refund'
          ? RefreshCcw
          : FileText;

  const navItems: { type: CompliancePageType; label: string; href: string }[] = [
    { type: 'about', label: 'About Us', href: COMPLIANCE_ROUTES.about },
    { type: 'terms', label: 'Terms & Conditions', href: COMPLIANCE_ROUTES.terms },
    { type: 'privacy', label: 'Privacy Policy', href: COMPLIANCE_ROUTES.privacy },
    { type: 'refund', label: 'Refund & Cancellation', href: COMPLIANCE_ROUTES.refund },
  ];

  function handleLinkClick(e: React.MouseEvent<HTMLAnchorElement>, href: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigate(href);
  }

  return (
    <div className="min-h-screen bg-[#050403] text-[#FAF7F2] flex flex-col">
      <header className="sticky top-0 z-30 bg-[#080604]/92 backdrop-blur-md border-b border-[#FF8A2B]/15">
        <div className="max-w-5xl mx-auto px-6 h-20 flex items-center justify-between gap-4">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="whitespace-nowrap shrink-0"
            aria-label="GUNA Rent A Car Home"
          >
            <GunaLogoMark inverted />
          </a>

          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '/')}
            className="btn-obsidian-pill inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4 text-[#FF8A2B]" aria-hidden="true" />
            <span>Back to Home</span>
          </a>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-12 sm:py-16">
        <nav
          aria-label="Compliance documents"
          className="flex flex-wrap items-center gap-2.5 mb-8 pb-6 border-b border-white/[0.08]"
        >
          {navItems.map((item) => {
            const active = item.type === pageType;
            return (
              <a
                key={item.type}
                href={item.href}
                onClick={(e) => handleLinkClick(e, item.href)}
                className={`px-4 py-2 text-xs sm:text-sm font-semibold transition-all ${
                  active ? 'btn-amber-pill' : 'btn-obsidian-pill'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <article className="obsidian-bento-glow rounded-3xl p-6 sm:p-10">
          <div className="flex items-start gap-3.5 pb-6 mb-6 border-b border-white/[0.08]">
            <div className="w-11 h-11 rounded-2xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[#FF8A2B] flex items-center justify-center shrink-0 shadow-[0_0_20px_-6px_rgba(242,107,29,0.55)]">
              <Icon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#FAF7F2]">
                {meta.title}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-[#A89E96]">{meta.subtitle}</p>
            </div>
          </div>

          <CompliancePolicyBody type={pageType} />
        </article>
      </main>

      <footer className="bg-[#080604] border-t border-white/[0.08] py-8 text-xs text-[#A89E96]">
        <div className="max-w-5xl mx-auto px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-[#FAF7F2] font-semibold">{BUSINESS_INFO.fullLegalBrandName}</p>
            <p className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#FF8A2B] shrink-0" aria-hidden="true" />
              <span>{BUSINESS_INFO.address}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
              className="inline-flex items-center gap-1.5 hover:text-[#FFB86C] transition-colors font-mono"
            >
              <Phone className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
              <span>{BUSINESS_INFO.phones[0]}</span>
            </a>
            <a
              href={`mailto:${BUSINESS_INFO.email}`}
              className="inline-flex items-center gap-1.5 hover:text-[#FFB86C] transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
              <span>{BUSINESS_INFO.email}</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
