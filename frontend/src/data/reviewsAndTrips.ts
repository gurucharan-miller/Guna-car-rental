export interface CustomerReviewItem {
  id: string;
  name: string;
  tripRoute: string;
  packageLabel: string;
  vehicle: string;
  rating: number;
  dateLabel: string;
  quote: string;
}

export interface HappyCustomerPhoto {
  id: string;
  /**
   * Drop in your real Cloudinary key-handover photo URL here anytime
   * (e.g. "https://res.cloudinary.com/your-cloud/image/upload/q_auto,f_auto/delivery-01.jpg")
   * without touching any component code.
   */
  imageUrl: string;
  alt: string;
  caption: string;
  carLabel: string;
  location: string;
}

export interface OutstationCalculatorDestination {
  id: string;
  name: string;
  region: string;
  roundTripKm: number;
  driveTimeOneWay: string;
  suggestedDays: number;
  highlight: string;
}

export const APPROX_FUEL_PRICE_PER_LITER = 102;
export const MULTI_DAY_DISCOUNT_THRESHOLD = 3; // Strictly > 3 days (4+ days)
export const MULTI_DAY_DISCOUNT_PERCENT = 10; // Matches RENTAL_OFFERS: 10% OFF for > 3 days

export const GOOGLE_REVIEW_SUMMARY = {
  rating: '4.9',
  totalLabel: '4.9★ on Google • Verified Trichy Customers',
  subline:
    'Trusted for on-time Trichy Airport & city handovers, transparent Pay at Pickup fares, and clean self-drive cars.',
  /**
   * Replace this URL with your direct Google Business Profile review link
   * (e.g. "https://g.page/r/YOUR_PLACE_ID/review") anytime.
   */
  writeReviewUrl:
    'https://www.google.com/maps/search/?api=1&query=GUNA+Rent+A+Car+No.+305,+Keelavayalur,+Somarasampettai,+Tiruchirappalli+-+620102,+Tamil+Nadu',
};

export const CUSTOMER_REVIEWS: CustomerReviewItem[] = [
  {
    id: 'rev-karthik-ertiga',
    name: 'Karthik Subramanian',
    tripRoute: 'Trichy to Kodaikanal',
    packageLabel: 'Daily Package · 3 Days',
    vehicle: 'Maruti Suzuki Ertiga',
    rating: 5,
    dateLabel: 'Verified Trichy Customer',
    quote:
      'Picked up the Ertiga near Somarasampettai for our family trip to Kodaikanal. Clean 7-seater cabin, exact ₹3,500/24-hr tariff with 300 km/day included, and quick Pay at Pickup handover with zero hidden charges.',
  },
  {
    id: 'rev-priya-baleno',
    name: 'Priya Venkatesh',
    tripRoute: 'Trichy to Thanjavur & Velankanni',
    packageLabel: 'Daily Package · 2 Days',
    vehicle: 'Maruti Suzuki Baleno',
    rating: 5,
    dateLabel: 'Verified Trichy Customer',
    quote:
      'Vijay explained the required original documents clearly before we arrived so key handover took barely ten minutes. Great 22–24 km/L mileage and spotless interiors for our temple trip.',
  },
  {
    id: 'rev-aravindhan-magnite',
    name: 'Aravindhan Natarajan',
    tripRoute: 'Trichy Airport Pickup to Madurai',
    packageLabel: 'Daily Package · 2 Days',
    vehicle: 'Nissan Magnite',
    rating: 5,
    dateLabel: 'Verified Airport Pickup',
    quote:
      'Landed late evening at Trichy Airport (TRZ) and the Magnite was ready right on time. Transparent ₹2,000/day rate, ₹6/km extra distance billing, and easy Pay at Pickup via UPI.',
  },
  {
    id: 'rev-vignesh-fronx',
    name: 'Vigneshwaran R.',
    tripRoute: 'Trichy to Munnar',
    packageLabel: 'Daily Package · 4 Days',
    vehicle: 'Maruti Suzuki Fronx',
    rating: 5,
    dateLabel: 'Verified Trichy Customer',
    quote:
      'Smooth coupe SUV for the ghat roads to Munnar. Got the multi-day 10% base rent discount automatically, FASTag tolls were settled cleanly at return, and full-to-full fuel kept everything fair.',
  },
  {
    id: 'rev-meena-dzire',
    name: 'Meenakshi Sundaram',
    tripRoute: 'Srirangam & Trichy City Errands',
    packageLabel: 'Half Day (12 hrs • 100 km)',
    vehicle: 'Maruti Suzuki Dzire',
    rating: 5,
    dateLabel: 'Verified Local Trip',
    quote:
      'Booked the Half-Day Dzire package for family wedding visits around Srirangam and Thillai Nagar. Paying 60% of the daily rate instead of a full day saved money and the sedan boot fit all our luggage.',
  },
  {
    id: 'rev-suresh-bolero',
    name: 'Suresh Babu K.',
    tripRoute: 'Trichy to Rameswaram & Dhanushkodi',
    packageLabel: 'Daily Package · 2 Days',
    vehicle: 'Mahindra Bolero',
    rating: 5,
    dateLabel: 'Verified Family Trip',
    quote:
      'Solid 7-seater Bolero for seven of us heading to Rameswaram. Plenty of AC cooling, crisp pickup near Central Bus Stand, and no advance forced on the website — we paid directly at pickup.',
  },
  {
    id: 'rev-deepak-triber',
    name: 'Deepak Rajendran',
    tripRoute: 'Trichy to Puducherry',
    packageLabel: 'Daily Package · 2 Days',
    vehicle: 'Renault Triber',
    rating: 5,
    dateLabel: 'Verified Weekend Escape',
    quote:
      'The Triber is unbeatable value for a weekend group trip to Puducherry. Easy WhatsApp confirmation, modular seating for our friends, and genuine hospitality from the GUNA team.',
  },
];

/**
 * Happy Customer Deliveries photo strip.
 * Swap `imageUrl` entries with real Cloudinary key-handover URLs anytime
 * (keep aspect ratio around 4:3 or 16:10 for crisp framing).
 */
export const HAPPY_CUSTOMER_PHOTOS: HappyCustomerPhoto[] = [
  {
    id: 'del-ertiga-trz',
    imageUrl: '/src/assets/images/premium_family_mpv_1797002704214.jpg',
    alt: 'Maruti Suzuki Ertiga ready for family delivery at Trichy Airport',
    caption: 'Family pickup · Kodaikanal weekend',
    carLabel: 'Maruti Suzuki Ertiga',
    location: 'Trichy Airport (TRZ)',
  },
  {
    id: 'del-fronx-hub',
    imageUrl: '/src/assets/images/premium_compact_suv_1797002700209.jpg',
    alt: 'Maruti Suzuki Fronx prepped for self-drive handover in Somarasampettai',
    caption: 'Freshly detailed before handover',
    carLabel: 'Maruti Suzuki Fronx',
    location: 'Somarasampettai Hub',
  },
  {
    id: 'del-baleno-srirangam',
    imageUrl: '/src/assets/images/premium_hatchback_1797002702452.jpg',
    alt: 'Maruti Suzuki Baleno prepared for a temple circuit drive',
    caption: 'Morning key handover · Delta circuit',
    carLabel: 'Maruti Suzuki Baleno',
    location: 'Srirangam, Trichy',
  },
  {
    id: 'del-dzire-busstand',
    imageUrl: '/src/assets/images/premium_sedan_1797002701922.jpg',
    alt: 'Maruti Suzuki Dzire sedan staged for Half-Day pickup',
    caption: 'Half-Day wedding & city drive',
    carLabel: 'Maruti Suzuki Dzire',
    location: 'Thillai Nagar, Trichy',
  },
  {
    id: 'del-bolero-rameswaram',
    imageUrl: '/src/assets/images/premium_seven_suv_1797002705184.jpg',
    alt: 'Mahindra Bolero ready for outstation family trip from Trichy',
    caption: '7-Seater group trip · Rameswaram',
    carLabel: 'Mahindra Bolero',
    location: 'Central Bus Stand',
  },
];

export const OUTSTATION_CALCULATOR_DESTINATIONS: OutstationCalculatorDestination[] = [
  {
    id: 'thanjavur-kumbakonam',
    name: 'Thanjavur & Kumbakonam',
    region: 'Cauvery Delta Circuit',
    roundTripKm: 190,
    driveTimeOneWay: '2 hr',
    suggestedDays: 1,
    highlight: 'Comfortably within 1-day 300 km free allowance.',
  },
  {
    id: 'kodaikanal',
    name: 'Kodaikanal',
    region: 'Dindigul Hills, Tamil Nadu',
    roundTripKm: 400,
    driveTimeOneWay: '4 hr 15 min',
    suggestedDays: 2,
    highlight: 'Popular weekend hill escape via smooth ghat roads.',
  },
  {
    id: 'puducherry',
    name: 'Puducherry',
    region: 'Coromandel Coast',
    roundTripKm: 430,
    driveTimeOneWay: '4 hr',
    suggestedDays: 2,
    highlight: 'Relaxed NH38 & ECR coastal getaway.',
  },
  {
    id: 'rameswaram-dhanushkodi',
    name: 'Rameswaram & Dhanushkodi',
    region: 'Pamban Coastline',
    roundTripKm: 460,
    driveTimeOneWay: '4 hr 30 min',
    suggestedDays: 2,
    highlight: 'Iconic sea-bridge pilgrimage drive for families.',
  },
  {
    id: 'munnar',
    name: 'Munnar',
    region: 'Western Ghats, Kerala',
    roundTripKm: 530,
    driveTimeOneWay: '6 hr',
    suggestedDays: 3,
    highlight: 'Misty tea estates and scenic valley hairpins.',
  },
  {
    id: 'ooty-coonoor',
    name: 'Ooty & Coonoor',
    region: 'Nilgiris Highlands',
    roundTripKm: 590,
    driveTimeOneWay: '6 hr 30 min',
    suggestedDays: 3,
    highlight: 'Classic Nilgiris road trip best paced over 3–4 days.',
  },
];
