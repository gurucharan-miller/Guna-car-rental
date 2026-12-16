import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import QRCode from 'qrcode';
import { corsMiddleware } from './src/cors.ts';
import {
  buildOtpAuthUri,
  checkRateLimit,
  clearRateLimit,
  decryptTotpSecret,
  encryptTotpSecret,
  generateBackupCodes,
  generateBase32Secret,
  recordFailedAttempt,
  verifyBackupCode,
  verifyTotpCode,
} from './src/totp.ts';
import {
  checkResetSendRateLimit,
  getSmtpCredentials,
  isAuthorizedAdminEmail,
  isSmtpConfigured,
  issuePasswordResetOtp,
  normalizeEmail,
  sendBookingConfirmationEmail,
  sendPasswordResetOtpEmail,
  verifyPasswordResetOtp,
} from './src/smtp.ts';
import {
  createEnquiryInFirestore,
  fetchActiveBookingSlotsFromFirestore,
  fetchPublishedVehiclesFromFirestore,
} from './src/firestoreRest.ts';
import {
  isCloudinaryConfigured,
  uploadCarPhotoToCloudinary,
} from './src/cloudinary.ts';
import {
  buildRazorpayBookingDocId,
  computeAuthoritativeFeeBreakdown,
  consumePendingOrder,
  createRazorpayGatewayOrder,
  fetchRazorpayPaymentDetails,
  getRazorpayPublicConfig,
  getRazorpayWebhookSecret,
  peekPendingOrder,
  savePendingOrder,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from './src/razorpay.ts';
import {
  checkAiChatRateLimit,
  runCarAvailabilityAssistant,
  type AiChatTurn,
} from './src/aiAssistant.ts';
import {
  calculateRentalEstimate,
  ENQUIRY_PHONE_REGEX,
  ENQUIRY_REF_REGEX,
  evaluateDateRangeVehicleAvailability,
  evaluateVehicleAvailability,
  generateReferenceCode,
  generateSafeDocId,
  RENT_PACKAGE_META,
  sanitizeText,
} from './src/shared/rental.ts';
import type { RentPackage, SeaterFilter } from './src/shared/types.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const uploadsDir = path.resolve(__dirname, 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const MAX_CAR_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB decoded image binary
const UPLOAD_RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const UPLOAD_RATE_MAX = 60;
const uploadRateStore = new Map<string, number[]>();

interface FirebaseAppletConfig {
  apiKey: string;
  projectId: string;
  firestoreDatabaseId?: string;
}

const firebaseConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8'),
);

interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthedRequest extends Request {
  authUser?: AuthenticatedUser;
  authIdToken?: string;
}

function detectImageExtension(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'jpg';
  }
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return 'png';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function checkUploadRateLimit(uid: string): boolean {
  const now = Date.now();
  const recent = (uploadRateStore.get(uid) || []).filter((ts) => now - ts < UPLOAD_RATE_WINDOW_MS);
  if (recent.length >= UPLOAD_RATE_MAX) {
    uploadRateStore.set(uid, recent);
    return false;
  }
  recent.push(now);
  uploadRateStore.set(uid, recent);
  return true;
}

async function isAuthorizedAdmin(user: AuthenticatedUser, idToken: string): Promise<boolean> {
  if (isAuthorizedAdminEmail(user.email)) {
    return true;
  }
  try {
    const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
    const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseConfig.projectId)}/databases/${encodeURIComponent(dbId)}/documents/admins/${encodeURIComponent(user.uid)}`;
    const response = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Verifies a Firebase ID Token via Google Identity Toolkit accounts:lookup.
 * Works cleanly in any environment without requiring a private service account JSON.
 */
async function verifyFirebaseIdToken(idToken: string): Promise<AuthenticatedUser | null> {
  if (!idToken || idToken.length < 20) return null;
  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      },
    );
    if (!response.ok) return null;
    const data = (await response.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId || !user?.email) return null;
    return {
      uid: user.localId,
      email: user.email,
      emailVerified: Boolean(user.emailVerified),
    };
  } catch {
    return null;
  }
}

async function requireFirebaseAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization bearer token.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const user = await verifyFirebaseIdToken(token);
  if (!user || !user.emailVerified) {
    res.status(401).json({ error: 'Invalid or unverified authentication session.' });
    return;
  }
  req.authUser = user;
  req.authIdToken = token;
  next();
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Configurable allowlist CORS middleware for split frontend/backend hosting
app.use(corsMiddleware);

// Health check endpoint for Render / Railway / Cloud Run / uptime monitors
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'guna-backend',
    storage: isCloudinaryConfigured() ? 'cloudinary' : 'local',
    payments: getRazorpayPublicConfig().mode,
  });
});

// Serve locally stored fallback vehicle photos cleanly in both development and production builds
app.use(
  '/assets/uploads',
  express.static(uploadsDir, {
    maxAge: '7d',
    dotfiles: 'deny',
    index: false,
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  }),
);
// Never fall through missing upload paths into the frontend/Vite SPA middleware (avoids 502 proxy loops)
app.use('/assets/uploads', (_req: Request, res: Response) => {
  res.status(404).end();
});

const DEFAULT_WHEELSEYE_API_URL =
  'https://api.wheelseye.com/currentLoc/v1/getAllVehicleCurrentLoc';

interface NormalizedGpsVehicle {
  vehicleNumber: string;
  latitude: number | null;
  longitude: number | null;
  speedKmh: number;
  ignition: 'ON' | 'OFF';
  status: 'moving' | 'idle' | 'parked';
  address: string;
  lastUpdated: string;
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function normalizeGpsTimestamp(raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const ms = raw > 1e12 ? raw : raw * 1000;
    return new Date(ms).toISOString();
  }
  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    if (/^\d{10,13}$/.test(trimmed)) {
      const n = Number(trimmed);
      const ms = n > 1e12 ? n : n * 1000;
      return new Date(ms).toISOString();
    }
    return trimmed;
  }
  return '';
}

function normalizeWheelsEyePayload(payload: unknown): NormalizedGpsVehicle[] {
  const root = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
  const nestedData =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : null;

  const rawList: unknown[] = Array.isArray(payload)
    ? payload
    : Array.isArray(nestedData?.list)
      ? (nestedData!.list as unknown[])
      : Array.isArray(nestedData?.vehicles)
        ? (nestedData!.vehicles as unknown[])
        : Array.isArray(root.data)
          ? (root.data as unknown[])
          : Array.isArray(root.list)
            ? (root.list as unknown[])
            : Array.isArray(root.vehicles)
              ? (root.vehicles as unknown[])
              : [];

  return rawList
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => {
      const vehicleNumber = String(
        item.vehicleNumber ??
          item.vehicleNo ??
          item.regNo ??
          item.registrationNumber ??
          item.vehicle_no ??
          item.deviceName ??
          'Unknown Vehicle',
      )
        .trim()
        .slice(0, 40);

      const latitude = toFiniteNumber(item.latitude ?? item.lat ?? item.dLat);
      const longitude = toFiniteNumber(
        item.longitude ?? item.lng ?? item.lon ?? item.long ?? item.dLon,
      );
      const rawSpeed = toFiniteNumber(item.speed ?? item.speedKmh ?? item.vehicleSpeed) ?? 0;
      const speedKmh = Math.max(0, Math.round(rawSpeed));

      const rawIgnition = item.ignition ?? item.ignitionStatus ?? item.acc ?? item.engineStatus;
      const ignitionOn =
        rawIgnition === true ||
        rawIgnition === 1 ||
        String(rawIgnition || '')
          .trim()
          .toUpperCase() === 'ON' ||
        String(rawIgnition || '')
          .trim()
          .toUpperCase() === 'TRUE' ||
        String(rawIgnition || '').trim() === '1';

      const ignition: 'ON' | 'OFF' = ignitionOn ? 'ON' : 'OFF';
      const status: 'moving' | 'idle' | 'parked' =
        speedKmh > 2 ? 'moving' : ignition === 'ON' ? 'idle' : 'parked';

      const address = String(
        item.location ?? item.address ?? item.formattedAddress ?? item.currentLocation ?? '',
      )
        .trim()
        .slice(0, 220);

      const lastUpdated = normalizeGpsTimestamp(
        item.lastUpdatedTime ??
          item.lastUpdated ??
          item.gpsTime ??
          item.updatedAt ??
          item.timestamp ??
          item.deviceTime,
      );

      return {
        vehicleNumber,
        latitude,
        longitude,
        speedKmh,
        ignition,
        status,
        address,
        lastUpdated,
      };
    });
}

// Protected Admin Live Fleet GPS Telemetry (WheelsEye Pull API v1)
app.get('/api/admin/gps/live', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const idToken = req.authIdToken || '';

  const allowed = await isAuthorizedAdmin(user, idToken);
  if (!allowed) {
    res.status(403).json({ error: 'Only authorized GUNA admins can access live GPS telemetry.' });
    return;
  }

  const accessToken = (process.env.WHEELSEYE_ACCESS_TOKEN || '').trim();
  const apiUrlBase = (process.env.WHEELSEYE_API_URL || DEFAULT_WHEELSEYE_API_URL).trim();

  if (!accessToken || accessToken === 'REPLACE_WITH_WHEELSEYE_ACCESS_TOKEN') {
    res.json({
      configured: false,
      vehicles: [],
      fetchedAt: new Date().toISOString(),
    });
    return;
  }

  try {
    const targetUrl = new URL(apiUrlBase);
    if (!targetUrl.searchParams.has('accessToken')) {
      targetUrl.searchParams.set('accessToken', accessToken);
    }

    const upstreamRes = await fetch(targetUrl.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!upstreamRes.ok) {
      res.status(502).json({
        configured: true,
        error: `WheelsEye telemetry request failed (HTTP ${upstreamRes.status}). Verify WHEELSEYE_ACCESS_TOKEN and WHEELSEYE_API_URL in Render.`,
        vehicles: [],
        fetchedAt: new Date().toISOString(),
      });
      return;
    }

    const rawJson = (await upstreamRes.json().catch(() => null)) as unknown;
    const vehicles = normalizeWheelsEyePayload(rawJson);

    res.json({
      configured: true,
      vehicles,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    res.status(502).json({
      configured: true,
      error:
        err instanceof Error
          ? `Unable to reach WheelsEye GPS API (${err.message}).`
          : 'Unable to reach WheelsEye GPS API right now.',
      vehicles: [],
      fetchedAt: new Date().toISOString(),
    });
  }
});

// Authenticated Admin Car Photo Upload (mounted before global 64kb JSON parser)
app.post(
  '/api/admin/upload-car-photo',
  requireFirebaseAuth,
  express.json({ limit: '8mb' }),
  async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const idToken = req.authIdToken || '';

    const allowed = await isAuthorizedAdmin(user, idToken);
    if (!allowed) {
      res.status(403).json({ error: 'Only authorized GUNA admins can upload vehicle photos.' });
      return;
    }

    if (!checkUploadRateLimit(user.uid)) {
      res.status(429).json({
        error: 'Upload limit reached for now. Please wait a few minutes before uploading more photos.',
      });
      return;
    }

    const { dataUrl } = (req.body || {}) as { dataUrl?: unknown };
    if (typeof dataUrl !== 'string') {
      res.status(400).json({ error: 'Please select a valid JPG, PNG, or WebP image file.' });
      return;
    }

    const match = /^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\r\n]+)$/.exec(
      dataUrl.trim(),
    );
    if (!match) {
      res.status(400).json({ error: 'Only JPG, PNG, and WebP car photos are supported.' });
      return;
    }

    const base64Data = match[2].replace(/\s+/g, '');
    const buffer = Buffer.from(base64Data, 'base64');
    if (buffer.length < 32 || buffer.length > MAX_CAR_PHOTO_BYTES) {
      res.status(400).json({ error: 'Car photo must be a valid image under 5 MB.' });
      return;
    }

    const ext = detectImageExtension(buffer);
    if (!ext) {
      res.status(400).json({
        error: 'Invalid image file signature. Please upload a real JPG, PNG, or WebP photo.',
      });
      return;
    }

    if (isCloudinaryConfigured()) {
      try {
        const uploaded = await uploadCarPhotoToCloudinary({
          dataUrl: dataUrl.trim(),
          folder: 'guna-fleet',
        });
        res.status(201).json({
          url: uploaded.secureUrl,
          storage: 'cloudinary',
          bytes: uploaded.bytes,
          format: uploaded.format,
        });
        return;
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error
              ? err.message
              : 'Cloudinary photo upload failed. Please check CLOUDINARY_* secrets and try again.',
        });
        return;
      }
    }

    const filename = `car-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const resolvedPath = path.resolve(uploadsDir, filename);
    if (!resolvedPath.startsWith(uploadsDir + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }

    try {
      await fs.promises.mkdir(uploadsDir, { recursive: true });
      await fs.promises.writeFile(resolvedPath, buffer);
      res.status(201).json({
        url: `/assets/uploads/${filename}`,
        storage: 'local',
        notice:
          'Saved to temporary disk for now. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in Secrets for permanent cloud storage.',
      });
    } catch {
      res.status(500).json({ error: 'Unable to save car photo on the server. Please try again.' });
    }
  },
);

// Razorpay Webhook Backup (MUST stay before global express.json so raw body bytes are preserved for HMAC verification)
app.post(
  '/api/payments/webhook',
  express.raw({ type: 'application/json', limit: '256kb' }),
  async (req: Request, res: Response) => {
    if (!getRazorpayWebhookSecret()) {
      res.status(503).json({ error: 'RAZORPAY_WEBHOOK_SECRET is not configured on the server.' });
      return;
    }

    const signatureHeader = String(req.headers['x-razorpay-signature'] || '').trim();
    if (!Buffer.isBuffer(req.body) || !verifyRazorpayWebhookSignature(req.body, signatureHeader)) {
      res.status(400).json({ error: 'Invalid Razorpay webhook signature.' });
      return;
    }

    let eventBody: {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            amount?: number;
            status?: string;
            email?: string;
            contact?: string;
            notes?: Record<string, unknown>;
          };
        };
        order?: {
          entity?: {
            id?: string;
            amount?: number;
            receipt?: string;
            notes?: Record<string, unknown>;
          };
        };
      };
    };

    try {
      eventBody = JSON.parse(req.body.toString('utf8'));
    } catch {
      res.status(400).json({ error: 'Malformed webhook JSON payload.' });
      return;
    }

    const eventType = String(eventBody.event || '');
    if (eventType !== 'payment.captured' && eventType !== 'order.paid') {
      res.json({ received: true, ignored: true, event: eventType });
      return;
    }

    const paymentEntity = eventBody.payload?.payment?.entity;
    const orderEntity = eventBody.payload?.order?.entity;
    const orderId = sanitizeText(String(paymentEntity?.order_id || orderEntity?.id || ''), 60);
    const paymentId = sanitizeText(String(paymentEntity?.id || ''), 60);

    if (
      !/^order_[A-Za-z0-9]{8,40}$/.test(orderId) ||
      !/^pay_[A-Za-z0-9]{8,40}$/.test(paymentId)
    ) {
      res.json({ received: true, ignored: true, reason: 'Missing order_id or payment_id' });
      return;
    }

    const pending = consumePendingOrder(orderId);
    const docId = pending?.docId || buildRazorpayBookingDocId(orderId);
    const mergedNotes: Record<string, unknown> = {
      ...(orderEntity?.notes || {}),
      ...(paymentEntity?.notes || {}),
    };

    const rawRef = sanitizeText(
      String(pending?.referenceCode || mergedNotes.referenceCode || orderEntity?.receipt || ''),
      24,
    ).toUpperCase();
    const referenceCode = ENQUIRY_REF_REGEX.test(rawRef) ? rawRef : generateReferenceCode();

    const totalPaidFromGateway = Math.max(
      1,
      Math.round(Number(paymentEntity?.amount || orderEntity?.amount || 0) / 100),
    );
    const notesRent = Math.round(Number(mergedNotes.rentAmount) || 0);
    const notesFee = Math.round(Number(mergedNotes.platformFeeAmount) || 0);

    let rentAmount: number;
    let platformFeeAmount: number;
    let totalPaidAmount: number;

    if (pending) {
      rentAmount = pending.rentAmount;
      platformFeeAmount = pending.platformFeeAmount;
      totalPaidAmount = pending.totalPayable;
    } else if (notesRent > 0 && notesFee >= 0 && notesRent + notesFee === totalPaidFromGateway) {
      rentAmount = notesRent;
      platformFeeAmount = notesFee;
      totalPaidAmount = totalPaidFromGateway;
    } else {
      rentAmount = totalPaidFromGateway;
      platformFeeAmount = 0;
      totalPaidAmount = totalPaidFromGateway;
    }

    const rawPhone = sanitizeText(
      String(pending?.customerPhone || mergedNotes.customerPhone || paymentEntity?.contact || '9597683160'),
      18,
    );
    const customerPhone = ENQUIRY_PHONE_REGEX.test(rawPhone) ? rawPhone : '9597683160';
    const customerName = sanitizeText(
      String(pending?.customerName || mergedNotes.customerName || 'Online Razorpay Customer'),
      100,
    );
    const customerEmail = sanitizeText(
      String(pending?.customerEmail || mergedNotes.customerEmail || paymentEntity?.email || ''),
      120,
    );
    const pickupLocation = sanitizeText(
      String(
        pending?.pickupLocation ||
          mergedNotes.pickupLocation ||
          'Tiruchirappalli — No. 305, Keelavayalur, Somarasampettai (620102)',
      ),
      140,
    );
    const nowIso = new Date().toISOString().slice(0, 16);
    const nextDayIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16);
    const pickupDateTime = sanitizeText(
      String(pending?.pickupDateTime || mergedNotes.pickupDateTime || nowIso),
      40,
    );
    const dropoffDateTime = sanitizeText(
      String(pending?.dropoffDateTime || mergedNotes.dropoffDateTime || nextDayIso),
      40,
    );
    const vehiclePreference = sanitizeText(
      String(pending?.vehicleLabel || mergedNotes.vehicle || 'GUNA Self Drive Vehicle'),
      100,
    );
    const estimatedHours = Math.max(
      24,
      Math.min(2160, Math.round(Number(pending?.estimatedHours || mergedNotes.estimatedHours) || 24)),
    );
    const includedKm = Math.max(
      300,
      Math.min(100000, Math.round(Number(pending?.includedKm || mergedNotes.includedKm) || 300)),
    );
    const notesText = sanitizeText(
      pending?.notes ||
        `Confirmed via Razorpay webhook (${eventType}) | Package: ${String(mergedNotes.packageSummary || 'Online Booking')}`,
      500,
    );

    const saveResult = await createEnquiryInFirestore(firebaseConfig, {
      docId,
      referenceCode,
      customerName: customerName.length >= 2 ? customerName : 'Online Customer',
      customerPhone,
      customerEmail,
      pickupLocation: pickupLocation.length >= 2 ? pickupLocation : 'Tiruchirappalli Hub',
      pickupDateTime: pickupDateTime.length >= 10 ? pickupDateTime : nowIso,
      dropoffDateTime: dropoffDateTime.length >= 10 ? dropoffDateTime : nextDayIso,
      vehicleId: pending?.vehicleId,
      vehiclePreference: vehiclePreference.length >= 2 ? vehiclePreference : 'Self Drive Vehicle',
      estimatedHours,
      estimatedTotal: rentAmount,
      includedKm,
      notes: notesText,
      status: 'confirmed',
      source: 'web',
      paymentStatus: 'paid',
      rentAmount,
      platformFeeAmount,
      totalPaidAmount,
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
    });

    if (!saveResult.ok) {
      if (/ALREADY_EXISTS|409/i.test(saveResult.error || '')) {
        res.json({ received: true, status: 'already_recorded', orderId, paymentId });
        return;
      }
      res.status(500).json({ error: 'Unable to persist captured payment to Firestore.' });
      return;
    }

    void sendBookingConfirmationEmail({
      dedupeKey: `order:${orderId}`,
      referenceCode,
      paymentStatus: 'PAID',
      customerName: customerName.length >= 2 ? customerName : 'Online Customer',
      customerPhone,
      customerEmail,
      vehicleLabel: vehiclePreference.length >= 2 ? vehiclePreference : 'Self Drive Vehicle',
      packageSummary: String(mergedNotes.packageSummary || pending?.packageSummary || ''),
      pickupLocation: pickupLocation.length >= 2 ? pickupLocation : 'Tiruchirappalli Hub',
      pickupDateTime: pickupDateTime.length >= 10 ? pickupDateTime : nowIso,
      dropoffDateTime: dropoffDateTime.length >= 10 ? dropoffDateTime : nextDayIso,
      includedKm,
      rentAmount,
      platformFeeAmount,
      totalPaidAmount,
      razorpayPaymentId: paymentId,
    }).catch(() => {});

    res.json({
      received: true,
      status: 'recorded',
      event: eventType,
      orderId,
      paymentId,
      referenceCode,
    });
  },
);

app.use(express.json({ limit: '64kb' }));

// Return clean JSON for oversized request payloads
app.use((err: { type?: string; status?: number }, _req: Request, res: Response, next: NextFunction) => {
  if (err && (err.type === 'entity.too.large' || err.status === 413)) {
    res.status(413).json({
      error: 'Image file is too large. Please choose a photo under 5 MB.',
    });
    return;
  }
  next(err);
});

// Forgot Password Step 1: Send 6-digit verification OTP via Gmail SMTP
app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
  const { email } = req.body as { email?: string };
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const normalized = normalizeEmail(email);
  const rateCheck = checkResetSendRateLimit(normalized);
  if (!rateCheck.allowed) {
    res.status(429).json({
      error: `Too many reset emails requested. Please wait ${Math.ceil(rateCheck.retryAfterSec / 60)} minute(s).`,
    });
    return;
  }

  // Neutral response for unrecognized emails to prevent admin account enumeration
  if (!isAuthorizedAdminEmail(normalized)) {
    res.json({
      sent: true,
      message: 'If this email is registered for admin access, a 6-digit verification code has been sent.',
    });
    return;
  }

  if (!isSmtpConfigured()) {
    res.status(503).json({
      error:
        'Gmail SMTP App Password (SMTP_PASS) is not configured yet. Add your 16-character Gmail App Password in Secrets.',
    });
    return;
  }

  try {
    const otp = issuePasswordResetOtp(normalized);
    await sendPasswordResetOtpEmail(normalized, otp);
    res.json({
      sent: true,
      message: `A 6-digit verification code has been sent to ${normalized} via Gmail SMTP.`,
    });
  } catch (err) {
    const { smtpUser, smtpPass } = getSmtpCredentials();
    const rawMsg = err instanceof Error ? err.message : '';
    const isAuthError = /Invalid login|535|EAUTH|Username and Password not accepted/i.test(rawMsg);
    const lengthHint =
      smtpPass.length !== 16
        ? ` Your SMTP_PASS currently has ${smtpPass.length} character(s) (Gmail App Passwords are 16 letters from myaccount.google.com/apppasswords, not your normal Gmail password).`
        : '';
    const msg = isAuthError
      ? `Gmail rejected SMTP login for ${smtpUser}.${lengthHint} Verify that SMTP_PASS is an active 16-character Google App Password created for ${smtpUser}.`
      : 'Unable to connect to Gmail SMTP. Please verify SMTP_USER and SMTP_PASS in Secrets and try again.';
    res.status(502).json({ error: msg });
  }
});

// Forgot Password Step 2: Verify the 6-digit Gmail SMTP OTP
app.post('/api/auth/verify-reset-otp', (req: Request, res: Response) => {
  const { email, otp } = req.body as { email?: string; otp?: string };
  if (typeof email !== 'string' || typeof otp !== 'string') {
    res.status(400).json({ error: 'Email address and 6-digit code are required.' });
    return;
  }

  const normalized = normalizeEmail(email);
  if (!isAuthorizedAdminEmail(normalized)) {
    res.status(400).json({ error: 'Invalid or expired verification code.' });
    return;
  }

  const result = verifyPasswordResetOtp(normalized, otp);
  if (!result.valid) {
    res.status(400).json({ error: result.reason || 'Invalid verification code.' });
    return;
  }

  res.json({
    verified: true,
    email: normalized,
  });
});

// Step 1: Generate a new TOTP secret, QR code, and AES-256-GCM encrypted pending secret
app.post('/api/2fa/setup', requireFirebaseAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const user = req.authUser!;
    const secret = generateBase32Secret(20);
    const otpauthUrl = buildOtpAuthUri(user.email, secret, 'GUNA Rent A Car');
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: '#141414',
        light: '#ffffff',
      },
    });
    const encryptedPendingSecret = encryptTotpSecret(
      secret,
      user.uid,
      firebaseConfig.projectId,
    );

    res.json({
      qrCodeDataUrl,
      manualKey: secret,
      encryptedPendingSecret,
    });
  } catch {
    res.status(500).json({ error: 'Failed to generate 2FA setup QR code.' });
  }
});

// Step 2: Confirm initial setup by verifying the first 6-digit code and minting 10 backup codes
app.post('/api/2fa/confirm', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { code, encryptedPendingSecret } = req.body as {
    code?: string;
    encryptedPendingSecret?: string;
  };

  if (typeof code !== 'string' || typeof encryptedPendingSecret !== 'string') {
    res.status(400).json({ error: 'Missing verification code or setup payload.' });
    return;
  }

  const limitCheck = checkRateLimit(user.uid);
  if (!limitCheck.allowed) {
    res.status(429).json({
      error: `Too many failed attempts. Try again in ${Math.ceil(limitCheck.retryAfterSec / 60)} minute(s).`,
    });
    return;
  }

  try {
    const secret = decryptTotpSecret(
      encryptedPendingSecret,
      user.uid,
      firebaseConfig.projectId,
    );
    const result = verifyTotpCode(secret, code, 0, 1);

    if (!result.valid || result.matchedStep === null) {
      recordFailedAttempt(user.uid);
      res.status(400).json({
        error: 'Invalid 6-digit code. Ensure your device clock is set to automatic time and try again.',
      });
      return;
    }

    clearRateLimit(user.uid);
    const { codes: backupCodes, hashes: backupCodeHashes } = generateBackupCodes(10);

    res.json({
      verified: true,
      encryptedSecret: encryptedPendingSecret,
      backupCodes,
      backupCodeHashes,
      matchedStep: result.matchedStep,
    });
  } catch {
    res.status(400).json({ error: 'Setup session could not be verified. Please restart 2FA setup.' });
  }
});

// Step 3: Verify 6-digit TOTP code OR single-use backup code during login or sensitive action
app.post('/api/2fa/verify', requireFirebaseAuth, (req: AuthedRequest, res: Response) => {
  const user = req.authUser!;
  const { code, backupCode, encryptedSecret, backupCodeHashes, lastUsedStep } = req.body as {
    code?: string;
    backupCode?: string;
    encryptedSecret?: string;
    backupCodeHashes?: string[];
    lastUsedStep?: number;
  };

  const limitCheck = checkRateLimit(user.uid);
  if (!limitCheck.allowed) {
    res.status(429).json({
      error: `Too many failed attempts. Please wait ${Math.ceil(limitCheck.retryAfterSec / 60)} minute(s) before trying again.`,
    });
    return;
  }

  // Backup recovery code path
  if (typeof backupCode === 'string' && backupCode.trim().length > 0) {
    if (!Array.isArray(backupCodeHashes) || backupCodeHashes.length === 0) {
      res.status(400).json({ error: 'No unused backup codes remain for this account.' });
      return;
    }
    const matchedIndex = verifyBackupCode(backupCode, backupCodeHashes);
    if (matchedIndex === -1) {
      recordFailedAttempt(user.uid);
      res.status(400).json({ error: 'Invalid backup recovery code.' });
      return;
    }

    clearRateLimit(user.uid);
    res.json({
      verified: true,
      method: 'backup',
      consumedBackupIndex: matchedIndex,
    });
    return;
  }

  // 6-digit TOTP authenticator path
  if (typeof code !== 'string' || typeof encryptedSecret !== 'string') {
    res.status(400).json({ error: 'Enter a valid 6-digit authenticator code.' });
    return;
  }

  try {
    const secret = decryptTotpSecret(encryptedSecret, user.uid, firebaseConfig.projectId);
    const result = verifyTotpCode(secret, code, Number(lastUsedStep) || 0, 1);

    if (result.replayed) {
      res.status(400).json({
        error: 'This 6-digit code was already used. Wait a few seconds for the next code.',
      });
      return;
    }

    if (!result.valid || result.matchedStep === null) {
      recordFailedAttempt(user.uid);
      res.status(400).json({
        error: 'Invalid 6-digit code. Check your authenticator app and try again.',
      });
      return;
    }

    clearRateLimit(user.uid);
    res.json({
      verified: true,
      method: 'totp',
      matchedStep: result.matchedStep,
    });
  } catch {
    res.status(400).json({ error: 'Unable to validate 2FA secret for this account.' });
  }
});

// Regenerate 10 fresh backup codes (requires current valid 6-digit TOTP confirmation)
app.post(
  '/api/2fa/regenerate-backup',
  requireFirebaseAuth,
  (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    const { code, encryptedSecret, lastUsedStep } = req.body as {
      code?: string;
      encryptedSecret?: string;
      lastUsedStep?: number;
    };

    if (typeof code !== 'string' || typeof encryptedSecret !== 'string') {
      res.status(400).json({ error: 'Enter your current 6-digit authenticator code to continue.' });
      return;
    }

    const limitCheck = checkRateLimit(user.uid);
    if (!limitCheck.allowed) {
      res.status(429).json({
        error: `Too many failed attempts. Try again in ${Math.ceil(limitCheck.retryAfterSec / 60)} minute(s).`,
      });
      return;
    }

    try {
      const secret = decryptTotpSecret(encryptedSecret, user.uid, firebaseConfig.projectId);
      const result = verifyTotpCode(secret, code, Number(lastUsedStep) || 0, 1);

      if (result.replayed) {
        res.status(400).json({
          error: 'This code was already used. Please wait for the next 6-digit code.',
        });
        return;
      }

      if (!result.valid || result.matchedStep === null) {
        recordFailedAttempt(user.uid);
        res.status(400).json({ error: 'Invalid 6-digit authenticator code.' });
        return;
      }

      clearRateLimit(user.uid);
      const { codes: backupCodes, hashes: backupCodeHashes } = generateBackupCodes(10);
      res.json({
        verified: true,
        backupCodes,
        backupCodeHashes,
        matchedStep: result.matchedStep,
      });
    } catch {
      res.status(400).json({ error: 'Failed to regenerate backup codes.' });
    }
  },
);

const ENQUIRY_RATE_WINDOW_MS = 15 * 60 * 1000;
const ENQUIRY_RATE_MAX = 20;
const enquiryRateStore = new Map<string, number[]>();

function checkPublicEnquiryRateLimit(ipKey: string): boolean {
  const now = Date.now();
  const recent = (enquiryRateStore.get(ipKey) || []).filter(
    (ts) => now - ts < ENQUIRY_RATE_WINDOW_MS,
  );
  if (recent.length >= ENQUIRY_RATE_MAX) {
    enquiryRateStore.set(ipKey, recent);
    return false;
  }
  recent.push(now);
  enquiryRateStore.set(ipKey, recent);
  return true;
}

const CANONICAL_MODEL_ORDER = [
  'magnite',
  'fronx',
  'baleno',
  'dzire',
  'triber',
  'ertiga',
  'bolero',
];

function getStudioFallbackForPublicVehicle(category: string, model: string): string {
  const modelLower = model.toLowerCase();
  if (modelLower.includes('dzire') || category === 'Sedan') {
    return '/src/assets/images/premium_sedan_1797002701922.jpg';
  }
  if (modelLower.includes('baleno') || category === 'Hatchback') {
    return '/src/assets/images/premium_hatchback_1797002702452.jpg';
  }
  if (modelLower.includes('bolero') || category === '7-Seater SUV') {
    return '/src/assets/images/premium_seven_suv_1797002705184.jpg';
  }
  if (modelLower.includes('ertiga') || modelLower.includes('triber') || category === '7-Seater MPV') {
    return '/src/assets/images/premium_family_mpv_1797002704214.jpg';
  }
  return '/src/assets/images/premium_compact_suv_1797002700209.jpg';
}

function isMissingLocalUpload(url: string): boolean {
  if (!url.startsWith('/assets/uploads/')) return false;
  const filename = path.basename(url);
  if (!filename || filename.includes('..')) return true;
  const resolved = path.resolve(uploadsDir, filename);
  if (!resolved.startsWith(uploadsDir + path.sep)) return true;
  return !fs.existsSync(resolved);
}

// --- Public Live Fleet & Enquiry Routes (Server REST -> Firestore, immune to browser WebChannel stalls) ---
app.get('/api/vehicles', async (_req: Request, res: Response) => {
  try {
    const liveVehicles = await fetchPublishedVehiclesFromFirestore(firebaseConfig);
    const orderIndex = (model: string) => {
      const idx = CANONICAL_MODEL_ORDER.findIndex((name) => model.toLowerCase().includes(name));
      return idx === -1 ? 99 : idx;
    };
    const normalized = liveVehicles.map((v) => {
      const validPhotos = (v.photos || []).filter((p) => !isMissingLocalUpload(p.url));
      const fallbackUrl = getStudioFallbackForPublicVehicle(v.category, v.model);
      const primaryPhotoUrl =
        v.primaryPhotoUrl && !isMissingLocalUpload(v.primaryPhotoUrl)
          ? v.primaryPhotoUrl
          : validPhotos.find((p) => p.isPrimary)?.url || validPhotos[0]?.url || fallbackUrl;
      return {
        ...v,
        primaryPhotoUrl,
        photos:
          validPhotos.length > 0
            ? validPhotos
            : [{ url: primaryPhotoUrl, category: 'exterior' as const, isPrimary: true }],
      };
    });
    const sorted = [...normalized].sort((a, b) => {
      const diff = orderIndex(a.model) - orderIndex(b.model);
      return diff !== 0 ? diff : a.ratePer24Hours - b.ratePer24Hours;
    });
    res.json({ vehicles: sorted });
  } catch {
    res.status(502).json({ error: 'Unable to load fleet right now.' });
  }
});

// Public non-PII date-range availability endpoint for /cars
app.get('/api/fleet/availability', async (req: Request, res: Response) => {
  const pickupDateTime = sanitizeText(String(req.query.pickupDateTime || ''), 40);
  const dropoffDateTime = sanitizeText(String(req.query.dropoffDateTime || ''), 40);

  if (
    !pickupDateTime ||
    !dropoffDateTime ||
    Number.isNaN(Date.parse(pickupDateTime)) ||
    Number.isNaN(Date.parse(dropoffDateTime))
  ) {
    res.status(400).json({ error: 'Valid pickupDateTime and dropoffDateTime are required.' });
    return;
  }

  try {
    const [vehicles, activeSlots] = await Promise.all([
      fetchPublishedVehiclesFromFirestore(firebaseConfig),
      fetchActiveBookingSlotsFromFirestore(firebaseConfig),
    ]);

    const availability: Record<
      string,
      {
        vehicleId: string;
        totalUnits: number;
        bookedUnits: number;
        remainingUnits: number;
        isAvailable: boolean;
      }
    > = {};

    for (const v of vehicles) {
      const dateAvail = evaluateDateRangeVehicleAvailability(
        v,
        activeSlots,
        pickupDateTime,
        dropoffDateTime,
      );
      availability[v.id] = {
        vehicleId: v.id,
        totalUnits: dateAvail.totalUnits,
        bookedUnits: dateAvail.bookedUnits,
        remainingUnits: dateAvail.remainingUnits,
        isAvailable: dateAvail.isAvailableForDates,
      };
    }

    res.json({
      pickupDateTime,
      dropoffDateTime,
      availability,
      items: Object.values(availability),
    });
  } catch {
    res.status(502).json({ error: 'Unable to check fleet date availability right now.' });
  }
});

app.post('/api/enquiries', async (req: Request, res: Response) => {
  const clientKey = req.ip || 'unknown';
  if (!checkPublicEnquiryRateLimit(clientKey)) {
    res.status(429).json({
      error: 'Too many enquiries submitted recently. Please wait a few minutes or call 95976 83160.',
    });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const vehicleId = sanitizeText(String(body.vehicleId || ''), 128);
  const rawPackage = String(body.rentPackage || 'daily').toLowerCase();
  const rentPackage: RentPackage =
    rawPackage === 'hourly' || rawPackage === 'weekly' || rawPackage === 'monthly'
      ? rawPackage
      : 'daily';
  const rawSeater = String(body.seater || 'all');
  const seater: SeaterFilter = rawSeater === '5' || rawSeater === '7' ? rawSeater : 'all';
  const pickupLocation = sanitizeText(String(body.pickupLocation || ''), 140);
  const pickupDateTime = sanitizeText(String(body.pickupDateTime || ''), 40);
  const dropoffDateTime = sanitizeText(String(body.dropoffDateTime || ''), 40);
  const customerName = sanitizeText(String(body.customerName || ''), 100);
  const customerPhone = sanitizeText(String(body.customerPhone || ''), 18);
  const customerEmail = sanitizeText(String(body.customerEmail || ''), 120);
  const rawNotes = sanitizeText(String(body.notes || ''), 300);

  if (customerName.length < 2) {
    res.status(400).json({ error: 'Please enter your full name.' });
    return;
  }
  if (!ENQUIRY_PHONE_REGEX.test(customerPhone) || customerPhone.replace(/\D/g, '').length < 10) {
    res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    return;
  }
  if (!customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address for booking confirmation.' });
    return;
  }
  if (pickupLocation.length < 2) {
    res.status(400).json({ error: 'Please select a valid pickup location.' });
    return;
  }

  const vehicles = await fetchPublishedVehiclesFromFirestore(firebaseConfig);
  const vehicle = vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) {
    res.status(404).json({ error: 'Selected vehicle was not found. Please search again.' });
    return;
  }

  const estimate = calculateRentalEstimate(pickupDateTime, dropoffDateTime, vehicle, rentPackage);
  if (!estimate.valid) {
    res.status(400).json({ error: estimate.errorMessage || 'Invalid pick-up or drop-off dates.' });
    return;
  }

  const activeSlots = await fetchActiveBookingSlotsFromFirestore(firebaseConfig);
  const dateAvail = evaluateDateRangeVehicleAvailability(
    vehicle,
    activeSlots,
    pickupDateTime,
    dropoffDateTime,
  );
  if (!dateAvail.isAvailableForDates || dateAvail.remainingUnits <= 0) {
    res.status(409).json({
      error:
        dateAvail.dateConflictMessage ||
        `${vehicle.make} ${vehicle.model} is already booked for your selected dates.`,
    });
    return;
  }

  const breakdown = computeAuthoritativeFeeBreakdown(estimate.estimatedTotal);
  const referenceCode = generateReferenceCode();
  const docId = generateSafeDocId('enq');
  const vehicleLabel = `${vehicle.make} ${vehicle.model}`;
  const packageMetaNote = `Package: ${RENT_PACKAGE_META[rentPackage].label} (${estimate.packageSummary}, ${estimate.includedKm} km) | Seater: ${
    seater === 'all' ? 'Any' : `${seater} Seater`
  }`;
  const combinedNotes = rawNotes ? `${packageMetaNote} | ${rawNotes}` : packageMetaNote;

  const saveResult = await createEnquiryInFirestore(firebaseConfig, {
    docId,
    referenceCode,
    customerName,
    customerPhone,
    customerEmail,
    pickupLocation,
    pickupDateTime,
    dropoffDateTime,
    vehicleId: vehicle.id,
    vehiclePreference: sanitizeText(vehicleLabel, 100),
    estimatedHours: Math.max(24, Math.min(2160, estimate.totalHours)),
    estimatedTotal: estimate.estimatedTotal,
    includedKm: Math.max(300, Math.min(100000, estimate.includedKm)),
    notes: sanitizeText(combinedNotes, 500),
    status: 'new',
    source: 'web',
    paymentStatus: 'unpaid',
    rentAmount: breakdown.rentAmount,
    platformFeeAmount: breakdown.platformFeeAmount,
  });

  if (!saveResult.ok) {
    res.status(502).json({
      error: 'Could not save your enquiry right now. Please try again or call 95976 83160 directly.',
    });
    return;
  }

  void sendBookingConfirmationEmail({
    dedupeKey: `enquiry:${docId}`,
    referenceCode,
    paymentStatus: 'PENDING',
    customerName,
    customerPhone,
    customerEmail,
    vehicleLabel,
    packageSummary: estimate.packageSummary,
    pickupLocation,
    pickupDateTime,
    dropoffDateTime,
    includedKm: estimate.includedKm,
    rentAmount: breakdown.rentAmount,
    platformFeeAmount: breakdown.platformFeeAmount,
  }).catch(() => {});

  res.status(201).json({
    referenceCode,
    vehicleLabel,
    packageSummary: estimate.packageSummary,
    rentAmount: breakdown.rentAmount,
    platformFeeAmount: breakdown.platformFeeAmount,
    includedKm: estimate.includedKm,
  });
});

// --- Razorpay Booking Payments (Customer pays platform fee; 100% rent credits to manager) ---
app.get('/api/payments/config', (_req: Request, res: Response) => {
  res.json(getRazorpayPublicConfig());
});

app.post('/api/payments/create-order', async (req: Request, res: Response) => {
  const config = getRazorpayPublicConfig();
  if (!config.configured || !config.keyId) {
    res.status(503).json({
      error:
        'Razorpay live/test keys are not configured yet. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Settings > Secrets, or submit a booking enquiry now.',
    });
    return;
  }

  const body = (req.body || {}) as Record<string, unknown>;
  const vehicleId = sanitizeText(String(body.vehicleId || ''), 128);
  const rawPackage = String(body.rentPackage || 'daily').toLowerCase();
  const rentPackage: RentPackage =
    rawPackage === 'hourly' || rawPackage === 'weekly' || rawPackage === 'monthly'
      ? rawPackage
      : 'daily';
  const rawSeater = String(body.seater || 'all');
  const seater: SeaterFilter = rawSeater === '5' || rawSeater === '7' ? rawSeater : 'all';
  const pickupLocation = sanitizeText(String(body.pickupLocation || ''), 140);
  const pickupDateTime = sanitizeText(String(body.pickupDateTime || ''), 40);
  const dropoffDateTime = sanitizeText(String(body.dropoffDateTime || ''), 40);
  const customerName = sanitizeText(String(body.customerName || ''), 100);
  const customerPhone = sanitizeText(String(body.customerPhone || ''), 18);
  const customerEmail = sanitizeText(String(body.customerEmail || ''), 120);
  const rawNotes = sanitizeText(String(body.notes || ''), 300);

  if (customerName.length < 2) {
    res.status(400).json({ error: 'Please enter your full name before proceeding to payment.' });
    return;
  }
  if (!ENQUIRY_PHONE_REGEX.test(customerPhone) || customerPhone.replace(/\D/g, '').length < 10) {
    res.status(400).json({ error: 'Please enter a valid 10-digit mobile number.' });
    return;
  }
  if (!customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    res.status(400).json({ error: 'Please enter a valid email address for booking confirmation.' });
    return;
  }
  if (pickupLocation.length < 2) {
    res.status(400).json({ error: 'Please select a valid pickup location.' });
    return;
  }

  const vehicles = await fetchPublishedVehiclesFromFirestore(firebaseConfig);
  const vehicle = vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) {
    res.status(404).json({ error: 'Selected vehicle is no longer available. Please search again.' });
    return;
  }

  const availability = evaluateVehicleAvailability(vehicle, pickupDateTime);
  if (!availability.canPayOnlineNow) {
    res.status(409).json({
      error: availability.detailText,
    });
    return;
  }

  const estimate = calculateRentalEstimate(pickupDateTime, dropoffDateTime, vehicle, rentPackage);
  if (!estimate.valid) {
    res.status(400).json({ error: estimate.errorMessage || 'Invalid pick-up or drop-off dates.' });
    return;
  }

  const activeSlots = await fetchActiveBookingSlotsFromFirestore(firebaseConfig);
  const dateAvail = evaluateDateRangeVehicleAvailability(
    vehicle,
    activeSlots,
    pickupDateTime,
    dropoffDateTime,
  );
  if (!dateAvail.isAvailableForDates || dateAvail.remainingUnits <= 0) {
    res.status(409).json({
      error:
        dateAvail.dateConflictMessage ||
        `${vehicle.make} ${vehicle.model} is already booked for your selected dates.`,
    });
    return;
  }

  const breakdown = computeAuthoritativeFeeBreakdown(estimate.estimatedTotal);
  const referenceCode = generateReferenceCode();
  const vehicleLabel = `${vehicle.make} ${vehicle.model}`;
  const packageMetaNote = `Package: ${RENT_PACKAGE_META[rentPackage].label} (${estimate.packageSummary}, ${estimate.includedKm} km) | Seater: ${
    seater === 'all' ? 'Any' : `${seater} Seater`
  }`;
  const combinedNotes = rawNotes ? `${packageMetaNote} | ${rawNotes}` : packageMetaNote;

  try {
    const rzpOrder = await createRazorpayGatewayOrder({
      amountInRupees: breakdown.totalPayable,
      receipt: referenceCode,
      notes: {
        referenceCode,
        vehicle: vehicleLabel.slice(0, 100),
        rentAmount: String(breakdown.rentAmount),
        platformFeeAmount: String(breakdown.platformFeeAmount),
        customerName: customerName.slice(0, 100),
        customerPhone,
        customerEmail: customerEmail.slice(0, 120),
        pickupLocation: pickupLocation.slice(0, 140),
        pickupDateTime,
        dropoffDateTime,
        estimatedHours: String(Math.max(24, estimate.totalHours)),
        includedKm: String(Math.max(300, estimate.includedKm)),
        packageSummary: estimate.packageSummary.slice(0, 120),
      },
    });

    const docId = buildRazorpayBookingDocId(rzpOrder.id);

    savePendingOrder({
      orderId: rzpOrder.id,
      referenceCode,
      docId,
      vehicleId: vehicle.id,
      vehicleLabel,
      rentPackage,
      packageSummary: estimate.packageSummary,
      seater,
      pickupLocation,
      pickupDateTime,
      dropoffDateTime,
      customerName,
      customerPhone,
      customerEmail,
      notes: sanitizeText(combinedNotes, 500),
      estimatedHours: Math.max(24, estimate.totalHours),
      includedKm: Math.max(300, estimate.includedKm),
      rentAmount: breakdown.rentAmount,
      platformFeeAmount: breakdown.platformFeeAmount,
      totalPayable: breakdown.totalPayable,
      createdAtMs: Date.now(),
    });

    res.status(201).json({
      keyId: config.keyId,
      mode: config.mode,
      orderId: rzpOrder.id,
      amountPaise: rzpOrder.amount,
      currency: rzpOrder.currency,
      referenceCode,
      vehicleLabel,
      packageSummary: estimate.packageSummary,
      includedKm: estimate.includedKm,
      breakdown,
    });
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to connect to Razorpay right now. Please try again.',
    });
  }
});

app.post('/api/payments/verify', async (req: Request, res: Response) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = (req.body || {}) as {
    razorpay_order_id?: string;
    razorpay_payment_id?: string;
    razorpay_signature?: string;
  };

  if (
    typeof razorpay_order_id !== 'string' ||
    typeof razorpay_payment_id !== 'string' ||
    typeof razorpay_signature !== 'string'
  ) {
    res.status(400).json({ error: 'Incomplete payment verification payload.' });
    return;
  }

  const pending = peekPendingOrder(razorpay_order_id);
  if (!pending) {
    res.status(400).json({ error: 'Payment session expired or already processed.' });
    return;
  }

  const validSig = verifyRazorpayPaymentSignature(
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
  );
  if (!validSig) {
    res.status(400).json({ error: 'Razorpay payment signature verification failed.' });
    return;
  }

  const order = consumePendingOrder(razorpay_order_id)!;
  const saveResult = await createEnquiryInFirestore(firebaseConfig, {
    docId: order.docId,
    referenceCode: order.referenceCode,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerEmail: order.customerEmail,
    pickupLocation: order.pickupLocation,
    pickupDateTime: order.pickupDateTime,
    dropoffDateTime: order.dropoffDateTime,
    vehicleId: order.vehicleId,
    vehiclePreference: order.vehicleLabel,
    estimatedHours: order.estimatedHours,
    estimatedTotal: order.rentAmount,
    includedKm: order.includedKm,
    notes: order.notes,
    status: 'confirmed',
    source: 'web',
    paymentStatus: 'paid',
    rentAmount: order.rentAmount,
    platformFeeAmount: order.platformFeeAmount,
    totalPaidAmount: order.totalPayable,
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
  });

  if (!saveResult.ok && !/ALREADY_EXISTS|409/i.test(saveResult.error || '')) {
    res.status(500).json({
      error: `Payment ${razorpay_payment_id} was received, but saving the booking record failed. Please share Payment ID ${razorpay_payment_id} with Vijay at 95976 83160.`,
      paymentId: razorpay_payment_id,
      referenceCode: order.referenceCode,
    });
    return;
  }

  void sendBookingConfirmationEmail({
    dedupeKey: `order:${razorpay_order_id}`,
    referenceCode: order.referenceCode,
    paymentStatus: 'PAID',
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    customerEmail: order.customerEmail,
    vehicleLabel: order.vehicleLabel,
    packageSummary: order.packageSummary,
    pickupLocation: order.pickupLocation,
    pickupDateTime: order.pickupDateTime,
    dropoffDateTime: order.dropoffDateTime,
    includedKm: order.includedKm,
    rentAmount: order.rentAmount,
    platformFeeAmount: order.platformFeeAmount,
    totalPaidAmount: order.totalPayable,
    razorpayPaymentId: razorpay_payment_id,
  }).catch(() => {});

  res.json({
    verified: true,
    referenceCode: order.referenceCode,
    vehicleLabel: order.vehicleLabel,
    packageSummary: order.packageSummary,
    includedKm: order.includedKm,
    rentAmount: order.rentAmount,
    platformFeeAmount: order.platformFeeAmount,
    totalPaidAmount: order.totalPayable,
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
  });
});

// Admin-only direct Razorpay settlement check
app.post(
  '/api/admin/verify-razorpay-payment',
  requireFirebaseAuth,
  async (req: AuthedRequest, res: Response) => {
    const allowed = await isAuthorizedAdmin(req.authUser!, req.authIdToken || '');
    if (!allowed) {
      res.status(403).json({ error: 'Authorized admin access required.' });
      return;
    }

    const { paymentId } = (req.body || {}) as { paymentId?: string };
    if (typeof paymentId !== 'string' || !paymentId.trim()) {
      res.status(400).json({ error: 'Payment ID is required.' });
      return;
    }

    try {
      const details = await fetchRazorpayPaymentDetails(paymentId.trim());
      res.json(details);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to verify payment with Razorpay.',
      });
    }
  },
);

// --- Floating AI Car-Availability & Auto-Enquiry Bot ---
const AI_SUPPORT_PHONES = '95976 83160 / 98424 07150';

async function handleAiChatRequest(req: Request, res: Response) {
  const clientKey = req.ip || 'unknown';
  if (!checkAiChatRateLimit(clientKey)) {
    res.status(429).json({
      error: `Too many chat requests right now. Please wait a minute or call Vijay at ${AI_SUPPORT_PHONES}.`,
    });
    return;
  }

  const body = (req.body || {}) as {
    messages?: unknown;
    currentLocalDateTime?: unknown;
  };

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    res.status(400).json({ error: 'Please enter a message to ask GUNA AI.' });
    return;
  }

  const normalizedMessages: AiChatTurn[] = body.messages
    .filter(
      (m): m is { role: string; text: string } =>
        Boolean(m) &&
        typeof m === 'object' &&
        typeof (m as { text?: unknown }).text === 'string' &&
        (m as { text: string }).text.trim().length > 0,
    )
    .slice(-12)
    .map((m) => ({
      role: m.role === 'model' ? 'model' : 'user',
      text: m.text.trim().slice(0, 1000),
    }));

  if (normalizedMessages.length === 0) {
    res.status(400).json({ error: 'Message cannot be empty.' });
    return;
  }

  try {
    const result = await runCarAvailabilityAssistant({
      firebaseConfig,
      messages: normalizedMessages,
      currentLocalDateTime:
        typeof body.currentLocalDateTime === 'string' ? body.currentLocalDateTime : undefined,
    });
    res.json(result);
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : '';
    const isKeyErr = /API_KEY_INVALID|PERMISSION_DENIED|GEMINI_API_KEY/i.test(rawMsg);
    const isQuotaErr = /RESOURCE_EXHAUSTED|429/i.test(rawMsg);
    res.status(isQuotaErr ? 429 : 502).json({
      error: isKeyErr
        ? `AI assistant API key needs attention on the server. You can still search cars above or call Vijay at ${AI_SUPPORT_PHONES}.`
        : isQuotaErr
          ? `GUNA AI is busy right now. Please wait a moment or call Vijay at ${AI_SUPPORT_PHONES}.`
          : `GUNA AI could not reply right now. Please try again or call ${AI_SUPPORT_PHONES}.`,
    });
  }
}

app.post('/api/chat', handleAiChatRequest);
app.post('/api/ai/car-assistant', handleAiChatRequest);

async function startServer() {
  const apiOnly = process.env.API_ONLY === 'true';
  const frontendDir = path.resolve(__dirname, '..', 'frontend');
  const frontendIndex = path.join(frontendDir, 'index.html');
  const frontendDistDir = path.join(frontendDir, 'dist');
  const frontendDistIndex = path.join(frontendDistDir, 'index.html');

  if (!apiOnly && !IS_PROD && fs.existsSync(frontendIndex)) {
    const vitePkg = 'vite';
    const { createServer: createViteServer } = (await import(vitePkg)) as {
      createServer: (opts: Record<string, unknown>) => Promise<{ middlewares: express.RequestHandler }>;
    };
    const vite = await createViteServer({
      configFile: path.join(frontendDir, 'vite.config.ts'),
      root: frontendDir,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (!apiOnly && fs.existsSync(frontendDistIndex)) {
    app.use(express.static(frontendDistDir));
    app.get('*', (_req, res) => {
      res.sendFile(frontendDistIndex);
    });
  } else {
    app.get('/', (_req, res) => {
      res.json({
        status: 'ok',
        service: 'guna-backend',
        mode: 'api-only',
        health: '/api/health',
      });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GUNA backend server running at http://0.0.0.0:${PORT}`);
  });
}

void startServer();
