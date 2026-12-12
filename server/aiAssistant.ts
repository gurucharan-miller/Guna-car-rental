import { GoogleGenAI, Type, type Content, type FunctionDeclaration } from '@google/genai';
import { BUSINESS_INFO, PICKUP_LOCATIONS } from '../src/data/fleetPresets.ts';
import type { RentPackage, VehicleRecord } from '../src/types/rental.ts';
import {
  calculatePaymentBreakdown,
  calculateRentalEstimate,
  ENQUIRY_PHONE_REGEX,
  evaluateVehicleAvailability,
  formatFriendlyDateTime,
  generateReferenceCode,
  generateSafeDocId,
  getDefaultDateTimeRange,
  RENT_PACKAGE_META,
  sanitizeText,
} from '../src/utils/rental.ts';
import {
  createEnquiryInFirestore,
  fetchPublishedVehiclesFromFirestore,
  type ServerFirebaseConfig,
} from './firestoreRest.ts';
import { getRazorpayCredentials } from './razorpay.ts';

export interface AiChatTurn {
  role: 'user' | 'model';
  text: string;
}

export interface AiSavedEnquirySummary {
  referenceCode: string;
  vehicleLabel: string;
  packageSummary: string;
  estimatedTotal: number;
  platformFeeAmount: number;
  totalPayableOnline: number;
  includedKm: number;
  pickupDateTime: string;
  dropoffDateTime: string;
}

const aiRateWindowMs = 10 * 60 * 1000;
const aiRateMax = 35;
const aiRateStore = new Map<string, number[]>();

export function checkAiChatRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const recent = (aiRateStore.get(clientKey) || []).filter((ts) => now - ts < aiRateWindowMs);
  if (recent.length >= aiRateMax) {
    aiRateStore.set(clientKey, recent);
    return false;
  }
  recent.push(now);
  aiRateStore.set(clientKey, recent);
  return true;
}

const createCarEnquiryTool: FunctionDeclaration = {
  name: 'createCarEnquiry',
  description:
    'Automatically records a confirmed car rental enquiry into the GUNA Self Drive Admin Dashboard once the customer has provided their full name, 10-digit mobile number, preferred car or seater, pickup location, and rental dates/package.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      customerName: {
        type: Type.STRING,
        description: 'Customer full name (at least 2 characters).',
      },
      customerPhone: {
        type: Type.STRING,
        description: 'Customer 10-digit Indian mobile number.',
      },
      customerEmail: {
        type: Type.STRING,
        description: 'Optional customer email address; empty string if not provided.',
      },
      vehiclePreference: {
        type: Type.STRING,
        description:
          'Preferred car model from GUNA fleet (e.g. Nissan Magnite, Maruti Suzuki Fronx, Maruti Suzuki Baleno, Maruti Suzuki Dzire, Renault Triber, Maruti Suzuki Ertiga, Mahindra Bolero).',
      },
      rentPackage: {
        type: Type.STRING,
        description: 'One of: hourly, daily, weekly, monthly.',
      },
      pickupLocation: {
        type: Type.STRING,
        description: 'Pickup hub in Trichy (default: Trichy — No. 305, Keelavayalur, Somarasampettai).',
      },
      pickupDateTime: {
        type: Type.STRING,
        description: 'Pickup date and time in YYYY-MM-DDTHH:mm local format.',
      },
      dropoffDateTime: {
        type: Type.STRING,
        description: 'Drop-off / return date and time in YYYY-MM-DDTHH:mm local format.',
      },
      tripNotes: {
        type: Type.STRING,
        description: 'Optional destination or special notes (e.g. Trichy to Kodaikanal).',
      },
    },
    required: ['customerName', 'customerPhone', 'vehiclePreference', 'rentPackage'],
  },
};

function buildFleetContextBlock(vehicles: VehicleRecord[], feePercent: number): string {
  const lines = vehicles.map((v) => {
    const avail = evaluateVehicleAvailability(v);
    const statusText =
      avail.status === 'available'
        ? 'AVAILABLE NOW'
        : avail.status === 'unavailable'
          ? 'UNAVAILABLE TODAY'
          : `AVAILABLE AFTER ${formatFriendlyDateTime(v.availableAfterDateTime) || 'later today'} (ISO: ${v.availableAfterDateTime || 'unset'})`;
    const notePart = v.availabilityNote ? ` | Manager note: ${v.availabilityNote}` : '';
    const breakdown = calculatePaymentBreakdown(v.ratePer24Hours, feePercent);
    return `- ${v.make} ${v.model} (${v.category}, ${v.seatingCapacity || 5}-Seater): ₹${v.ratePer24Hours}/24h (incl. 300 kms; after 300 kms ₹${v.excessKmRate}/km; mileage ${v.mileageMinKmpl}–${v.mileageMaxKmpl} km/L) | Online total with ${feePercent}% payment fee: ₹${breakdown.totalPayable} | Live Status: ${statusText}${notePart}`;
  });
  return lines.join('\n');
}

function resolveVehicleFromPreference(
  vehicles: VehicleRecord[],
  preference: string,
): VehicleRecord {
  const lower = preference.toLowerCase();
  const exact = vehicles.find(
    (v) =>
      lower.includes(v.model.toLowerCase()) ||
      `${v.make} ${v.model}`.toLowerCase().includes(lower),
  );
  if (exact) return exact;
  if (lower.includes('7')) {
    return vehicles.find((v) => v.seatingCapacity >= 7) ?? vehicles[0];
  }
  return vehicles[0];
}

export async function runCarAvailabilityAssistant(params: {
  firebaseConfig: ServerFirebaseConfig;
  messages: AiChatTurn[];
  currentLocalDateTime?: string;
}): Promise<{ reply: string; savedEnquiry?: AiSavedEnquirySummary }> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured yet. Please add it in Settings > Secrets.',
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const vehicles = await fetchPublishedVehiclesFromFirestore(params.firebaseConfig);
  const { feePercent } = getRazorpayCredentials();
  const fleetContext = buildFleetContextBlock(vehicles, feePercent);
  const nowStr =
    params.currentLocalDateTime && params.currentLocalDateTime.length <= 40
      ? params.currentLocalDateTime
      : new Date().toISOString();

  const systemInstruction = `You are the official GUNA Self Drive Car Rental AI Concierge for Trichy, Tamil Nadu.
Current date/time: ${nowStr}

LIVE FLEET & DAILY MANAGER AVAILABILITY (always use these exact real numbers and live statuses):
${fleetContext}

OFFICIAL TERMS & POLICIES (never invent extra-hour fees or fake discounts):
- Standard package: 24 hours with 300 kms included.
- After 300 kms per-km charges: Magnite ₹6/km, Fronx ₹7/km, Baleno ₹8/km, Dzire ₹8/km, Triber ₹7/km, Ertiga ₹8/km, Bolero ₹8/km.
- Packages available: Hourly (min 4 hrs), Daily (24 hrs), Weekly (7+ days), Monthly (30+ days).
- Online Payment: Razorpay (UPI, Cards, NetBanking) for full trip amount. The ${feePercent}% online payment gateway fee (incl. GST) is borne by the customer so 100% of the rental charge credits directly to GUNA Self Drive.
- Mandatory delivery documents: Original Aadhaar card, Original Driving Licence or Passport, 1 signed cheque leaf, and either a two-wheeler OR ₹10,000 refundable security deposit.
- Fuel & FASTag: Fuel is borne by the customer; FASTag toll charges are settled transparently upon vehicle return.
- Pickup locations: ${PICKUP_LOCATIONS.join(' | ')}.
- Manager Vijay direct phones: ${BUSINESS_INFO.phones.join(' / ')}.

BEHAVIOR RULES:
1. Be concise, warm, helpful, and direct (2–4 short sentences or a clean bullet list). You understand English and casual Tamil-English (Tanglish) naturally.
2. Always report the exact LIVE availability status for any car the customer asks about (Available Now, Unavailable Today, or Available After [specific time]). If a car is unavailable or only free later, proactively suggest similar available cars right now!
3. AUTOMATIC ENQUIRY CAPTURE: Whenever the customer wants to book or check/hold a car, ask politely for any missing details among: Full Name, 10-digit Mobile Number, preferred Car/Seater, Rent Package (Hourly/Daily/Weekly/Monthly), and Pickup/Drop dates. As soon as you have their Name, valid 10-digit Mobile Number, and Car/Package preference, immediately call the \`createCarEnquiry\` tool to save their enquiry automatically!
4. Never fabricate reference codes—only report the \`referenceCode\` returned by \`createCarEnquiry\`.`;

  const contents: Content[] = params.messages.slice(-12).map((m) => ({
    role: m.role === 'model' ? 'model' : 'user',
    parts: [{ text: sanitizeText(m.text, 1000) }],
  }));

  const tools = [{ functionDeclarations: [createCarEnquiryTool] }];

  const firstResponse = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents,
    config: {
      systemInstruction,
      tools,
    },
  });

  const functionCall = firstResponse.functionCalls?.[0];
  const previousContent = firstResponse.candidates?.[0]?.content;

  if (!functionCall || functionCall.name !== 'createCarEnquiry' || !previousContent) {
    return {
      reply:
        (firstResponse.text || '').trim() ||
        'I can help you check live car availability and rates in Trichy. Which car or seater are you looking for today?',
    };
  }

  const args = (functionCall.args || {}) as Record<string, unknown>;
  const customerName = sanitizeText(String(args.customerName || ''), 100);
  const customerPhone = sanitizeText(String(args.customerPhone || ''), 18);
  const customerEmail = sanitizeText(String(args.customerEmail || ''), 120);
  const rawPackage = String(args.rentPackage || 'daily').toLowerCase();
  const rentPackage: RentPackage =
    rawPackage === 'hourly' || rawPackage === 'weekly' || rawPackage === 'monthly'
      ? rawPackage
      : 'daily';
  const pickupLocation = sanitizeText(
    String(args.pickupLocation || PICKUP_LOCATIONS[0]),
    140,
  );
  const tripNotes = sanitizeText(String(args.tripNotes || ''), 300);

  let toolResult: Record<string, unknown>;
  let savedEnquiry: AiSavedEnquirySummary | undefined;

  if (
    customerName.length < 2 ||
    !ENQUIRY_PHONE_REGEX.test(customerPhone) ||
    customerPhone.replace(/\D/g, '').length < 10
  ) {
    toolResult = {
      saved: false,
      error: 'Missing valid customer full name or 10-digit mobile number. Ask the customer for these details first.',
    };
  } else {
    const vehicle = resolveVehicleFromPreference(
      vehicles,
      String(args.vehiclePreference || ''),
    );
    const defaultRange = getDefaultDateTimeRange(rentPackage);
    let pickupDateTime = sanitizeText(String(args.pickupDateTime || ''), 40);
    let dropoffDateTime = sanitizeText(String(args.dropoffDateTime || ''), 40);

    if (!pickupDateTime || Number.isNaN(Date.parse(pickupDateTime))) {
      pickupDateTime = defaultRange.pickup;
    }
    if (!dropoffDateTime || Number.isNaN(Date.parse(dropoffDateTime))) {
      const adjusted = getDefaultDateTimeRange(rentPackage, pickupDateTime);
      dropoffDateTime = adjusted.dropoff;
    }

    let estimate = calculateRentalEstimate(pickupDateTime, dropoffDateTime, vehicle, rentPackage);
    if (!estimate.valid) {
      const adjusted = getDefaultDateTimeRange(rentPackage, pickupDateTime);
      dropoffDateTime = adjusted.dropoff;
      estimate = calculateRentalEstimate(pickupDateTime, dropoffDateTime, vehicle, rentPackage);
    }

    const referenceCode = generateReferenceCode();
    const docId = generateSafeDocId('enq-ai');
    const vehicleLabel = `${vehicle.make} ${vehicle.model}`;
    const feeBreakdown = calculatePaymentBreakdown(estimate.estimatedTotal, feePercent);
    const combinedNotes = [
      `AI Bot Enquiry | Package: ${RENT_PACKAGE_META[rentPackage].label} (${estimate.packageSummary}, ${estimate.includedKm} km)`,
      tripNotes,
    ]
      .filter(Boolean)
      .join(' | ');

    const writeRes = await createEnquiryInFirestore(params.firebaseConfig, {
      docId,
      referenceCode,
      customerName,
      customerPhone,
      customerEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) ? customerEmail : '',
      pickupLocation: pickupLocation.length >= 2 ? pickupLocation : PICKUP_LOCATIONS[0],
      pickupDateTime,
      dropoffDateTime,
      vehiclePreference: vehicleLabel,
      estimatedHours: Math.max(24, estimate.totalHours),
      estimatedTotal: estimate.estimatedTotal,
      includedKm: Math.max(300, estimate.includedKm),
      notes: combinedNotes,
      status: 'new',
      source: 'ai-bot',
      paymentStatus: 'unpaid',
      rentAmount: feeBreakdown.rentAmount,
      platformFeeAmount: feeBreakdown.platformFeeAmount,
    });

    if (writeRes.ok) {
      savedEnquiry = {
        referenceCode,
        vehicleLabel,
        packageSummary: estimate.packageSummary,
        estimatedTotal: estimate.estimatedTotal,
        platformFeeAmount: feeBreakdown.platformFeeAmount,
        totalPayableOnline: feeBreakdown.totalPayable,
        includedKm: estimate.includedKm,
        pickupDateTime,
        dropoffDateTime,
      };
      toolResult = {
        saved: true,
        referenceCode,
        vehicleLabel,
        packageSummary: estimate.packageSummary,
        rentAmount: feeBreakdown.rentAmount,
        platformFeeAmount: feeBreakdown.platformFeeAmount,
        totalPayableOnline: feeBreakdown.totalPayable,
        includedKm: estimate.includedKm,
        availability: evaluateVehicleAvailability(vehicle, pickupDateTime).badgeText,
      };
    } else {
      toolResult = {
        saved: false,
        error: 'Unable to save enquiry right now. Suggest calling Vijay at 95976 83160.',
      };
    }
  }

  const followUpResponse = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      ...contents,
      previousContent,
      {
        role: 'user',
        parts: [
          {
            functionResponse: {
              id: functionCall.id,
              name: functionCall.name,
              response: toolResult,
            },
          },
        ],
      },
    ],
    config: {
      systemInstruction,
      tools,
    },
  });

  const finalText =
    (followUpResponse.text || '').trim() ||
    (savedEnquiry
      ? `Your enquiry (${savedEnquiry.referenceCode}) for ${savedEnquiry.vehicleLabel} has been saved! Manager Vijay will reach out shortly.`
      : 'Please share your full name and 10-digit mobile number so I can save your enquiry.');

  return {
    reply: finalText,
    savedEnquiry,
  };
}
