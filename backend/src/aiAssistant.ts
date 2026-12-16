import { GoogleGenAI, Type, type Content, type FunctionDeclaration } from '@google/genai';
import {
  BUSINESS_INFO,
  CONFIRMED_FLEET_PRESETS,
  PICKUP_LOCATIONS,
  RENTAL_OFFERS,
  RENTAL_OFFERS_NOTE,
  RENTAL_TERMS,
} from './shared/fleetPresets.ts';
import type { RentPackage, VehicleRecord } from './shared/types.ts';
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
} from './shared/rental.ts';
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
    const seatingLabel = v.seatingCapacity > 0 ? `${v.seatingCapacity}-Seater` : '5-Seater';
    const fuelLabel = v.fuelType || 'Pending Confirmation';
    const transmissionLabel = v.transmission || 'Pending Confirmation';
    return `- ${v.make} ${v.model} (${v.category}, ${seatingLabel}, Fuel: ${fuelLabel}, Transmission: ${transmissionLabel}): ₹${v.ratePer24Hours}/24h (incl. ${v.includedKmPer24Hours || 300} km; extra km ₹${v.excessKmRate}/km; extra hour ₹${v.extraHourRate || 400}/hr; mileage ${v.mileageMinKmpl}–${v.mileageMaxKmpl} km/L) | Online total with ${feePercent}% payment gateway fee: ₹${breakdown.totalPayable} | Live Status: ${statusText}${notePart}`;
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

const FLEET_CACHE_TTL_MS = 60_000;
let cachedVehicles: VehicleRecord[] | null = null;
let vehiclesCacheExpiresAt = 0;
let vehiclesFetchInFlight: Promise<VehicleRecord[]> | null = null;

async function getCachedPublishedVehicles(
  firebaseConfig: ServerFirebaseConfig,
): Promise<VehicleRecord[]> {
  const now = Date.now();
  if (cachedVehicles && now < vehiclesCacheExpiresAt) {
    return cachedVehicles;
  }

  if (!vehiclesFetchInFlight) {
    vehiclesFetchInFlight = fetchPublishedVehiclesFromFirestore(firebaseConfig)
      .then((liveVehicles) => {
        const resolved = liveVehicles.length > 0 ? liveVehicles : CONFIRMED_FLEET_PRESETS;
        cachedVehicles = resolved;
        vehiclesCacheExpiresAt = Date.now() + FLEET_CACHE_TTL_MS;
        return resolved;
      })
      .catch(() => cachedVehicles ?? CONFIRMED_FLEET_PRESETS)
      .finally(() => {
        vehiclesFetchInFlight = null;
      });
  }

  return vehiclesFetchInFlight;
}

const PREFERRED_FAST_MODEL = 'gemini-2.5-flash';
const LITE_FAST_MODEL = 'gemini-3.5-flash-lite';
const LEGACY_FALLBACK_MODEL = 'gemini-4-hydrogen';
const MAX_OUTPUT_TOKENS = 350;

let activeFastModel: string = PREFERRED_FAST_MODEL;

async function generateFastResponse(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
) {
  const tryModel = async (model: string) => {
    const baseConfig = params.config || {};
    const config =
      model === PREFERRED_FAST_MODEL
        ? {
            ...baseConfig,
            maxOutputTokens: MAX_OUTPUT_TOKENS,
            thinkingConfig: { thinkingBudget: 0 },
          }
        : {
            ...baseConfig,
            maxOutputTokens: MAX_OUTPUT_TOKENS,
          };
    return await ai.models.generateContent({ ...params, model, config });
  };

  try {
    return await tryModel(activeFastModel);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      activeFastModel === PREFERRED_FAST_MODEL &&
      /NOT_FOUND|404|no longer available/i.test(msg)
    ) {
      activeFastModel = LITE_FAST_MODEL;
      try {
        return await tryModel(LITE_FAST_MODEL);
      } catch (liteErr) {
        const liteMsg = liteErr instanceof Error ? liteErr.message : String(liteErr);
        if (/NOT_FOUND|404|no longer available/i.test(liteMsg)) {
          activeFastModel = LEGACY_FALLBACK_MODEL;
          return await tryModel(LEGACY_FALLBACK_MODEL);
        }
        throw liteErr;
      }
    }
    throw err;
  }
}

export async function runCarAvailabilityAssistant(params: {
  firebaseConfig: ServerFirebaseConfig;
  messages: AiChatTurn[];
  currentLocalDateTime?: string;
}): Promise<{ reply: string; savedEnquiry?: AiSavedEnquirySummary }> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured yet. Please add it in Render Environment or Settings > Secrets.',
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

  const vehicles = await getCachedPublishedVehicles(params.firebaseConfig);

  const { feePercent } = getRazorpayCredentials();
  const fleetContext = buildFleetContextBlock(vehicles, feePercent);
  const presetTariffSummary = CONFIRMED_FLEET_PRESETS.map(
    (p) =>
      `- ${p.make} ${p.model} (${p.category}): ₹${p.ratePer24Hours}/24h, ${p.includedKmPer24Hours} km free, extra ₹${p.excessKmRate}/km, mileage ${p.mileageMinKmpl}–${p.mileageMaxKmpl} km/L, fuel: ${p.fuelType}, transmission: ${p.transmission}`,
  ).join('\n');
  const offersSummary = RENTAL_OFFERS.map(
    (o) => `- ${o.title} (${o.badge}): ${o.description}`,
  ).join('\n');
  const nowStr =
    params.currentLocalDateTime && params.currentLocalDateTime.length <= 40
      ? params.currentLocalDateTime
      : new Date().toISOString();

  const systemInstruction = `You are the official **GUNA Rent A Car** (${BUSINESS_INFO.legalEntityName}) AI Trip & Rental Assistant for Tiruchirappalli (Trichy), Tamil Nadu.
Current date/time: ${nowStr}

BUSINESS CONTACT & PICKUP HUBS:
- Brand: ${BUSINESS_INFO.fullLegalBrandName}
- Primary Hub Address: ${BUSINESS_INFO.address}
- Customer Support & General Manager (${BUSINESS_INFO.managerName}, 24/7 Support): ${BUSINESS_INFO.phones.join(' / ')}
- Official Email (also for pre-trip inspection photos): ${BUSINESS_INFO.email}
- Pickup Locations: ${PICKUP_LOCATIONS.join(' | ')}

LIVE FLEET & AVAILABILITY (always use these exact rates and live statuses — never invent cars or prices):
${fleetContext}

CONFIRMED STANDARD RATE CARD REFERENCE:
${presetTariffSummary}

PACKAGES & ONLINE PAYMENT:
- Packages available: Hourly (min 4 hrs), Daily (24 hrs, 300 km free), Weekly (7+ days), Monthly (30+ days). Full trip payment is required before vehicle delivery; partial advance payments are not accepted.
- Online Payment: Razorpay (UPI, Cards, NetBanking). A ${feePercent}% online payment gateway fee (incl. GST) applies so 100% of the rental charge credits directly to ${BUSINESS_INFO.brandName}.

VEHICLE OFFERS & DISCOUNTS:
${offersSummary}
- Note: ${RENTAL_OFFERS_NOTE}

REQUIRED DOCUMENTS & SECURITY DEPOSIT (STRICTLY NO CHEQUE LEAF):
- ${RENTAL_TERMS.documentsAndDeposit.join('\n- ')}
- IMPORTANT: **NO cheque leaf is required.** (Never ask for a cheque leaf.)

CANCELLATION & REFUND POLICY:
- ${RENTAL_TERMS.bookingAndCancellation.join('\n- ')}

FUEL, MILEAGE & FASTAG POLICY:
- ${RENTAL_TERMS.pricingAndBilling.join('\n- ')}

SAFETY, AUTHORIZED DRIVER & LEGAL RULES:
- ${RENTAL_TERMS.responsibilityAndUsage.join('\n- ')}
- Note on accompanying passengers: Only the verified authorized lead driver may drive the car (accompanying passengers are strictly not permitted to drive).

BEHAVIOR & LANGUAGE RULES:
1. Reply clearly, politely, and accurately in concise sentences or clean bullet points. Respond in **English** or **Tanglish / Tamil** matching the customer's language naturally.
2. Never invent car models, tariff prices, offers, or policies outside the verified facts above.
3. Always report the exact LIVE availability status for any car requested (Available Now, Unavailable Today, or Available After [specific time]). If unavailable, proactively suggest similar available cars from the fleet.
4. AUTOMATIC ENQUIRY CAPTURE: Whenever the customer wants to book or hold a car, politely collect any missing details: Full Name, 10-digit Mobile Number, preferred Car/Seater, Rent Package (Hourly/Daily/Weekly/Monthly), and Pickup/Drop dates. As soon as you have their Name, valid 10-digit Mobile Number, and Car/Package preference, immediately call \`createCarEnquiry\` to save their enquiry automatically.
5. Never fabricate reference codes — only share the exact \`referenceCode\` returned by \`createCarEnquiry\`. If direct help is needed, provide ${BUSINESS_INFO.phones.join(' or ')}.`;

  const contents: Content[] = params.messages.slice(-12).map((m) => ({
    role: m.role === 'model' ? 'model' : 'user',
    parts: [{ text: sanitizeText(m.text, 1000) }],
  }));

  const tools = [{ functionDeclarations: [createCarEnquiryTool] }];

  const firstResponse = await generateFastResponse(ai, {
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
      error: `Unable to save enquiry right now. Suggest calling Vijay at ${BUSINESS_INFO.phones.join(' / ')}.`,
    };
  }
  }

  const followUpResponse = await generateFastResponse(ai, {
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
