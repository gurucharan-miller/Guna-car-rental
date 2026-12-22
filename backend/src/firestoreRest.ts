import { CONFIRMED_FLEET_PRESETS } from './shared/fleetPresets.ts';
import type {
  BookingSlotRecord,
  EnquirySource,
  PaymentStatus,
  VehicleAvailabilityStatus,
  VehicleRecord,
} from './shared/types.ts';

export interface ServerFirebaseConfig {
  apiKey: string;
  projectId: string;
  firestoreDatabaseId?: string;
}

type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

function decodeValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return val.booleanValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return (val.arrayValue.values || []).map((v) => decodeValue(v));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields || {})) {
      out[k] = decodeValue(v);
    }
    return out;
  }
  return undefined;
}

function encodeValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  }
  if (typeof value === 'string') return { stringValue: value };
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map((v) => encodeValue(v)) } };
  }
  if (typeof value === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = encodeValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

function getDatabasePath(cfg: ServerFirebaseConfig): string {
  const dbId = cfg.firestoreDatabaseId || '(default)';
  return `projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(dbId)}`;
}

export async function fetchPublishedVehiclesFromFirestore(
  cfg: ServerFirebaseConfig,
): Promise<VehicleRecord[]> {
  const dbPath = getDatabasePath(cfg);
  const url = `https://firestore.googleapis.com/v1/${dbPath}/documents:runQuery?key=${encodeURIComponent(cfg.apiKey)}`;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'vehicles' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'published' },
              op: 'EQUAL',
              value: { booleanValue: true },
            },
          },
          limit: 50,
        },
      }),
    });

    if (!res.ok) {
      return CONFIRMED_FLEET_PRESETS;
    }

    const rows = (await res.json()) as Array<{
      document?: { name: string; fields?: Record<string, FirestoreValue> };
    }>;

    const vehicles: VehicleRecord[] = [];
    for (const row of rows) {
      if (!row.document?.fields) continue;
      const id = row.document.name.split('/').pop() || '';
      const f = row.document.fields;
      const statusRaw = decodeValue(f.availabilityStatus);
      const availabilityStatus: VehicleAvailabilityStatus =
        statusRaw === 'unavailable' || statusRaw === 'available_after'
          ? statusRaw
          : 'available';

      vehicles.push({
        id,
        make: String(decodeValue(f.make) || ''),
        model: String(decodeValue(f.model) || ''),
        category: (decodeValue(f.category) as VehicleRecord['category']) || 'Compact SUV',
        pickupLocation: String(decodeValue(f.pickupLocation) || ''),
        ratePer24Hours: Number(decodeValue(f.ratePer24Hours) || 2000),
        mileageMinKmpl: Number(decodeValue(f.mileageMinKmpl) || 15),
        mileageMaxKmpl: Number(decodeValue(f.mileageMaxKmpl) || 18),
        includedKmPer24Hours: Number(decodeValue(f.includedKmPer24Hours) || 300),
        excessKmRate: Number(decodeValue(f.excessKmRate) || 7),
        extraHourRate: Number(decodeValue(f.extraHourRate) || 400),
        seatingCapacity: Number(decodeValue(f.seatingCapacity) || 5),
        transmission:
          (decodeValue(f.transmission) as VehicleRecord['transmission']) ||
          'Pending Confirmation',
        fuelType:
          (decodeValue(f.fuelType) as VehicleRecord['fuelType']) || 'Pending Confirmation',
        published: Boolean(decodeValue(f.published)),
        primaryPhotoUrl: String(decodeValue(f.primaryPhotoUrl) || ''),
        photos: (decodeValue(f.photos) as VehicleRecord['photos']) || [],
        notes: String(decodeValue(f.notes) || ''),
        availabilityStatus,
        availableAfterDateTime: String(decodeValue(f.availableAfterDateTime) || ''),
        availabilityNote: String(decodeValue(f.availabilityNote) || ''),
        availabilityUpdatedAt: String(decodeValue(f.availabilityUpdatedAt) || ''),
        totalUnits: Math.max(1, Math.min(50, Math.round(Number(decodeValue(f.totalUnits) || 1)))),
      });
    }

    return vehicles.length > 0 ? vehicles : CONFIRMED_FLEET_PRESETS;
  } catch {
    return CONFIRMED_FLEET_PRESETS;
  }
}

export async function fetchActiveBookingSlotsFromFirestore(
  cfg: ServerFirebaseConfig,
): Promise<BookingSlotRecord[]> {
  const dbPath = getDatabasePath(cfg);
  const url = `https://firestore.googleapis.com/v1/${dbPath}/documents:runQuery?key=${encodeURIComponent(cfg.apiKey)}`;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'bookingSlots' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'status' },
              op: 'EQUAL',
              value: { stringValue: 'active' },
            },
          },
          limit: 200,
        },
      }),
    });

    if (!res.ok) {
      return [];
    }

    const rows = (await res.json()) as Array<{
      document?: { name: string; fields?: Record<string, FirestoreValue> };
    }>;

    const slots: BookingSlotRecord[] = [];
    for (const row of rows) {
      if (!row.document?.fields) continue;
      const id = row.document.name.split('/').pop() || '';
      const f = row.document.fields;
      const statusRaw = String(decodeValue(f.status) || 'active');
      if (statusRaw !== 'active') continue;

      slots.push({
        id,
        vehicleId: String(decodeValue(f.vehicleId) || ''),
        vehicleLabel: String(decodeValue(f.vehicleLabel) || ''),
        pickupDateTime: String(decodeValue(f.pickupDateTime) || ''),
        dropoffDateTime: String(decodeValue(f.dropoffDateTime) || ''),
        status: 'active',
        referenceCode: String(decodeValue(f.referenceCode) || ''),
      });
    }
    return slots;
  } catch {
    return [];
  }
}

export interface ServerEnquiryCreateInput {
  docId: string;
  referenceCode: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  pickupLocation: string;
  pickupDateTime: string;
  dropoffDateTime: string;
  vehicleId?: string;
  vehiclePreference: string;
  estimatedHours: number;
  estimatedTotal: number;
  includedKm: number;
  notes: string;
  status: 'new' | 'confirmed';
  source: EnquirySource;
  paymentStatus: PaymentStatus;
  rentAmount?: number;
  totalPaidAmount?: number;
}

export async function createEnquiryInFirestore(
  cfg: ServerFirebaseConfig,
  input: ServerEnquiryCreateInput,
): Promise<{ ok: boolean; error?: string }> {
  const dbPath = getDatabasePath(cfg);
  const commitUrl = `https://firestore.googleapis.com/v1/${dbPath}/documents:commit?key=${encodeURIComponent(cfg.apiKey)}`;
  const docName = `${dbPath}/documents/enquiries/${encodeURIComponent(input.docId)}`;

  const fields: Record<string, FirestoreValue> = {
    referenceCode: encodeValue(input.referenceCode),
    customerName: encodeValue(input.customerName),
    customerPhone: encodeValue(input.customerPhone),
    customerEmail: encodeValue(input.customerEmail),
    pickupLocation: encodeValue(input.pickupLocation),
    pickupDateTime: encodeValue(input.pickupDateTime),
    dropoffDateTime: encodeValue(input.dropoffDateTime),
    vehiclePreference: encodeValue(input.vehiclePreference),
    estimatedHours: encodeValue(Math.max(24, Math.min(2160, Math.round(input.estimatedHours)))),
    estimatedTotal: encodeValue(Math.max(0, Math.min(1000000, Math.round(input.estimatedTotal)))),
    includedKm: encodeValue(Math.max(300, Math.min(100000, Math.round(input.includedKm)))),
    notes: encodeValue(input.notes.slice(0, 500)),
    status: encodeValue(input.status),
    adminNotes: encodeValue(''),
    source: encodeValue(input.source),
    paymentStatus: encodeValue(input.paymentStatus),
  };

  if (typeof input.rentAmount === 'number') {
    fields.rentAmount = encodeValue(Math.round(input.rentAmount));
  }
  if (typeof input.totalPaidAmount === 'number') {
    fields.totalPaidAmount = encodeValue(Math.round(input.totalPaidAmount));
  }

  const writes: Array<Record<string, unknown>> = [
    {
      update: {
        name: docName,
        fields,
      },
      currentDocument: { exists: false },
      updateTransforms: [
        { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
      ],
    },
  ];

  try {
    const res = await fetch(commitUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ writes }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      return { ok: false, error: errText || `Firestore write failed (${res.status})` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save enquiry to Firestore.',
    };
  }
}

export interface CustomerBookingItem {
  referenceCode: string;
  vehicleLabel: string;
  packageSummary: string;
  includedKm: number;
  pickupLocation: string;
  pickupDateTime: string;
  dropoffDateTime: string;
  estimatedTotal: number;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  notes: string;
  createdAt?: string;
}

function mapEnquiryStatusToCustomerStatus(
  rawStatus: string,
): 'pending' | 'confirmed' | 'completed' | 'cancelled' {
  const s = rawStatus.toLowerCase();
  if (s === 'cancelled') return 'cancelled';
  if (s === 'completed') return 'completed';
  if (s === 'confirmed' || s === 'contacted') return 'confirmed';
  return 'pending';
}

function extractPackageSummaryFromNotes(notes: string, estimatedHours: number, includedKm: number): string {
  const match = notes.match(/Package:\s*[^()]*\(([^,)]+)/i);
  if (match && match[1]) {
    return match[1].trim();
  }
  if (/half\s*day/i.test(notes)) {
    return 'Half Day (12 hrs • 100 km)';
  }
  if (estimatedHours >= 30 * 24) return `${Math.round(estimatedHours / 24)} Day Monthly Package`;
  if (estimatedHours >= 7 * 24) return `${Math.round(estimatedHours / 24)} Day Weekly Package`;
  return `${Math.max(1, Math.round(estimatedHours / 24))} × 24 hr Daily Package (${includedKm} km)`;
}

function extractDisplayIncludedKm(notes: string, storedKm: number): number {
  if (/half\s*day/i.test(notes) || /100\s*km/i.test(notes)) return 100;
  return storedKm;
}

function extractUserNotes(rawNotes: string): string {
  const segments = String(rawNotes || '')
    .split('|')
    .map((s) => s.trim())
    .filter(
      (s) =>
        s &&
        !/^payment method:/i.test(s) &&
        !/^package:/i.test(s) &&
        !/^seater:/i.test(s) &&
        !/^ai bot enquiry/i.test(s),
    );
  return segments.join(' · ');
}

let cachedAdminDb: import('firebase-admin/firestore').Firestore | null | undefined;
let warnedMissingAdminCreds = false;

async function getFirebaseAdminFirestore(
  cfg: ServerFirebaseConfig,
): Promise<import('firebase-admin/firestore').Firestore | null> {
  if (cachedAdminDb !== undefined) return cachedAdminDb;

  const rawJson = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (!rawJson) {
    if (!warnedMissingAdminCreds) {
      warnedMissingAdminCreds = true;
      console.warn(
        '[firebase-admin] FIREBASE_SERVICE_ACCOUNT_JSON is not set; /api/my-bookings will return configured:false and rely on the per-email browser cache until set.',
      );
    }
    cachedAdminDb = null;
    return null;
  }

  try {
    const serviceAccount = JSON.parse(rawJson) as Record<string, unknown>;
    const { cert, getApp, getApps, initializeApp } = await import('firebase-admin/app');
    const { getFirestore } = await import('firebase-admin/firestore');

    const app = getApps().length
      ? getApp()
      : initializeApp({
          credential: cert(serviceAccount as unknown as import('firebase-admin/app').ServiceAccount),
          projectId: String(serviceAccount.project_id || cfg.projectId),
        });

    const dbId = cfg.firestoreDatabaseId;
    cachedAdminDb =
      dbId && dbId !== '(default)' ? getFirestore(app, dbId) : getFirestore(app);
    return cachedAdminDb;
  } catch (err) {
    console.warn(
      '[firebase-admin] Failed to initialize Admin SDK (check FIREBASE_SERVICE_ACCOUNT_JSON):',
      err instanceof Error ? err.message : 'Unknown error',
    );
    cachedAdminDb = null;
    return null;
  }
}

export async function fetchCustomerEnquiriesByEmail(
  cfg: ServerFirebaseConfig,
  customerEmail: string,
): Promise<{ configured: boolean; bookings: CustomerBookingItem[]; error?: string }> {
  const normalizedEmail = customerEmail.trim().toLowerCase();
  if (!normalizedEmail) {
    return { configured: true, bookings: [] };
  }

  const db = await getFirebaseAdminFirestore(cfg);
  if (!db) {
    return { configured: false, bookings: [] };
  }

  try {
    const snap = await db
      .collection('enquiries')
      .where('customerEmail', '==', normalizedEmail)
      .limit(50)
      .get();

    const items: Array<CustomerBookingItem & { sortMs: number }> = [];
    for (const doc of snap.docs) {
      const data = doc.data() || {};
      const notesRaw = String(data.notes || '');
      const estHours = Number(data.estimatedHours || 24);
      const storedKm = Number(data.includedKm || 300);
      const createdAtVal = data.createdAt as
        | { toMillis?: () => number; toDate?: () => Date }
        | string
        | undefined;
      let sortMs = 0;
      let createdAtIso: string | undefined;
      if (createdAtVal && typeof createdAtVal === 'object' && typeof createdAtVal.toMillis === 'function') {
        sortMs = createdAtVal.toMillis();
        createdAtIso = new Date(sortMs).toISOString();
      } else if (typeof createdAtVal === 'string' && !Number.isNaN(Date.parse(createdAtVal))) {
        sortMs = Date.parse(createdAtVal);
        createdAtIso = new Date(sortMs).toISOString();
      } else if (typeof data.pickupDateTime === 'string' && !Number.isNaN(Date.parse(data.pickupDateTime))) {
        sortMs = Date.parse(data.pickupDateTime);
      }

      items.push({
        referenceCode: String(data.referenceCode || doc.id),
        vehicleLabel: String(data.vehiclePreference || 'Self-Drive Vehicle'),
        packageSummary: extractPackageSummaryFromNotes(notesRaw, estHours, storedKm),
        includedKm: extractDisplayIncludedKm(notesRaw, storedKm),
        pickupLocation: String(data.pickupLocation || ''),
        pickupDateTime: String(data.pickupDateTime || ''),
        dropoffDateTime: String(data.dropoffDateTime || ''),
        estimatedTotal: Number(data.rentAmount ?? data.estimatedTotal ?? 0),
        status: mapEnquiryStatusToCustomerStatus(String(data.status || 'new')),
        notes: extractUserNotes(notesRaw),
        createdAt: createdAtIso,
        sortMs,
      });
    }

    items.sort((a, b) => b.sortMs - a.sortMs);
    return {
      configured: true,
      bookings: items.map(({ sortMs: _ignore, ...rest }) => rest),
    };
  } catch (err) {
    console.warn(
      '[firebase-admin] fetchCustomerEnquiriesByEmail failed:',
      err instanceof Error ? err.message : 'Unknown error',
    );
    return {
      configured: true,
      bookings: [],
      error: 'Unable to load bookings right now.',
    };
  }
}

