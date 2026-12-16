export type VehicleCategory =
  | 'Compact SUV'
  | 'Hatchback'
  | 'Sedan'
  | '7-Seater MPV'
  | '7-Seater SUV';

export type TransmissionType = 'Pending Confirmation' | 'Manual' | 'Automatic';
export type FuelType = 'Pending Confirmation' | 'Petrol' | 'Diesel' | 'CNG';
export type PhotoCategory = 'exterior' | 'interior' | 'other';

export interface VehiclePhoto {
  url: string;
  category: PhotoCategory;
  isPrimary: boolean;
}

export type VehicleAvailabilityStatus = 'available' | 'unavailable' | 'available_after';

export interface VehicleRecord {
  id: string;
  make: string;
  model: string;
  category: VehicleCategory;
  pickupLocation: string;
  ratePer24Hours: number;
  mileageMinKmpl: number;
  mileageMaxKmpl: number;
  includedKmPer24Hours: number;
  excessKmRate: number;
  extraHourRate: number;
  seatingCapacity: number; // 0 means pending confirmation
  transmission: TransmissionType;
  fuelType: FuelType;
  published: boolean;
  primaryPhotoUrl: string;
  photos: VehiclePhoto[];
  notes: string;
  availabilityStatus?: VehicleAvailabilityStatus;
  availableAfterDateTime?: string;
  availabilityNote?: string;
  availabilityUpdatedAt?: string;
  liveTrackingUrl?: string;
  totalUnits?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BookingSlotRecord {
  id: string;
  vehicleId: string;
  vehicleLabel: string;
  pickupDateTime: string;
  dropoffDateTime: string;
  status: 'active' | 'released';
  referenceCode: string;
}

export interface VehicleDateAvailability {
  vehicleId: string;
  totalUnits: number;
  bookedUnits: number;
  remainingUnits: number;
  isAvailable: boolean;
}

export type EnquiryStatus = 'new' | 'contacted' | 'confirmed' | 'completed' | 'cancelled';
export type EnquirySource = 'web' | 'ai-bot';
export type PaymentStatus = 'unpaid' | 'paid';

export interface CustomerEnquiryRecord {
  id: string;
  referenceCode: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  pickupLocation: string;
  pickupDateTime: string;
  dropoffDateTime: string;
  vehiclePreference: string;
  estimatedHours: number;
  estimatedTotal: number;
  includedKm: number;
  notes: string;
  status: EnquiryStatus;
  adminNotes: string;
  source?: EnquirySource;
  paymentStatus?: PaymentStatus;
  rentAmount?: number;
  platformFeeAmount?: number;
  totalPaidAmount?: number;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  createdAt?: { seconds: number; nanoseconds: number } | null;
  updatedAt?: { seconds: number; nanoseconds: number } | null;
}

export type RentPackage = 'hourly' | 'daily' | 'weekly' | 'monthly';
export type SeaterFilter = 'all' | '5' | '7';

export interface CarSearchCriteria {
  rentPackage: RentPackage;
  seater: SeaterFilter;
  pickupLocation: string;
  pickupDateTime: string;
  dropoffDateTime: string;
}

export interface RentalEstimate {
  valid: boolean;
  errorMessage?: string;
  rentPackage: RentPackage;
  packageSummary: string;
  savingsAmount: number;
  totalHours: number;
  billableDays: number;
  extraHours: number;
  includedKm: number;
  dailyRate: number;
  extraHourFee: number;
  excessKmRate: number;
  estimatedTotal: number;
}

export interface PaymentBreakdown {
  rentAmount: number;
  platformFeePercent: number;
  platformFeeAmount: number;
  totalPayable: number;
}

export interface PaymentGatewayConfig {
  configured: boolean;
  keyId: string | null;
  feePercent: number;
  mode: 'test' | 'live' | 'unconfigured';
}

export interface DestinationRoute {
  name: string;
  region: string;
  distanceKm: number;
  driveTime: string;
  recommendedFor: string;
  highlight: string;
}
