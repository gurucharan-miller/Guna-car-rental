import type { DestinationRoute, VehicleRecord } from '../types/rental';

export const BUSINESS_INFO = {
  brandName: 'GUNA Rent A Car',
  legalEntityName: 'Guna Self-Driving Car Rental Service LLP',
  fullLegalBrandName: 'GUNA Rent A Car (operated by Guna Self-Driving Car Rental Service LLP)',
  shortName: 'GUNA',
  tagline: 'Rent a Car – Drive it! Like you own it!!',
  managerName: 'Vijay',
  managerRole: 'General Manager',
  phones: ['95976 83160', '98424 07150'],
  phoneLinks: ['+919597683160', '+919842407150'],
  whatsappUrl: 'https://wa.me/919597683160',
  email: 'gunaselfdrive@gmail.com',
  address: 'No. 305, Keelavayalur, Somarasampettai, Tiruchirappalli - 620102, Tamil Nadu',
  googleMapsDirectionsUrl:
    'https://www.google.com/maps/search/?api=1&query=No.+305,+Keelavayalur,+Somarasampettai,+Tiruchirappalli+-+620102,+Tamil+Nadu',
  heroImage: '/src/assets/images/hero_night_drive_suv_1797003891104.jpg',
};

export const PICKUP_LOCATIONS = [
  'Tiruchirappalli — No. 305, Keelavayalur, Somarasampettai (620102)',
  'Trichy International Airport (TRZ)',
  'Trichy Central Bus Stand',
  'Trichy Railway Junction',
  'Srirangam, Trichy',
  'Thillai Nagar, Trichy',
  'Chennai',
  'Bengaluru',
  'Hyderabad',
  'Mumbai',
];

export const EXTRA_HOUR_RATE = 400;
export const INCLUDED_KM_PER_DAY = 300;

export const FLEET_IMAGE_PRESETS = [
  {
    label: 'Nissan Magnite (Premium Studio)',
    url: '/src/assets/images/premium_compact_suv_1797002700209.jpg',
    category: 'exterior' as const,
  },
  {
    label: 'Maruti Suzuki Fronx (Premium Studio)',
    url: '/src/assets/images/premium_compact_suv_1797002700209.jpg',
    category: 'exterior' as const,
  },
  {
    label: 'Maruti Suzuki Baleno (Premium Studio)',
    url: '/src/assets/images/premium_hatchback_1797002702452.jpg',
    category: 'exterior' as const,
  },
  {
    label: 'Maruti Suzuki Dzire (Premium Studio)',
    url: '/src/assets/images/premium_sedan_1797002701922.jpg',
    category: 'exterior' as const,
  },
  {
    label: 'Maruti Suzuki Ertiga / Triber (Premium Studio)',
    url: '/src/assets/images/premium_family_mpv_1797002704214.jpg',
    category: 'exterior' as const,
  },
  {
    label: 'Mahindra Bolero (Premium Studio)',
    url: '/src/assets/images/premium_seven_suv_1797002705184.jpg',
    category: 'exterior' as const,
  },
];

// Strictly based on the owner-supplied rate card and confirmed seating facts.
// Seating for Magnite, Fronx, Baleno, and Dzire plus transmission/fuel are left as
// Pending Confirmation (0 / 'Pending Confirmation') until updated by the admin.
export const CONFIRMED_FLEET_PRESETS: VehicleRecord[] = [
  {
    id: 'nissan-magnite',
    make: 'Nissan',
    model: 'Magnite',
    category: 'Compact SUV',
    pickupLocation: PICKUP_LOCATIONS[0],
    ratePer24Hours: 2000,
    mileageMinKmpl: 18,
    mileageMaxKmpl: 20,
    includedKmPer24Hours: 300,
    excessKmRate: 6,
    extraHourRate: 400,
    seatingCapacity: 0,
    transmission: 'Pending Confirmation',
    fuelType: 'Pending Confirmation',
    published: true,
    primaryPhotoUrl: '/src/assets/images/premium_compact_suv_1797002700209.jpg',
    photos: [
      {
        url: '/src/assets/images/premium_compact_suv_1797002700209.jpg',
        category: 'exterior',
        isPrimary: true,
      },
    ],
    notes: 'City-friendly compact crossover with high ground clearance for Tamil Nadu highways.',
  },
  {
    id: 'maruti-suzuki-fronx',
    make: 'Maruti Suzuki',
    model: 'Fronx',
    category: 'Compact SUV',
    pickupLocation: PICKUP_LOCATIONS[0],
    ratePer24Hours: 2500,
    mileageMinKmpl: 20,
    mileageMaxKmpl: 22,
    includedKmPer24Hours: 300,
    excessKmRate: 7,
    extraHourRate: 400,
    seatingCapacity: 0,
    transmission: 'Pending Confirmation',
    fuelType: 'Pending Confirmation',
    published: true,
    primaryPhotoUrl: '/src/assets/images/premium_compact_suv_1797002700209.jpg',
    photos: [
      {
        url: '/src/assets/images/premium_compact_suv_1797002700209.jpg',
        category: 'exterior',
        isPrimary: true,
      },
    ],
    notes: 'Refined coupe-style crossover built for brisk intercity and hill-station drives.',
  },
  {
    id: 'maruti-suzuki-baleno',
    make: 'Maruti Suzuki',
    model: 'Baleno',
    category: 'Hatchback',
    pickupLocation: PICKUP_LOCATIONS[0],
    ratePer24Hours: 2800,
    mileageMinKmpl: 22,
    mileageMaxKmpl: 24,
    includedKmPer24Hours: 300,
    excessKmRate: 8,
    extraHourRate: 400,
    seatingCapacity: 0,
    transmission: 'Pending Confirmation',
    fuelType: 'Pending Confirmation',
    published: true,
    primaryPhotoUrl: '/src/assets/images/premium_hatchback_1797002702452.jpg',
    photos: [
      {
        url: '/src/assets/images/premium_hatchback_1797002702452.jpg',
        category: 'exterior',
        isPrimary: true,
      },
    ],
    notes: 'Spacious premium hatchback delivering strong fuel efficiency on long routes.',
  },
  {
    id: 'maruti-suzuki-dzire',
    make: 'Maruti Suzuki',
    model: 'Dzire',
    category: 'Sedan',
    pickupLocation: PICKUP_LOCATIONS[0],
    ratePer24Hours: 2800,
    mileageMinKmpl: 22,
    mileageMaxKmpl: 24,
    includedKmPer24Hours: 300,
    excessKmRate: 8,
    extraHourRate: 400,
    seatingCapacity: 0,
    transmission: 'Pending Confirmation',
    fuelType: 'Pending Confirmation',
    published: true,
    primaryPhotoUrl: '/src/assets/images/premium_sedan_1797002701922.jpg',
    photos: [
      {
        url: '/src/assets/images/premium_sedan_1797002701922.jpg',
        category: 'exterior',
        isPrimary: true,
      },
    ],
    notes: 'Comfortable three-box sedan with generous boot capacity for airport and business trips.',
  },
  {
    id: 'renault-triber',
    make: 'Renault',
    model: 'Triber',
    category: '7-Seater MPV',
    pickupLocation: PICKUP_LOCATIONS[0],
    ratePer24Hours: 2500,
    mileageMinKmpl: 15,
    mileageMaxKmpl: 18,
    includedKmPer24Hours: 300,
    excessKmRate: 7,
    extraHourRate: 400,
    seatingCapacity: 7,
    transmission: 'Pending Confirmation',
    fuelType: 'Pending Confirmation',
    published: true,
    primaryPhotoUrl: '/src/assets/images/premium_family_mpv_1797002704214.jpg',
    photos: [
      {
        url: '/src/assets/images/premium_family_mpv_1797002704214.jpg',
        category: 'exterior',
        isPrimary: true,
      },
    ],
    notes: 'Confirmed 7-seater modular family car balancing compact footprint with extra seats.',
  },
  {
    id: 'maruti-suzuki-ertiga',
    make: 'Maruti Suzuki',
    model: 'Ertiga',
    category: '7-Seater MPV',
    pickupLocation: PICKUP_LOCATIONS[0],
    ratePer24Hours: 3500,
    mileageMinKmpl: 15,
    mileageMaxKmpl: 18,
    includedKmPer24Hours: 300,
    excessKmRate: 8,
    extraHourRate: 400,
    seatingCapacity: 7,
    transmission: 'Pending Confirmation',
    fuelType: 'Pending Confirmation',
    published: true,
    primaryPhotoUrl: '/src/assets/images/premium_family_mpv_1797002704214.jpg',
    photos: [
      {
        url: '/src/assets/images/premium_family_mpv_1797002704214.jpg',
        category: 'exterior',
        isPrimary: true,
      },
    ],
    notes: 'Confirmed 7-seater family MPV suited for temple circuits, weddings, and outstation holidays.',
  },
  {
    id: 'mahindra-bolero',
    make: 'Mahindra',
    model: 'Bolero',
    category: '7-Seater SUV',
    pickupLocation: PICKUP_LOCATIONS[0],
    ratePer24Hours: 3500,
    mileageMinKmpl: 15,
    mileageMaxKmpl: 18,
    includedKmPer24Hours: 300,
    excessKmRate: 8,
    extraHourRate: 400,
    seatingCapacity: 7,
    transmission: 'Pending Confirmation',
    fuelType: 'Pending Confirmation',
    published: true,
    primaryPhotoUrl: '/src/assets/images/premium_seven_suv_1797002705184.jpg',
    photos: [
      {
        url: '/src/assets/images/premium_seven_suv_1797002705184.jpg',
        category: 'exterior',
        isPrimary: true,
      },
    ],
    notes: 'Confirmed 7-seater rugged utility SUV engineered for ghat roads and rural routes.',
  },
];

export const DESTINATIONS_FROM_TRICHY: DestinationRoute[] = [
  {
    name: 'Kodaikanal',
    region: 'Dindigul Hills, Tamil Nadu',
    distanceKm: 200,
    driveTime: '4 hr 15 min',
    recommendedFor: 'Fronx · Ertiga · Bolero',
    highlight: 'Cool pine forests and ghat hairpins for a weekend self-drive escape.',
  },
  {
    name: 'Thanjavur & Kumbakonam',
    region: 'Cauvery Delta Circuit',
    distanceKm: 95,
    driveTime: '2 hr 00 min',
    recommendedFor: 'Magnite · Baleno · Dzire',
    highlight: 'Chola temples and heritage towns comfortably within the 300 km daily allowance.',
  },
  {
    name: 'Rameswaram & Dhanushkodi',
    region: 'Pamban Coastline',
    distanceKm: 230,
    driveTime: '4 hr 30 min',
    recommendedFor: 'Ertiga · Triber · Bolero',
    highlight: 'Iconic sea-bridge crossing and family pilgrimage route from Trichy.',
  },
  {
    name: 'Ooty & Coonoor',
    region: 'Nilgiris Highlands',
    distanceKm: 295,
    driveTime: '6 hr 30 min',
    recommendedFor: 'Fronx · Ertiga · Bolero',
    highlight: 'Scenic tea estates and hill highways best enjoyed at your own schedule.',
  },
  {
    name: 'Puducherry',
    region: 'Coromandel Coast',
    distanceKm: 215,
    driveTime: '4 hr 00 min',
    recommendedFor: 'Baleno · Dzire · Magnite',
    highlight: 'Smooth NH38 & East Coast drive for relaxed coastal getaways.',
  },
  {
    name: 'Munnar',
    region: 'Western Ghats, Kerala',
    distanceKm: 265,
    driveTime: '6 hr 00 min',
    recommendedFor: 'Ertiga · Bolero · Fronx',
    highlight: 'Misty mountain ridges and winding valley roads with 7-seater comfort.',
  },
];

export const RENTAL_TERMS = {
  pricingAndBilling: [
    'Rental period: 24 hours with 300 kms included. Base fare excludes fuel and FASTag tolls.',
    'Full-to-Full Fuel Policy: The vehicle will be provided with a full tank of petrol/fuel at pickup and must be returned with a full tank at drop-off.',
    'After 300 kms (Per km): Magnite ₹6/km · Fronx ₹7/km · Baleno ₹8/km · Dzire ₹8/km · Triber ₹7/km · Ertiga ₹8/km · Bolero ₹8/km.',
    'Mileage: Magnite 18 to 20 km/L · Fronx 20 to 22 km/L · Baleno 22 to 24 km/L · Dzire 22 to 24 km/L · Triber 15 to 18 km/L · Ertiga 15 to 18 km/L · Bolero 15 to 18 km/L.',
    'Vehicle Substitution: If a booked vehicle category is downgraded due to operational reasons, the fare difference will be refunded transparently.',
    'FASTag toll charges incurred during the trip are settled at vehicle return. Tariffs may vary during peak festival periods.',
  ],
  bookingAndCancellation: [
    'Full trip payment is required for pre-booking before vehicle delivery; partial advance payments are not accepted.',
    'More than 24 Hours Prior to Pickup: A flat ₹500 cancellation fee will be deducted from the base rental fare (the 2.36% online payment gateway processing fee is non-refundable).',
    'Within 24 Hours of Pickup: A flat ₹1,000 cancellation fee will be deducted from the base rental fare (the 2.36% online payment gateway processing fee is non-refundable).',
    'No-Show / After Pickup: No refund is applicable for no-shows or cancellations after vehicle pickup.',
    'Refund Timeline: Approved refunds are processed back to the original payment source within 5–7 working days via Razorpay.',
  ],
  documentsAndDeposit: [
    'Original Driving Licence & Original Aadhaar Card: Both originals are mandatory at vehicle delivery (foreign nationals must present a valid International Driving Permit + original Passport).',
    'Original Ration Card OR Original Passport: Either original document is mandatory at vehicle delivery.',
    'Offline Refundable Security Deposit: Either a ₹10,000 refundable deposit or a two-wheeler with original RC held safely until trip completion and post-trip inspection.',
  ],
  responsibilityAndUsage: [
    'Authorized Lead Driver & Personal Use Only: Only the verified lead driver may operate the vehicle for personal use. Commercial taxi use, racing, towing, alcohol/drugs (zero tolerance), mobile phone use while driving, weapons/contraband, overloading, or driving outside India / restricted zones are strictly prohibited.',
    'Pickup Inspection & Key Handover: Inspect and test-drive at pickup, report any pre-existing scratches with photos to gunaselfdrive@gmail.com at trip start, and return keys at the designated hub within agreed timings to end the trip.',
    'Damage, Theft, Deposit Refund & Force Majeure: Customers are responsible for repair/loss costs during possession; security deposits are refunded post-inspection after deducting repairs, excess km, fuel, tolls, or fines. Company is not liable for force majeure delays.',
    'Traffic Rules & Parking Fines: Customers are 100% liable for all traffic, signal, speed, toll, no-parking fines, and towing charges and must submit payment proof. Exclusive jurisdiction: Tiruchirappalli, Tamil Nadu, India.',
  ],
};

export const RENTAL_OFFERS = [
  {
    title: 'Welcome Offer (New Customers)',
    badge: '5% OFF',
    description: '5% discount on total rental amount for new customers.',
  },
  {
    title: 'More than 3 Days Rental',
    badge: '10% OFF',
    description: '10% discount on rental amount for trips over 3 days.',
  },
  {
    title: 'More than 7 Days Rental',
    badge: '20% OFF',
    description: '20% discount on rental amount for trips over 7 days.',
  },
  {
    title: 'Monthly Booking',
    badge: '30% OFF',
    description: '30% discount on rental amount for monthly self-drive bookings.',
  },
] as const;

export const RENTAL_OFFERS_NOTE =
  'Offers apply to the base rental tariff and cannot be combined unless specified at confirmation.';

export const TESTIMONIALS = [
  {
    name: 'Karthik Subramanian',
    trip: 'Trichy to Kodaikanal · 3 Days · Maruti Suzuki Ertiga',
    quote:
      'Picked up the Ertiga near Somarasampettai for our family trip to Kodaikanal. The 24-hour rate, 300 km daily limit, and ₹8/km extra distance rate matched the rate sheet exactly, and FASTag settlement at return took five minutes.',
  },
  {
    name: 'Priya Venkatesh',
    trip: 'Trichy to Thanjavur & Velankanni · 2 Days · Maruti Suzuki Baleno',
    quote:
      'Vijay explained the required documents clearly before we arrived, so handover was smooth and quick. Great 22–24 km/L mileage and having our own schedule made visiting multiple temples effortless.',
  },
  {
    name: 'Aravindhan Natarajan',
    trip: 'Trichy Airport Pickup to Madurai · 2 Days · Nissan Magnite',
    quote:
      'Clean cabin, predictable ₹2,000/24-hour pricing, 300 km included per day, and transparent ₹6/km excess distance billing. Honest local self-drive service in Trichy.',
  },
];

export const FAQ_ITEMS = [
  {
    question: 'What original documents and deposit are needed at vehicle delivery?',
    answer:
      'Both Original Driving Licence & Original Aadhaar Card are mandatory (foreign nationals must present a valid International Driving Permit + original Passport), plus Original Ration Card OR Original Passport, and an offline refundable security deposit of either ₹10,000 or a two-wheeler with original RC held safely until post-trip inspection.',
  },
  {
    question: 'How is the 24-hour rental period and 300 km limit calculated?',
    answer:
      'Each standard rental period is 24 hours and includes 300 kms. After 300 kms, per-km charges are: Magnite ₹6/km, Fronx ₹7/km, Baleno ₹8/km, Dzire ₹8/km, Triber ₹7/km, Ertiga ₹8/km, and Bolero ₹8/km.',
  },
  {
    question: 'What mileage can I expect from each car model?',
    answer:
      'Expected mileage ranges are: Magnite 18 to 20 km/L, Fronx 20 to 22 km/L, Baleno 22 to 24 km/L, Dzire 22 to 24 km/L, and Triber, Ertiga, and Bolero 15 to 18 km/L.',
  },
  {
    question: 'Can I reserve a vehicle with a partial advance?',
    answer:
      'No. Full payment is required for pre-booking and the complete trip amount is due before vehicle delivery. Partial advance payments are not accepted.',
  },
  {
    question: 'What is the cancellation and refund policy?',
    answer:
      'For cancellations more than 24 hours prior to pickup, a flat ₹500 cancellation fee is deducted from the base rental fare. For cancellations within 24 hours of pickup, a flat ₹1,000 cancellation fee is deducted from the base rental fare. The 2.36% online payment gateway processing fee is non-refundable, and there is no refund for no-shows or cancellations after pickup. Approved refunds are processed within 5–7 working days via Razorpay. Call Vijay on 95976 83160 for assistance.',
  },
  {
    question: 'How are FASTag toll charges handled?',
    answer:
      'All FASTag toll usage during your self-drive journey is tallied and settled transparently when you return the vehicle.',
  },
];
