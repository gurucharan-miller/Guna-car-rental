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
import { BUSINESS_INFO } from '../data/fleetPresets';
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
        subtitle: `Razorpay online booking refunds & offline security deposit return terms`,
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
      <div className="space-y-5 text-sm sm:text-base text-zinc-300 leading-relaxed">
        <p>
          <strong className="text-white">{BUSINESS_INFO.fullLegalBrandName}</strong> is a
          registered self-drive car rental service headquartered in Tiruchirappalli, Tamil Nadu.
          Operating under the brand <strong className="text-white">{BUSINESS_INFO.brandName}</strong>
          , we provide well-maintained 5-seater and 7-seater self-drive vehicles for family trips,
          temple circuits, airport transfers, business travel, and South India road trips.
        </p>

        <div className="bg-[#1a1a21] border border-white/10 rounded-xl p-5 space-y-2.5 text-sm">
          <h3 className="text-white font-semibold text-base">Legal &amp; Registered Details</h3>
          <p>
            <span className="text-zinc-400">Brand &amp; Legal Entity:</span>{' '}
            <strong className="text-white">{BUSINESS_INFO.fullLegalBrandName}</strong>
          </p>
          <p>
            <span className="text-zinc-400">Registered Office Address:</span>{' '}
            <span className="text-zinc-100">{BUSINESS_INFO.address}</span>
          </p>
          <p>
            <span className="text-zinc-400">Operations Lead:</span>{' '}
            <span className="text-zinc-100">
              {BUSINESS_INFO.managerName}, {BUSINESS_INFO.managerRole}
            </span>
          </p>
          <p>
            <span className="text-zinc-400">Customer Support Phone:</span>{' '}
            <span className="font-mono text-zinc-100">{BUSINESS_INFO.phones.join(' / ')}</span>
          </p>
          <p>
            <span className="text-zinc-400">Official Email:</span>{' '}
            <a
              href={`mailto:${BUSINESS_INFO.email}`}
              className="text-[#E8761A] hover:underline"
            >
              {BUSINESS_INFO.email}
            </a>
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-white font-semibold text-base">Our Fleet &amp; Service Promise</h3>
          <ul className="list-disc pl-5 space-y-2 text-sm">
            <li>
              <strong className="text-white">Transparent Pricing:</strong> Clear 24-hour packages
              with 300 kms included, upfront per-km excess rates (₹6/km to ₹8/km depending on car
              model), and transparent FASTag settlement on return.
            </li>
            <li>
              <strong className="text-white">Fleet Range:</strong> Nissan Magnite, Maruti Suzuki
              Fronx, Maruti Suzuki Baleno, Maruti Suzuki Dzire, Renault Triber (7-Seater), Maruti
              Suzuki Ertiga (7-Seater), and Mahindra Bolero (7-Seater).
            </li>
            <li>
              <strong className="text-white">Verified Handover:</strong> Clean, road-ready cars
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
      <div className="space-y-4 text-sm sm:text-base text-zinc-300 leading-relaxed">
        <p>
          <strong className="text-white">{BUSINESS_INFO.fullLegalBrandName}</strong> respects your
          privacy and collects only the personal details strictly necessary to verify eligibility,
          confirm your self-drive car rental booking, and coordinate vehicle delivery in
          Tiruchirappalli.
        </p>

        <div className="space-y-2">
          <h3 className="text-white font-semibold text-base">1. Information We Collect</h3>
          <ul className="list-disc pl-5 space-y-1.5 text-sm">
            <li>
              Booking details submitted online or through our AI assistant: full name, 10-digit
              mobile number, optional email address, pickup location, travel dates, and trip notes.
            </li>
            <li>
              Payment reference metadata returned by Razorpay (Order ID, Payment ID, payment status,
              and amount) to issue booking confirmations and handle refunds if applicable.
            </li>
            <li>
              Original KYC documents (Aadhaar card, Driving Licence or Passport, and signed cheque
              leaf) verified strictly in person at vehicle delivery and returned upon safe vehicle
              handover.
            </li>
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="text-white font-semibold text-base">2. Payment Security (Razorpay)</h3>
          <p className="text-sm">
            Online booking payments are processed securely through{' '}
            <strong className="text-white">Razorpay</strong> (PCI-DSS compliant payment gateway).{' '}
            {BUSINESS_INFO.legalEntityName} never collects, views, or stores your UPI PIN,
            debit/credit card numbers, CVV, or netbanking passwords on its servers.
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-white font-semibold text-base">
            3. Data Usage, Sharing &amp; Retention
          </h3>
          <p className="text-sm">
            Your booking data is used solely for trip confirmation, customer support, regulatory
            recordkeeping, and fraud prevention. We do not sell or rent customer contact details to
            third-party marketers.
          </p>
        </div>

        <div className="bg-[#1a1a21] border border-white/10 rounded-xl p-4 text-xs sm:text-sm text-zinc-300 space-y-1">
          <p className="font-semibold text-white">Grievance &amp; Privacy Contact</p>
          <p>{BUSINESS_INFO.fullLegalBrandName}</p>
          <p>
            Attn: {BUSINESS_INFO.managerName} ({BUSINESS_INFO.managerRole}) · {BUSINESS_INFO.address}
          </p>
          <p>
            Email: {BUSINESS_INFO.email} · Phone: {BUSINESS_INFO.phones.join(' / ')}
          </p>
        </div>
      </div>
    );
  }

  if (type === 'refund') {
    return (
      <div className="space-y-4 text-sm sm:text-base text-zinc-300 leading-relaxed">
        <p>
          This Refund &amp; Cancellation Policy applies to all self-drive car rental reservations
          booked with <strong className="text-white">{BUSINESS_INFO.fullLegalBrandName}</strong>.
        </p>

        <div className="space-y-2">
          <h3 className="text-white font-semibold text-base">
            1. Pre-Booking &amp; Online Payment
          </h3>
          <p className="text-sm">
            Full trip rental payment is required before vehicle delivery to confirm a pre-booking;
            partial advance payments are not accepted. Customers paying online via Razorpay bear the
            transparent payment gateway &amp; GST convenience fee displayed before checkout so 100%
            of the rental fare settles to {BUSINESS_INFO.legalEntityName}.
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-white font-semibold text-base">2. Cancellation Eligibility</h3>
          <ul className="list-disc pl-5 space-y-2 text-sm">
            <li>
              <strong className="text-white">24+ Hours Before Scheduled Pickup:</strong> Eligible
              for a <strong className="text-white">100% refund of the rental fare</strong>{' '}
              (excluding non-refundable Razorpay payment gateway processing charges) or one free
              reschedule subject to fleet availability.
            </li>
            <li>
              <strong className="text-white">Within 24 Hours of Scheduled Pickup:</strong> Eligible
              for up to a <strong className="text-white">50% refund of the rental fare</strong>{' '}
              (excluding non-refundable payment gateway processing charges), subject to verification
              by {BUSINESS_INFO.managerName} ({BUSINESS_INFO.managerRole}).
            </li>
            <li>
              <strong className="text-white">No-Show or Failure to Present Original KYC:</strong>{' '}
              No-shows after scheduled pickup time, or inability to present mandatory original
              documents (Aadhaar, Driving Licence/Passport, signed cheque leaf, and security
              deposit) at delivery, may result in cancellation deductions per rental terms.
            </li>
          </ul>
        </div>

        <div className="space-y-2">
          <h3 className="text-white font-semibold text-base">
            3. Razorpay Refund Processing Timeline (5–7 Working Days)
          </h3>
          <p className="text-sm">
            Once a cancellation refund is approved, it is initiated through Razorpay and credited
            back strictly to the <strong className="text-white">original payment method</strong>{' '}
            (UPI, debit/credit card, or netbanking account) within{' '}
            <strong className="text-white">5–7 working days</strong>, depending on your bank or
            card issuer&apos;s settlement cycle.
          </p>
        </div>

        <div className="space-y-2">
          <h3 className="text-white font-semibold text-base">
            4. Offline Refundable Security Deposit Return Terms
          </h3>
          <p className="text-sm">
            The refundable security guarantee collected strictly offline at vehicle delivery (either
            a <strong className="text-white">₹10,000 cash/bank deposit or a two-wheeler</strong>{' '}
            along with the original KYC documents and signed cheque leaf) is{' '}
            <strong className="text-white">
              returned immediately upon safe vehicle handover
            </strong>{' '}
            at our Tiruchirappalli office after settling any actual FASTag toll usage, excess
            kilometres beyond 300 kms/24 hrs, late return hours, or verified vehicle damage.
          </p>
        </div>

        <div className="bg-[#1a1a21] border border-white/10 rounded-xl p-4 text-xs sm:text-sm text-zinc-300 space-y-1">
          <p className="font-semibold text-white">Cancellation &amp; Refund Support</p>
          <p>
            Call {BUSINESS_INFO.managerName} at {BUSINESS_INFO.phones.join(' / ')} or email{' '}
            {BUSINESS_INFO.email} with your Booking Reference Code (e.g. GUNA-XXXXXX) and Razorpay
            Payment ID.
          </p>
          <p className="text-zinc-400">{BUSINESS_INFO.address}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 text-sm sm:text-base text-zinc-300 leading-relaxed">
      <p>
        By booking or operating a self-drive vehicle from{' '}
        <strong className="text-white">{BUSINESS_INFO.fullLegalBrandName}</strong>, you agree to
        the following Terms &amp; Conditions:
      </p>

      <ul className="list-disc pl-5 space-y-2.5 text-sm">
        <li>
          <strong className="text-white">Standard Rental Cycle &amp; Allowance:</strong> 24 hours
          with <strong className="text-white">300 kms included</strong> per 24-hour cycle.
        </li>
        <li>
          <strong className="text-white">After 300 kms (Per-km Excess Charges):</strong> Nissan
          Magnite ₹6/km · Maruti Suzuki Fronx ₹7/km · Maruti Suzuki Baleno ₹8/km · Maruti Suzuki
          Dzire ₹8/km · Renault Triber ₹7/km · Maruti Suzuki Ertiga ₹8/km · Mahindra Bolero ₹8/km.
        </li>
        <li>
          <strong className="text-white">Expected Mileage Reference:</strong> Magnite 18–20 km/L ·
          Fronx 20–22 km/L · Baleno 22–24 km/L · Dzire 22–24 km/L · Triber / Ertiga / Bolero 15–18
          km/L. Fuel is borne by the customer.
        </li>
        <li>
          <strong className="text-white">Mandatory Original Documents at Delivery:</strong>{' '}
          Original Aadhaar card, original Driving Licence or Passport, 1 signed cheque leaf, and an
          offline refundable security guarantee (either a two-wheeler or ₹10,000 refundable
          deposit).
        </li>
        <li>
          <strong className="text-white">Pre-Booking &amp; Online Gateway Fee:</strong> Full trip
          payment is required prior to delivery (no partial advances). Online Razorpay checkouts
          include the transparent customer-borne payment gateway &amp; GST fee displayed prior to
          payment so 100% of the rental fare settles to {BUSINESS_INFO.legalEntityName}.
        </li>
        <li>
          <strong className="text-white">FASTag Tolls &amp; Tariffs:</strong> FASTag toll charges
          incurred during the trip are settled transparently upon return. Tariffs may vary during
          peak festival periods.
        </li>
        <li>
          <strong className="text-white">Customer Responsibility &amp; Lawful Use:</strong>{' '}
          Customers are responsible for traffic violations, accidents, recovery costs, and any
          internal or external damage occurring during the rental period (including while parked).
          Illegal, commercial sub-leasing, or criminal use of any rental vehicle is strictly
          prohibited.
        </li>
      </ul>

      <div className="bg-[#1a1a21] border border-white/10 rounded-xl p-4 text-xs sm:text-sm text-zinc-300 space-y-1">
        <p className="font-semibold text-white">{BUSINESS_INFO.fullLegalBrandName}</p>
        <p>{BUSINESS_INFO.address}</p>
        <p>
          Phone: {BUSINESS_INFO.phones.join(' / ')} · Email: {BUSINESS_INFO.email}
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
    <div className="min-h-screen bg-[#0b0b0d] text-zinc-100 flex flex-col">
      <header className="sticky top-0 z-30 bg-[#080b12]/95 backdrop-blur-md border-b border-white/10">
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
            className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-zinc-200 hover:text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-[#E8761A]" aria-hidden="true" />
            <span>Back to Home</span>
          </a>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-12 sm:py-16">
        <nav
          aria-label="Compliance documents"
          className="flex flex-wrap items-center gap-2 mb-8 pb-6 border-b border-white/10"
        >
          {navItems.map((item) => {
            const active = item.type === pageType;
            return (
              <a
                key={item.type}
                href={item.href}
                onClick={(e) => handleLinkClick(e, item.href)}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors border ${
                  active
                    ? 'bg-[#E8761A]/15 text-[#FDE6B0] border-[#E8761A]/50'
                    : 'bg-[#141418] text-zinc-300 border-white/10 hover:border-white/25 hover:text-white'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        <article className="bg-[#141418] border border-white/10 rounded-2xl p-6 sm:p-10 shadow-2xl">
          <div className="flex items-start gap-3.5 pb-6 mb-6 border-b border-white/10">
            <div className="w-11 h-11 rounded-xl bg-[#E8761A]/15 text-[#E8761A] flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {meta.title}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-zinc-400">{meta.subtitle}</p>
            </div>
          </div>

          <CompliancePolicyBody type={pageType} />
        </article>
      </main>

      <footer className="bg-[#09090b] border-t border-white/10 py-8 text-xs text-zinc-400">
        <div className="max-w-5xl mx-auto px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-zinc-200 font-semibold">{BUSINESS_INFO.fullLegalBrandName}</p>
            <p className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#E8761A] shrink-0" aria-hidden="true" />
              <span>{BUSINESS_INFO.address}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={`tel:${BUSINESS_INFO.phoneLinks[0]}`}
              className="inline-flex items-center gap-1.5 hover:text-[#E8761A] transition-colors font-mono"
            >
              <Phone className="w-3.5 h-3.5 text-[#E8761A]" aria-hidden="true" />
              <span>{BUSINESS_INFO.phones[0]}</span>
            </a>
            <a
              href={`mailto:${BUSINESS_INFO.email}`}
              className="inline-flex items-center gap-1.5 hover:text-[#E8761A] transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-[#E8761A]" aria-hidden="true" />
              <span>{BUSINESS_INFO.email}</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
