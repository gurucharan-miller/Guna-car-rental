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
   * Matches against live Firestore vehicles (make/model substring, case-insensitive)
   * so the real uploaded Cloudinary/Firestore photo is displayed automatically.
   */
  matchModel: string;
  /**
   * Optional: Paste a real key-handover Cloudinary URL here anytime
   * (e.g. "https://res.cloudinary.com/your-cloud/image/upload/q_auto,f_auto/handover-01.jpg")
   * to override the vehicle's uploaded photo without touching component code.
   */
  overridePhotoUrl?: string;
  alt: string;
  caption: string;
  carLabel: string;
  location: string;
}

export interface CalculatorGeoPoint {
  lat: number;
  lng: number;
}

export interface StartLocationOption {
  id: string;
  name: string;
  shortLabel: string;
  coords: CalculatorGeoPoint;
  isTrichyHub: boolean;
}

export interface OutstationCalculatorDestination {
  id: string;
  name: string;
  region: string;
  roundTripKm: number; // Accurate round-trip km starting from Tiruchirappalli (Trichy)
  driveTimeOneWay: string;
  suggestedDays: number;
  highlight: string;
  coords: CalculatorGeoPoint;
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
 * Happy Customer Deliveries photo slots.
 * Each slot automatically pulls the real uploaded Firestore/Cloudinary photo
 * for its matching `matchModel`. To show a specific customer key-handover photo,
 * add `overridePhotoUrl: "https://res.cloudinary.com/..."`.
 */
export const HAPPY_CUSTOMER_PHOTOS: HappyCustomerPhoto[] = [
  {
    id: 'del-ertiga-trz',
    matchModel: 'ertiga',
    alt: 'Maruti Suzuki Ertiga ready for family delivery at Trichy Airport',
    caption: 'Family pickup · Kodaikanal weekend',
    carLabel: 'Maruti Suzuki Ertiga',
    location: 'Trichy Airport (TRZ)',
  },
  {
    id: 'del-fronx-hub',
    matchModel: 'fronx',
    alt: 'Maruti Suzuki Fronx prepped for self-drive handover in Somarasampettai',
    caption: 'Freshly detailed before handover',
    carLabel: 'Maruti Suzuki Fronx',
    location: 'Somarasampettai Hub',
  },
  {
    id: 'del-baleno-srirangam',
    matchModel: 'baleno',
    alt: 'Maruti Suzuki Baleno prepared for a temple circuit drive',
    caption: 'Morning key handover · Delta circuit',
    carLabel: 'Maruti Suzuki Baleno',
    location: 'Srirangam, Trichy',
  },
  {
    id: 'del-dzire-busstand',
    matchModel: 'dzire',
    alt: 'Maruti Suzuki Dzire sedan staged for Half-Day pickup',
    caption: 'Half-Day wedding & city drive',
    carLabel: 'Maruti Suzuki Dzire',
    location: 'Thillai Nagar, Trichy',
  },
  {
    id: 'del-bolero-rameswaram',
    matchModel: 'bolero',
    alt: 'Mahindra Bolero ready for outstation family trip from Trichy',
    caption: '7-Seater group trip · Rameswaram',
    carLabel: 'Mahindra Bolero',
    location: 'Central Bus Stand',
  },
  {
    id: 'del-magnite-madurai',
    matchModel: 'magnite',
    alt: 'Nissan Magnite ready for Trichy Airport self-drive pickup',
    caption: 'Airport express pickup · Madurai',
    carLabel: 'Nissan Magnite',
    location: 'Trichy Airport (TRZ)',
  },
  {
    id: 'del-triber-pondy',
    matchModel: 'triber',
    alt: 'Renault Triber 7-seater ready for weekend highway drive',
    caption: 'Friends weekend · Puducherry',
    carLabel: 'Renault Triber',
    location: 'Central Bus Stand',
  },
];

export const START_LOCATION_OPTIONS: StartLocationOption[] = [
  {
    id: 'trichy-city',
    name: 'Tiruchirappalli (Trichy)',
    shortLabel: 'Trichy City',
    coords: { lat: 10.7905, lng: 78.7047 },
    isTrichyHub: true,
  },
  {
    id: 'trichy-airport',
    name: 'Trichy International Airport (TRZ)',
    shortLabel: 'Trichy Airport',
    coords: { lat: 10.7654, lng: 78.7097 },
    isTrichyHub: true,
  },
  {
    id: 'srirangam',
    name: 'Srirangam, Trichy',
    shortLabel: 'Srirangam',
    coords: { lat: 10.8624, lng: 78.6932 },
    isTrichyHub: true,
  },
  {
    id: 'central-bus-stand',
    name: 'Trichy Central Bus Stand',
    shortLabel: 'Central Bus Stand',
    coords: { lat: 10.7946, lng: 78.6852 },
    isTrichyHub: true,
  },
  {
    id: 'thillai-nagar',
    name: 'Thillai Nagar, Trichy',
    shortLabel: 'Thillai Nagar',
    coords: { lat: 10.8245, lng: 78.6844 },
    isTrichyHub: true,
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
    coords: { lat: 10.787, lng: 79.1378 },
  },
  {
    id: 'kodaikanal',
    name: 'Kodaikanal',
    region: 'Dindigul Hills, Tamil Nadu',
    roundTripKm: 400,
    driveTimeOneWay: '4 hr 15 min',
    suggestedDays: 2,
    highlight: 'Popular weekend hill escape via smooth ghat roads.',
    coords: { lat: 10.2381, lng: 77.4892 },
  },
  {
    id: 'madurai',
    name: 'Madurai',
    region: 'Temple City, Tamil Nadu',
    roundTripKm: 280,
    driveTimeOneWay: '2 hr 30 min',
    suggestedDays: 1,
    highlight: 'Fast NH38 drive — ideal for a 1-day temple or business trip.',
    coords: { lat: 9.9252, lng: 78.1198 },
  },
  {
    id: 'puducherry',
    name: 'Puducherry',
    region: 'Coromandel Coast',
    roundTripKm: 430,
    driveTimeOneWay: '4 hr',
    suggestedDays: 2,
    highlight: 'Relaxed NH38 & ECR coastal getaway.',
    coords: { lat: 11.9416, lng: 79.8083 },
  },
  {
    id: 'coimbatore',
    name: 'Coimbatore',
    region: 'Kongu Belt, Tamil Nadu',
    roundTripKm: 420,
    driveTimeOneWay: '4 hr 15 min',
    suggestedDays: 2,
    highlight: 'Popular business, college, and Isha Yoga Center highway run.',
    coords: { lat: 11.0168, lng: 76.9558 },
  },
  {
    id: 'rameswaram-dhanushkodi',
    name: 'Rameswaram & Dhanushkodi',
    region: 'Pamban Coastline',
    roundTripKm: 460,
    driveTimeOneWay: '4 hr 30 min',
    suggestedDays: 2,
    highlight: 'Iconic sea-bridge pilgrimage drive for families.',
    coords: { lat: 9.2876, lng: 79.3129 },
  },
  {
    id: 'munnar',
    name: 'Munnar',
    region: 'Western Ghats, Kerala',
    roundTripKm: 530,
    driveTimeOneWay: '6 hr',
    suggestedDays: 3,
    highlight: 'Misty tea estates and scenic valley hairpins.',
    coords: { lat: 10.0889, lng: 77.0595 },
  },
  {
    id: 'ooty-coonoor',
    name: 'Ooty & Coonoor',
    region: 'Nilgiris Highlands',
    roundTripKm: 590,
    driveTimeOneWay: '6 hr 30 min',
    suggestedDays: 3,
    highlight: 'Classic Nilgiris road trip best paced over 3–4 days.',
    coords: { lat: 11.4102, lng: 76.695 },
  },
  {
    id: 'chennai',
    name: 'Chennai',
    region: 'NH38 GST Highway',
    roundTripKm: 660,
    driveTimeOneWay: '6 hr',
    suggestedDays: 3,
    highlight: 'Smooth multi-lane highway route for airport & family trips.',
    coords: { lat: 13.0827, lng: 80.2707 },
  },
  {
    id: 'bengaluru',
    name: 'Bengaluru',
    region: 'Karnataka IT Corridor',
    roundTripKm: 680,
    driveTimeOneWay: '6 hr 30 min',
    suggestedDays: 3,
    highlight: 'Direct NH44 corridor via Salem & Hosur.',
    coords: { lat: 12.9716, lng: 77.5946 },
  },
];

/**
 * Computes an instant offline road round-trip estimate between two coordinates
 * using Haversine great-circle distance × 1.28 Tamil Nadu highway road factor.
 */
export function estimateOfflineRoundTripKm(
  start: CalculatorGeoPoint,
  end: CalculatorGeoPoint,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(end.lat - start.lat);
  const dLng = toRad(end.lng - start.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(start.lat)) *
      Math.cos(toRad(end.lat)) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const oneWayRoadKm = earthRadiusKm * c * 1.28;
  return Math.max(20, Math.round((oneWayRoadKm * 2) / 10) * 10);
}
