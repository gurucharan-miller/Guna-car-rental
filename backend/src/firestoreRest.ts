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
  platformFeeAmount?: number;
  totalPaidAmount?: number;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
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
  if (typeof input.platformFeeAmount === 'number') {
    fields.platformFeeAmount = encodeValue(Math.round(input.platformFeeAmount));
  }
  if (typeof input.totalPaidAmount === 'number') {
    fields.totalPaidAmount = encodeValue(Math.round(input.totalPaidAmount));
  }
  if (input.razorpayOrderId) {
    fields.razorpayOrderId = encodeValue(input.razorpayOrderId);
  }
  if (input.razorpayPaymentId) {
    fields.razorpayPaymentId = encodeValue(input.razorpayPaymentId);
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

  if (
    input.status === 'confirmed' &&
    input.paymentStatus === 'paid' &&
    input.razorpayOrderId &&
    input.razorpayPaymentId
  ) {
    const slotDocName = `${dbPath}/documents/bookingSlots/${encodeURIComponent(input.docId)}`;
    const resolvedVehicleId =
      (input.vehicleId || '').trim() ||
      input.vehiclePreference
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 80) ||
      'vehicle';

    const slotFields: Record<string, FirestoreValue> = {
      vehicleId: encodeValue(resolvedVehicleId.slice(0, 128)),
      vehicleLabel: encodeValue(input.vehiclePreference.slice(0, 100)),
      pickupDateTime: encodeValue(input.pickupDateTime.slice(0, 40)),
      dropoffDateTime: encodeValue(input.dropoffDateTime.slice(0, 40)),
      status: encodeValue('active'),
      referenceCode: encodeValue(input.referenceCode.slice(0, 24)),
      razorpayOrderId: encodeValue(input.razorpayOrderId.slice(0, 60)),
      razorpayPaymentId: encodeValue(input.razorpayPaymentId.slice(0, 60)),
    };

    writes.push({
      update: {
        name: slotDocName,
        fields: slotFields,
      },
      currentDocument: { exists: false },
      updateTransforms: [
        { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
        { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
      ],
    });
  }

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
