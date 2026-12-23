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
  sendAdminBookingAlertEmail,
  sendBookingStatusUpdateEmail,
  sendCustomerSignInAlertEmail,
  sendPasswordResetOtpEmail,
  verifyPasswordResetOtp,
} from './src/smtp.ts';
import {
  sendAdminBookingWhatsAppAlert,
  sendCustomerBookingWhatsAppTemplate,
} from './src/whatsapp.ts';
import {
  createEnquiryInFirestore,
  fetchActiveBookingSlotsFromFirestore,
  fetchCustomerEnquiriesByEmail,
  fetchPublishedVehiclesFromFirestore,
} from './src/firestoreRest.ts';
import {
  isCloudinaryConfigured,
  uploadCarPhotoToCloudinary,
} from './src/cloudinary.ts';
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
    payments: 'pay_at_pickup',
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

// Lightweight public non-PII booked date ranges & single-vehicle overlap check
// Strictly exposes NO customer names, phones, or emails.
app.get('/api/availability', async (req: Request, res: Response) => {
  const vehicleId = sanitizeText(String(req.query.vehicleId || ''), 120);
  const pickup = sanitizeText(String(req.query.pickup || req.query.pickupDateTime || ''), 40);
  const dropoff = sanitizeText(String(req.query.dropoff || req.query.dropoffDateTime || ''), 40);

  try {
    const activeSlots = await fetchActiveBookingSlotsFromFirestore(firebaseConfig);
    const filteredSlots = vehicleId
      ? activeSlots.filter((s) => s.vehicleId === vehicleId)
      : activeSlots;

    const bookedRanges = filteredSlots.map((slot) => ({
      vehicleId: slot.vehicleId,
      pickupDateTime: slot.pickupDateTime,
      dropoffDateTime: slot.dropoffDateTime,
    }));

    if (
      vehicleId &&
      pickup &&
      dropoff &&
      !Number.isNaN(Date.parse(pickup)) &&
      !Number.isNaN(Date.parse(dropoff))
    ) {
      const vehicles = await fetchPublishedVehiclesFromFirestore(firebaseConfig);
      const vehicle = vehicles.find((v) => v.id === vehicleId);
      if (vehicle) {
        const dateAvail = evaluateDateRangeVehicleAvailability(
          vehicle,
          activeSlots,
          pickup,
          dropoff,
        );
        res.json({
          vehicleId,
          bookedRanges,
          totalUnits: dateAvail.totalUnits,
          bookedUnits: dateAvail.bookedUnits,
          remainingUnits: dateAvail.remainingUnits,
          isAvailable: dateAvail.isAvailableForDates,
        });
        return;
      }
    }

    res.json({
      vehicleId: vehicleId || null,
      bookedRanges,
    });
  } catch {
    res.status(502).json({ error: 'Unable to check availability right now.' });
  }
});

// Admin-protected endpoint to email the customer when a booking is Confirmed or Cancelled
app.post(
  '/api/admin/enquiries/:id/status-email',
  requireFirebaseAuth,
  async (req: AuthedRequest, res: Response) => {
    const user = req.authUser;
    const idToken = req.authIdToken;
    if (!user || !idToken || !(await isAuthorizedAdmin(user, idToken))) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }

    const enquiryId = sanitizeText(String(req.params.id || ''), 120);
    const body = (req.body || {}) as {
      status?: unknown;
      referenceCode?: unknown;
      customerName?: unknown;
      customerEmail?: unknown;
      vehicleLabel?: unknown;
      pickupDateTime?: unknown;
      dropoffDateTime?: unknown;
      pickupLocation?: unknown;
      rentAmount?: unknown;
    };

    const status = body.status === 'confirmed' || body.status === 'cancelled' ? body.status : null;
    if (!enquiryId || !status) {
      res.status(400).json({ error: 'Valid enquiry id and status (confirmed or cancelled) required.' });
      return;
    }

    const referenceCode = sanitizeText(String(body.referenceCode || ''), 40);
    const customerName = sanitizeText(String(body.customerName || 'Customer'), 100);
    const customerEmail = sanitizeText(String(body.customerEmail || ''), 120);
    const vehicleLabel = sanitizeText(String(body.vehicleLabel || 'Self-Drive Vehicle'), 100);
    const pickupDateTime = sanitizeText(String(body.pickupDateTime || ''), 40);
    const dropoffDateTime = sanitizeText(String(body.dropoffDateTime || ''), 40);
    const pickupLocation = sanitizeText(String(body.pickupLocation || ''), 160);
    const rentAmount = Math.max(0, Math.round(Number(body.rentAmount) || 0));

    if (!customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
      res.json({ ok: true, emailed: false, reason: 'missing_customer_email' });
      return;
    }

    const result = await sendBookingStatusUpdateEmail({
      dedupeKey: `admin-status:${enquiryId}:${status}`,
      referenceCode,
      status,
      customerName,
      customerEmail,
      vehicleLabel,
      pickupDateTime,
      dropoffDateTime,
      pickupLocation,
      rentAmount,
    });

    res.json({
      ok: true,
      emailed: result.sent,
      reason: result.reason,
    });
  },
);

interface OfferBannerConfig {
  enabled: boolean;
  message: string;
  ctaLabel: string;
  updatedAt: string;
}

const DEFAULT_OFFER_BANNER: OfferBannerConfig = {
  enabled: true,
  message:
    '🎉 New Year & Pongal Self-Drive Bookings Open — Flat 10% OFF on 4+ Days! Book with Pay at Pickup.',
  ctaLabel: 'Book Now →',
  updatedAt: '',
};

const offerBannerFilePath = path.join(uploadsDir, 'offer-banner.json');

function readOfferBannerConfig(): OfferBannerConfig {
  try {
    if (!fs.existsSync(offerBannerFilePath)) {
      return { ...DEFAULT_OFFER_BANNER };
    }
    const raw = fs.readFileSync(offerBannerFilePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<OfferBannerConfig>;
    const message = sanitizeText(String(parsed.message ?? ''), 220);
    const ctaLabel = sanitizeText(String(parsed.ctaLabel ?? ''), 32);
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_OFFER_BANNER.enabled,
      message: message || DEFAULT_OFFER_BANNER.message,
      ctaLabel: ctaLabel || DEFAULT_OFFER_BANNER.ctaLabel,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return { ...DEFAULT_OFFER_BANNER };
  }
}

function writeOfferBannerConfig(next: OfferBannerConfig): void {
  fs.mkdirSync(uploadsDir, { recursive: true });
  const tempPath = `${offerBannerFilePath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tempPath, offerBannerFilePath);
}

app.get('/api/offer-banner', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(readOfferBannerConfig());
});

app.put(
  '/api/admin/offer-banner',
  requireFirebaseAuth,
  async (req: AuthedRequest, res: Response) => {
    const user = req.authUser;
    const idToken = req.authIdToken;
    if (!user || !idToken || !(await isAuthorizedAdmin(user, idToken))) {
      res.status(403).json({ error: 'Admin access required.' });
      return;
    }

    const body = (req.body || {}) as {
      enabled?: unknown;
      message?: unknown;
      ctaLabel?: unknown;
    };

    const enabled = typeof body.enabled === 'boolean' ? body.enabled : DEFAULT_OFFER_BANNER.enabled;
    const rawMessage = sanitizeText(String(body.message ?? ''), 220);
    const message = rawMessage || DEFAULT_OFFER_BANNER.message;
    const ctaLabel =
      sanitizeText(String(body.ctaLabel ?? ''), 32) || DEFAULT_OFFER_BANNER.ctaLabel;

    const nextConfig: OfferBannerConfig = {
      enabled,
      message,
      ctaLabel,
      updatedAt: new Date().toISOString(),
    };

    try {
      writeOfferBannerConfig(nextConfig);
      res.json({ ok: true, banner: nextConfig });
    } catch {
      res.status(500).json({ error: 'Could not save offer banner configuration.' });
    }
  },
);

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
  if (rawPackage === 'hourly') {
    res.status(400).json({
      error:
        'The Hourly package has been replaced by Half Day (12 hrs • 100 km). Please select Half Day and try again.',
    });
    return;
  }
  const rentPackage: RentPackage =
    rawPackage === 'half_day' || rawPackage === 'weekly' || rawPackage === 'monthly'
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

  const referenceCode = generateReferenceCode();
  const docId = generateSafeDocId('enq');
  const vehicleLabel = `${vehicle.make} ${vehicle.model}`;
  const packageMetaNote = `Payment Method: Pay at Pickup | Package: ${RENT_PACKAGE_META[rentPackage].label} (${estimate.packageSummary}, ${estimate.includedKm} km) | Seater: ${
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
    rentAmount: estimate.estimatedTotal,
  });

  if (!saveResult.ok) {
    res.status(502).json({
      error: 'Could not save your booking right now. Please try again or call 95976 83160 directly.',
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
    rentAmount: estimate.estimatedTotal,
  }).catch(() => {});

  void sendAdminBookingAlertEmail({
    dedupeKey: `admin-alert:${docId}`,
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
    rentAmount: estimate.estimatedTotal,
    notes: rawNotes || undefined,
    source: 'web',
  }).catch(() => {});

  void sendAdminBookingWhatsAppAlert({
    referenceCode,
    customerName,
    customerPhone,
    customerEmail,
    vehicleLabel,
    packageSummary: estimate.packageSummary,
    includedKm: estimate.includedKm,
    pickupLocation,
    pickupDateTime,
    dropoffDateTime,
    rentAmount: estimate.estimatedTotal,
    notes: rawNotes || undefined,
    source: 'web',
  }).catch(() => {});

  void sendCustomerBookingWhatsAppTemplate({
    referenceCode,
    customerName,
    customerPhone,
    customerEmail,
    vehicleLabel,
    packageSummary: estimate.packageSummary,
    includedKm: estimate.includedKm,
    pickupLocation,
    pickupDateTime,
    dropoffDateTime,
    rentAmount: estimate.estimatedTotal,
    notes: rawNotes || undefined,
    source: 'web',
  }).catch(() => {});

  res.status(201).json({
    referenceCode,
    vehicleLabel,
    packageSummary: estimate.packageSummary,
    rentAmount: estimate.estimatedTotal,
    includedKm: estimate.includedKm,
    paymentMethod: 'pay_at_pickup',
    paymentStatus: 'unpaid',
  });
});

// Authenticated customer bookings endpoint (scoped strictly to verified Firebase ID token email)
app.get('/api/my-bookings', async (req: Request, res: Response) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in to view your bookings.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const user = await verifyFirebaseIdToken(token);
  if (!user || !user.email) {
    res.status(401).json({ error: 'Your sign-in session expired. Please sign in again.' });
    return;
  }

  try {
    const result = await fetchCustomerEnquiriesByEmail(firebaseConfig, user.email);
    res.json({
      configured: result.configured,
      bookings: result.bookings,
    });
  } catch (err) {
    console.warn(
      '[my-bookings] Failed to fetch customer bookings:',
      err instanceof Error ? err.message : 'Unknown error',
    );
    res.status(502).json({ error: 'Unable to load bookings right now.' });
  }
});

// Active customer Sign-In / Sign-Up email alert (non-blocking, verified via Firebase ID token)
app.post('/api/auth/signin-alert', async (req: Request, res: Response) => {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing Authorization bearer token.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const user = await verifyFirebaseIdToken(token);
  if (!user || !user.email) {
    res.status(401).json({ error: 'Invalid authentication session.' });
    return;
  }

  const body = (req.body || {}) as {
    signInMethod?: unknown;
    displayName?: unknown;
    phoneNumber?: unknown;
  };
  const signInMethod: 'Google' | 'Email' =
    body.signInMethod === 'Google' ? 'Google' : 'Email';
  const safeName =
    typeof body.displayName === 'string' ? sanitizeText(body.displayName, 100) : '';
  const safePhone =
    typeof body.phoneNumber === 'string' ? sanitizeText(body.phoneNumber, 24) : '';

  void sendCustomerSignInAlertEmail({
    uid: user.uid,
    email: user.email,
    name: safeName || undefined,
    phone: safePhone || undefined,
    signInMethod,
    signedInAtIso: new Date().toISOString(),
  }).catch(() => {});

  res.status(202).json({ ok: true });
});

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

// Never fall through unmatched /api/* routes into Vite dev proxy or SPA HTML fallback
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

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
