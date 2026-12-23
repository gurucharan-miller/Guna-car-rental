import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

export const DEFAULT_SMTP_EMAIL = 'surulivijayakumar@gmail.com';
export const AUTHORIZED_RESET_EMAILS = new Set([
  'surulivijayakumar@gmail.com',
  'charanmguru504@gmail.com',
  'gunaselfdrive@gmail.com',
]);

export function getAuthorizedAdminEmails(): Set<string> {
  const combined = new Set(AUTHORIZED_RESET_EMAILS);
  const envList = String(process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
  for (const email of envList) {
    combined.add(email);
  }
  return combined;
}

export function isAuthorizedAdminEmail(email: string): boolean {
  return getAuthorizedAdminEmails().has(email.trim().toLowerCase());
}

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OTP_MAX_VERIFY_ATTEMPTS = 5;
const SEND_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const SEND_RATE_MAX = 3;

interface PendingResetRecord {
  salt: string;
  otpHash: string;
  expiresAt: number;
  failedAttempts: number;
}

const pendingResets = new Map<string, PendingResetRecord>();
const sendRateStore = new Map<string, number[]>();

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function getSmtpCredentials(): { smtpUser: string; smtpPass: string } {
  const rawUser = (process.env.SMTP_USER || '').trim().toLowerCase();
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawUser);
  let smtpUser = isValidEmail ? rawUser : DEFAULT_SMTP_EMAIL;
  if (smtpUser === 'surulivijakumar@gmail.com') {
    smtpUser = DEFAULT_SMTP_EMAIL;
  }
  // Google displays 16-character App Passwords with spaces ("xxxx xxxx xxxx xxxx")
  const smtpPass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');
  return { smtpUser, smtpPass };
}

export function isSmtpConfigured(): boolean {
  const { smtpPass } = getSmtpCredentials();
  return Boolean(smtpPass && smtpPass !== 'YOUR_GMAIL_16_CHAR_APP_PASSWORD');
}

export function checkResetSendRateLimit(email: string): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const key = normalizeEmail(email);
  const now = Date.now();
  const recent = (sendRateStore.get(key) || []).filter((ts) => now - ts < SEND_RATE_WINDOW_MS);
  sendRateStore.set(key, recent);

  if (recent.length >= SEND_RATE_MAX) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((SEND_RATE_WINDOW_MS - (now - oldest)) / 1000));
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordResetSend(email: string): void {
  const key = normalizeEmail(email);
  const now = Date.now();
  const recent = (sendRateStore.get(key) || []).filter((ts) => now - ts < SEND_RATE_WINDOW_MS);
  recent.push(now);
  sendRateStore.set(key, recent);
}

/** Generates a cryptographically secure 6-digit OTP and stores only its salted scrypt hash. */
export function issuePasswordResetOtp(email: string): string {
  const key = normalizeEmail(email);
  const otp = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString('hex');
  const otpHash = crypto.scryptSync(otp, salt, 32).toString('hex');

  pendingResets.set(key, {
    salt,
    otpHash,
    expiresAt: Date.now() + OTP_TTL_MS,
    failedAttempts: 0,
  });

  return otp;
}

/** Verifies the 6-digit email OTP in constant time and invalidates it on success or too many failures. */
export function verifyPasswordResetOtp(
  email: string,
  rawOtp: string,
): { valid: boolean; reason?: string } {
  const key = normalizeEmail(email);
  const record = pendingResets.get(key);

  if (!record) {
    return { valid: false, reason: 'No active reset code found. Please request a new code.' };
  }

  if (Date.now() > record.expiresAt) {
    pendingResets.delete(key);
    return { valid: false, reason: 'This reset code has expired. Please request a new code.' };
  }

  if (record.failedAttempts >= OTP_MAX_VERIFY_ATTEMPTS) {
    pendingResets.delete(key);
    return {
      valid: false,
      reason: 'Too many invalid code attempts. Please request a new reset code.',
    };
  }

  const normalizedOtp = rawOtp.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalizedOtp)) {
    record.failedAttempts += 1;
    return { valid: false, reason: 'Please enter the 6-digit numeric code sent to your Gmail.' };
  }

  const derived = crypto.scryptSync(normalizedOtp, record.salt, 32);
  const expected = Buffer.from(record.otpHash, 'hex');
  const match =
    derived.length === expected.length && crypto.timingSafeEqual(derived, expected);

  if (!match) {
    record.failedAttempts += 1;
    const remaining = Math.max(0, OTP_MAX_VERIFY_ATTEMPTS - record.failedAttempts);
    if (remaining === 0) {
      pendingResets.delete(key);
      return {
        valid: false,
        reason: 'Too many invalid attempts. Please request a new reset code.',
      };
    }
    return {
      valid: false,
      reason: `Invalid verification code. ${remaining} attempt(s) remaining.`,
    };
  }

  // Single-use: consume OTP immediately
  pendingResets.delete(key);
  return { valid: true };
}

/** Sends the branded GUNA Rent A Car password reset verification email via Gmail SMTP. */
export async function sendPasswordResetOtpEmail(toEmail: string, otp: string): Promise<void> {
  const { smtpUser, smtpPass } = getSmtpCredentials();

  if (!smtpPass || smtpPass === 'YOUR_GMAIL_16_CHAR_APP_PASSWORD') {
    throw new Error(
      'Gmail SMTP is not configured yet. Add your 16-character Gmail App Password as SMTP_PASS in Secrets.',
    );
  }

  const transporter = nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  const html = `
    <div style="background:#121212;color:#ffffff;font-family:Arial,Helvetica,sans-serif;padding:32px 20px;">
      <div style="max-width:480px;margin:0 auto;background:#1a1a1a;border:1px solid #2e2e2e;border-radius:16px;padding:28px;">
        <p style="margin:0 0 6px;color:#E8761A;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;">
          GUNA Rent A Car · Admin Security
        </p>
        <h1 style="margin:0 0 12px;font-size:22px;color:#ffffff;">
          Password Reset Verification Code
        </h1>
        <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#cbd5e1;">
          Use the 6-digit verification code below to authorize a password reset for your private GUNA admin account. This code expires in <strong>10 minutes</strong>.
        </p>
        <div style="background:#111111;border:1px solid #E8761A;border-radius:12px;padding:18px;text-align:center;margin-bottom:22px;">
          <span style="font-family:monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#FACC15;">
            ${otp}
          </span>
        </div>
        <p style="margin:0;font-size:12px;line-height:1.6;color:#94a3b8;">
          If you did not request this password reset, you can safely ignore this email—no changes have been made to your account.
        </p>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"GUNA Rent A Car Security" <${smtpUser}>`,
    to: toEmail,
    subject: `${otp} is your GUNA Admin password reset code`,
    text: `Your GUNA Rent A Car admin password reset verification code is: ${otp}\n\nThis code expires in 10 minutes. If you did not request this reset, ignore this email.`,
    html,
  });

  recordResetSend(toEmail);
}

export interface BookingConfirmationEmailPayload {
  dedupeKey: string;
  referenceCode: string;
  paymentStatus: 'PAID' | 'PENDING';
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  vehicleLabel: string;
  packageSummary?: string;
  pickupLocation: string;
  pickupDateTime: string;
  dropoffDateTime: string;
  includedKm: number;
  rentAmount: number;
  totalPaidAmount?: number;
}

const OFFICIAL_GUNA_EMAIL = 'gunaselfdrive@gmail.com';
const BOOKING_EMAIL_DEDUPE_TTL_MS = 24 * 60 * 60 * 1000;
const sentBookingEmails = new Map<string, number>();

function cleanupSentBookingEmails(now: number): void {
  if (sentBookingEmails.size <= 500) return;
  for (const [key, ts] of sentBookingEmails.entries()) {
    if (now - ts > BOOKING_EMAIL_DEDUPE_TTL_MS) {
      sentBookingEmails.delete(key);
    }
  }
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatInrAmount(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(amount || 0)));
}

function formatReadableDateTime(value: string): string {
  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) return value.replace('T', ' ');
  return new Date(parsed).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Sends a branded GUNA Rent A Car booking confirmation email via Gmail SMTP.
 * Strictly non-blocking & idempotent: swallows transport failures and skips duplicates.
 */
export async function sendBookingConfirmationEmail(
  booking: BookingConfirmationEmailPayload,
): Promise<boolean> {
  if (!isSmtpConfigured()) {
    return false;
  }

  const now = Date.now();
  cleanupSentBookingEmails(now);

  const dedupeKey = String(booking.dedupeKey || booking.referenceCode || '').trim();
  if (dedupeKey) {
    const existingTs = sentBookingEmails.get(dedupeKey);
    if (existingTs && now - existingTs < BOOKING_EMAIL_DEDUPE_TTL_MS) {
      return false;
    }
    sentBookingEmails.set(dedupeKey, now);
  }

  const customerEmailRaw = String(booking.customerEmail || '').trim().toLowerCase();
  const hasValidCustomerEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmailRaw);

  const toAddress = hasValidCustomerEmail ? customerEmailRaw : OFFICIAL_GUNA_EMAIL;
  const ccAddress = undefined;

  const isPaid = booking.paymentStatus === 'PAID';
  const safeRef = escapeHtml(booking.referenceCode);
  const safeName = escapeHtml(booking.customerName || 'Valued Customer');
  const safePhone = escapeHtml(booking.customerPhone || '');
  const safeVehicle = escapeHtml(booking.vehicleLabel);
  const safePackage = escapeHtml(booking.packageSummary || '');
  const safePickupLoc = escapeHtml(booking.pickupLocation);
  const formattedPickup = escapeHtml(formatReadableDateTime(booking.pickupDateTime));
  const formattedDropoff = escapeHtml(formatReadableDateTime(booking.dropoffDateTime));
  const safeKm = booking.includedKm.toLocaleString('en-IN');
  const formattedRent = escapeHtml(formatInrAmount(booking.rentAmount));
  const formattedTotalPaid = escapeHtml(
    formatInrAmount(booking.totalPaidAmount ?? booking.rentAmount),
  );

  const subject = isPaid
    ? `Booking Confirmed (${booking.referenceCode}) · ${booking.vehicleLabel} — GUNA Rent A Car`
    : `Booking Confirmed — Pay at Pickup (${booking.referenceCode}) · ${booking.vehicleLabel} — GUNA Rent A Car`;

  const statusBadgeBg = isPaid ? '#065f46' : '#92400e';
  const statusBadgeBorder = isPaid ? '#10b981' : '#f59e0b';
  const statusBadgeLabel = isPaid ? 'PAYMENT STATUS: PAID' : 'PAY AT PICKUP · ZERO ONLINE FEE';

  const paymentRowsHtml = isPaid
    ? `
      <tr>
        <td style="padding:8px 0;color:#cbd5e1;font-size:13px;border-bottom:1px solid #2b2520;">Base Rental Fare</td>
        <td style="padding:8px 0;color:#faf7f2;font-size:13px;font-weight:700;text-align:right;border-bottom:1px solid #2b2520;">${formattedRent}</td>
      </tr>
      <tr>
        <td style="padding:10px 0 4px;color:#ffb86c;font-size:14px;font-weight:700;">Total Paid</td>
        <td style="padding:10px 0 4px;color:#34d399;font-size:16px;font-weight:700;text-align:right;">${formattedTotalPaid}</td>
      </tr>
    `
    : `
      <tr>
        <td style="padding:8px 0;color:#cbd5e1;font-size:13px;border-bottom:1px solid #2b2520;">Base Rental Fare</td>
        <td style="padding:8px 0;color:#ffb86c;font-size:15px;font-weight:700;text-align:right;border-bottom:1px solid #2b2520;">${formattedRent}</td>
      </tr>
      <tr>
        <td style="padding:8px 0 2px;color:#cbd5e1;font-size:13px;">Balance Payable at Pickup</td>
        <td style="padding:8px 0 2px;color:#faf7f2;font-size:13px;font-weight:700;text-align:right;">${formattedRent} (Cash, UPI, or Card)</td>
      </tr>
    `;

  const html = `
    <div style="background:#0a0807;color:#faf7f2;font-family:Arial,Helvetica,sans-serif;padding:28px 16px;">
      <div style="max-width:580px;margin:0 auto;background:#14110e;border:1px solid #382a1e;border-radius:16px;overflow:hidden;">
        <div style="background:linear-gradient(135deg,#e86614 0%,#b84306 100%);padding:22px 24px;">
          <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#fff2e2;">
            GUNA Rent A Car · Tiruchirappalli
          </p>
          <h1 style="margin:6px 0 0;font-size:21px;line-height:1.3;color:#ffffff;">
            ${isPaid ? 'Booking Confirmed' : 'Booking Confirmed — Pay at Pickup'}
          </h1>
        </div>

        <div style="padding:24px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-bottom:18px;">
            <div>
              <p style="margin:0;font-size:11px;color:#a89e96;text-transform:uppercase;letter-spacing:0.8px;">Booking Reference</p>
              <p style="margin:3px 0 0;font-family:monospace;font-size:20px;font-weight:700;color:#ffb86c;">${safeRef}</p>
            </div>
            <span style="display:inline-block;padding:6px 12px;border-radius:999px;background:${statusBadgeBg};border:1px solid ${statusBadgeBorder};color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.6px;">
              ${statusBadgeLabel}
            </span>
          </div>

          <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#e7ded4;">
            Hello <strong>${safeName}</strong>${safePhone ? ` (${safePhone})` : ''}, thank you for choosing <strong>GUNA Rent A Car</strong>. Here are your trip &amp; pickup details:
          </p>

          <table style="width:100%;border-collapse:collapse;background:#1b1612;border:1px solid #2e241b;border-radius:12px;margin-bottom:18px;">
            <tr>
              <td style="padding:10px 14px;color:#a89e96;font-size:12px;border-bottom:1px solid #2b2520;width:36%;">Vehicle</td>
              <td style="padding:10px 14px;color:#faf7f2;font-size:13px;font-weight:700;border-bottom:1px solid #2b2520;">
                ${safeVehicle}${safePackage ? ` <span style="font-weight:400;color:#cbd5e1;">(${safePackage})</span>` : ''}
              </td>
            </tr>
            <tr>
              <td style="padding:10px 14px;color:#a89e96;font-size:12px;border-bottom:1px solid #2b2520;">Pickup Date &amp; Time</td>
              <td style="padding:10px 14px;color:#faf7f2;font-size:13px;font-weight:600;border-bottom:1px solid #2b2520;">${formattedPickup}</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;color:#a89e96;font-size:12px;border-bottom:1px solid #2b2520;">Return Date &amp; Time</td>
              <td style="padding:10px 14px;color:#faf7f2;font-size:13px;font-weight:600;border-bottom:1px solid #2b2520;">${formattedDropoff}</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;color:#a89e96;font-size:12px;border-bottom:1px solid #2b2520;">Hub Location</td>
              <td style="padding:10px 14px;color:#faf7f2;font-size:13px;border-bottom:1px solid #2b2520;">${safePickupLoc}</td>
            </tr>
            <tr>
              <td style="padding:10px 14px;color:#a89e96;font-size:12px;">Free Km Allowance</td>
              <td style="padding:10px 14px;color:#faf7f2;font-size:13px;">${safeKm} kms included (FASTag settled at return)</td>
            </tr>
          </table>

          <div style="background:#1b1612;border:1px solid #2e241b;border-radius:12px;padding:14px 16px;margin-bottom:18px;">
            <p style="margin:0 0 8px;font-size:12px;font-weight:700;color:#ff9d42;text-transform:uppercase;letter-spacing:0.8px;">
              Fare &amp; Security Deposit Summary
            </p>
            <table style="width:100%;border-collapse:collapse;">
              ${paymentRowsHtml}
              <tr>
                <td colspan="2" style="padding-top:10px;border-top:1px dashed #3a2e24;font-size:12px;line-height:1.55;color:#cbd5e1;">
                  <strong style="color:#faf7f2;">Offline Refundable Security Deposit (collected at pickup):</strong><br/>
                  ₹10,000 refundable cash/UPI deposit <strong>OR</strong> a Two-Wheeler with its Original RC (returned upon vehicle inspection).
                </td>
              </tr>
            </table>
          </div>

          <div style="background:#19140f;border:1px solid #e86614;border-radius:12px;padding:14px 16px;margin-bottom:18px;">
            <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#ffb86c;">
              Mandatory Pickup Checklist (Please Bring Originals)
            </p>
            <ul style="margin:0;padding-left:18px;font-size:12.5px;line-height:1.65;color:#e7ded4;">
              <li><strong>Original Driving Licence</strong> &amp; <strong>Original Aadhaar Card</strong> (both originals mandatory; foreign nationals need valid IDP + original Passport).</li>
              <li><strong>Original Ration Card</strong> OR <strong>Original Passport</strong> (either original mandatory).</li>
              <li><strong>NO Cheque Leaf Required.</strong></li>
              <li><strong>Full-to-Full Fuel Policy:</strong> Vehicle is provided with a full tank and must be returned with a full tank.</li>
            </ul>
          </div>

          <div style="border-top:1px solid #2b2520;padding-top:14px;font-size:12px;line-height:1.6;color:#a89e96;">
            <strong style="color:#faf7f2;">Need help or pickup assistance?</strong><br/>
            Call / WhatsApp: <strong style="color:#ffb86c;">95976 83160</strong> / <strong style="color:#ffb86c;">98424 07150</strong><br/>
            Email: <a href="mailto:gunaselfdrive@gmail.com" style="color:#ffb86c;">gunaselfdrive@gmail.com</a><br/>
            Hub: No. 305, Keelavayalur, Somarasampettai, Tiruchirappalli - 620102
          </div>
        </div>
      </div>
    </div>
  `;

  const text = [
    `GUNA RENT A CAR — ${isPaid ? 'BOOKING CONFIRMED' : 'BOOKING CONFIRMED (PAY AT PICKUP)'}`,
    `Reference Code: ${booking.referenceCode}`,
    `Payment Method: ${isPaid ? 'Paid' : 'Pay at Pickup (Cash, UPI, or Card)'}`,
    `Payment Status: ${booking.paymentStatus}`,
    `Customer: ${booking.customerName} (${booking.customerPhone})`,
    `Vehicle: ${booking.vehicleLabel}${booking.packageSummary ? ` (${booking.packageSummary})` : ''}`,
    `Pickup: ${formatReadableDateTime(booking.pickupDateTime)}`,
    `Return: ${formatReadableDateTime(booking.dropoffDateTime)}`,
    `Location: ${booking.pickupLocation}`,
    `Included Kms: ${booking.includedKm} kms (FASTag settled at return)`,
    isPaid
      ? `Total Paid: ${formatInrAmount(booking.totalPaidAmount ?? booking.rentAmount)}`
      : `Rental Fare: ${formatInrAmount(booking.rentAmount)} (Pay at Pickup — Cash, UPI, or Card)`,
    `Offline Refundable Deposit: Rs. 10,000 refundable deposit OR Two-Wheeler with Original RC.`,
    '',
    'MANDATORY ORIGINAL DOCUMENTS (NO CHEQUE LEAF REQUIRED):',
    '- Original Driving Licence + Original Aadhaar Card (mandatory)',
    '- Original Ration Card OR Original Passport (either mandatory)',
    '- Full-to-Full Fuel Policy (return with full tank)',
    '',
    '24/7 Support: 95976 83160 / 98424 07150 | gunaselfdrive@gmail.com',
  ].join('\n');

  try {
    const { smtpUser, smtpPass } = getSmtpCredentials();
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });

    await transporter.sendMail({
      from: `"GUNA Rent A Car" <${smtpUser}>`,
      to: toAddress,
      ...(ccAddress ? { cc: ccAddress } : {}),
      replyTo: OFFICIAL_GUNA_EMAIL,
      subject,
      text,
      html,
    });
    return true;
  } catch (err) {
    if (dedupeKey) {
      sentBookingEmails.delete(dedupeKey);
    }
    console.warn(
      '[smtp] Booking confirmation email failed (non-blocking):',
      err instanceof Error ? err.message : 'Unknown error',
    );
    return false;
  }
}

export interface AdminBookingAlertPayload extends BookingConfirmationEmailPayload {
  notes?: string;
  source?: 'web' | 'ai-bot';
}

/**
 * Sends a dedicated Admin Booking Alert email strictly to gunaselfdrive@gmail.com
 * containing all booking details including customer phone, email, package, rent, and notes.
 * Strictly non-blocking & idempotent.
 */
export async function sendAdminBookingAlertEmail(
  booking: AdminBookingAlertPayload,
): Promise<boolean> {
  if (!isSmtpConfigured()) {
    return false;
  }

  const now = Date.now();
  cleanupSentBookingEmails(now);

  const dedupeKey = String(booking.dedupeKey || `admin-alert:${booking.referenceCode}`).trim();
  if (dedupeKey) {
    const existingTs = sentBookingEmails.get(dedupeKey);
    if (existingTs && now - existingTs < BOOKING_EMAIL_DEDUPE_TTL_MS) {
      return false;
    }
    sentBookingEmails.set(dedupeKey, now);
  }

  const safeRef = escapeHtml(booking.referenceCode);
  const safeName = escapeHtml(booking.customerName);
  const safePhone = escapeHtml(booking.customerPhone);
  const safePhoneHref = encodeURIComponent(booking.customerPhone.replace(/[^\d+]/g, ''));
  const safeEmail = escapeHtml(booking.customerEmail || 'Not provided');
  const safeVehicle = escapeHtml(booking.vehicleLabel);
  const safePackage = escapeHtml(booking.packageSummary || 'Standard Package');
  const safeKm = Math.max(0, Math.round(booking.includedKm || 0)).toLocaleString('en-IN');
  const safeLocation = escapeHtml(booking.pickupLocation);
  const safePickup = escapeHtml(formatReadableDateTime(booking.pickupDateTime));
  const safeReturn = escapeHtml(formatReadableDateTime(booking.dropoffDateTime));
  const safeRent = escapeHtml(formatInrAmount(booking.rentAmount));
  const safeNotes = escapeHtml(booking.notes?.trim() || 'None');
  const safeSource = booking.source === 'ai-bot' ? 'AI Assistant' : 'Website Booking Form';

  const subject = `[NEW BOOKING] ${booking.referenceCode} — ${booking.vehicleLabel} (${booking.customerName})`;

  const html = `
    <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:0 auto;background:#0b0908;color:#faf7f2;border-radius:16px;overflow:hidden;border:1px solid #ff8a2b33;">
      <div style="padding:20px 24px;background:linear-gradient(135deg,#1d120a 0%,#0b0908 100%);border-bottom:1px solid #ff8a2b2b;">
        <p style="margin:0;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#ffb86c;font-weight:700;">GUNA Rent A Car · Admin Booking Alert</p>
        <h1 style="margin:6px 0 0;font-size:20px;color:#faf7f2;">New Booking: ${safeRef}</h1>
        <p style="margin:4px 0 0;font-size:12px;color:#a89e96;">Source: ${escapeHtml(safeSource)} · Payment: Pay at Pickup</p>
      </div>
      <div style="padding:20px 24px;">
        <table style="width:100%;border-collapse:collapse;font-size:13px;line-height:1.5;">
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;width:38%;">Booking Ref</td><td style="padding:8px 0;color:#ffb86c;font-weight:700;border-bottom:1px solid #ffffff12;font-family:monospace;">${safeRef}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Customer Name</td><td style="padding:8px 0;color:#faf7f2;font-weight:600;border-bottom:1px solid #ffffff12;">${safeName}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Phone</td><td style="padding:8px 0;border-bottom:1px solid #ffffff12;"><a href="tel:${safePhoneHref}" style="color:#ff8a2b;text-decoration:none;font-weight:600;">${safePhone}</a></td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Email</td><td style="padding:8px 0;color:#faf7f2;border-bottom:1px solid #ffffff12;">${booking.customerEmail ? `<a href="mailto:${safeEmail}" style="color:#ff8a2b;text-decoration:none;">${safeEmail}</a>` : safeEmail}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Vehicle</td><td style="padding:8px 0;color:#faf7f2;font-weight:600;border-bottom:1px solid #ffffff12;">${safeVehicle}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Package</td><td style="padding:8px 0;color:#faf7f2;border-bottom:1px solid #ffffff12;">${safePackage}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Included km</td><td style="padding:8px 0;color:#faf7f2;border-bottom:1px solid #ffffff12;">${safeKm} km</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Pickup</td><td style="padding:8px 0;color:#faf7f2;border-bottom:1px solid #ffffff12;">${safePickup}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Return</td><td style="padding:8px 0;color:#faf7f2;border-bottom:1px solid #ffffff12;">${safeReturn}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Pickup Hub</td><td style="padding:8px 0;color:#faf7f2;border-bottom:1px solid #ffffff12;">${safeLocation}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Estimated Rent</td><td style="padding:8px 0;color:#ffb86c;font-weight:700;font-size:15px;border-bottom:1px solid #ffffff12;">${safeRent} (Pay at Pickup)</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;vertical-align:top;">Notes</td><td style="padding:8px 0;color:#e7ded4;white-space:pre-wrap;">${safeNotes}</td></tr>
        </table>
      </div>
    </div>
  `;

  const text = [
    `NEW BOOKING ALERT — GUNA RENT A CAR`,
    `Booking Ref: ${booking.referenceCode}`,
    `Source: ${safeSource}`,
    `Customer: ${booking.customerName}`,
    `Phone: ${booking.customerPhone}`,
    `Email: ${booking.customerEmail || 'Not provided'}`,
    `Vehicle: ${booking.vehicleLabel}`,
    `Package: ${booking.packageSummary || 'Standard Package'}`,
    `Included km: ${safeKm} km`,
    `Pickup: ${formatReadableDateTime(booking.pickupDateTime)}`,
    `Return: ${formatReadableDateTime(booking.dropoffDateTime)}`,
    `Pickup Hub: ${booking.pickupLocation}`,
    `Estimated Rent: ${formatInrAmount(booking.rentAmount)} (Pay at Pickup)`,
    `Notes: ${booking.notes?.trim() || 'None'}`,
  ].join('\n');

  try {
    const { smtpUser, smtpPass } = getSmtpCredentials();
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
      auth: { user: smtpUser, pass: smtpPass },
    });

    await transporter.sendMail({
      from: `"GUNA Rent A Car Alerts" <${smtpUser}>`,
      to: OFFICIAL_GUNA_EMAIL,
      ...(booking.customerEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(booking.customerEmail.trim())
        ? { replyTo: booking.customerEmail.trim() }
        : {}),
      subject,
      text,
      html,
    });
    return true;
  } catch (err) {
    if (dedupeKey) {
      sentBookingEmails.delete(dedupeKey);
    }
    console.warn(
      '[smtp] Admin booking alert email failed (non-blocking):',
      err instanceof Error ? err.message : 'Unknown error',
    );
    return false;
  }
}

export interface CustomerSignInAlertPayload {
  uid: string;
  name?: string;
  email: string;
  phone?: string;
  signInMethod: 'Google' | 'Email';
  signedInAtIso?: string;
}

const SIGN_IN_ALERT_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes per UID
const sentSignInAlerts = new Map<string, number>();

function cleanupSentSignInAlerts(now: number): void {
  for (const [key, ts] of sentSignInAlerts.entries()) {
    if (now - ts >= SIGN_IN_ALERT_COOLDOWN_MS) {
      sentSignInAlerts.delete(key);
    }
  }
}

function formatIstDateTime(iso?: string): string {
  const date = iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso) : new Date();
  return `${date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })} IST`;
}

/**
 * Sends a non-blocking Customer Sign-In Alert email strictly to gunaselfdrive@gmail.com
 * with a 5-minute per-UID cooldown to prevent inbox spam.
 */
export async function sendCustomerSignInAlertEmail(
  payload: CustomerSignInAlertPayload,
): Promise<{ sent: boolean; reason?: string }> {
  if (!isSmtpConfigured()) {
    return { sent: false, reason: 'smtp_not_configured' };
  }

  const cleanUid = String(payload.uid || '').trim();
  const cleanEmail = String(payload.email || '').trim();
  if (!cleanUid || !cleanEmail) {
    return { sent: false, reason: 'invalid_payload' };
  }

  const now = Date.now();
  cleanupSentSignInAlerts(now);

  const lastSent = sentSignInAlerts.get(cleanUid);
  if (lastSent && now - lastSent < SIGN_IN_ALERT_COOLDOWN_MS) {
    return { sent: false, reason: 'cooldown' };
  }
  sentSignInAlerts.set(cleanUid, now);

  const displayName = (payload.name || '').trim() || cleanEmail.split('@')[0] || 'Customer';
  const displayPhone = (payload.phone || '').trim() || 'Not provided';
  const istTime = formatIstDateTime(payload.signedInAtIso);
  const methodLabel = payload.signInMethod === 'Google' ? 'Google' : 'Email';

  const safeName = escapeHtml(displayName);
  const safeEmail = escapeHtml(cleanEmail);
  const safePhone = escapeHtml(displayPhone);
  const safeMethod = escapeHtml(methodLabel);
  const safeTime = escapeHtml(istTime);

  const subject = `[CUSTOMER SIGN-IN] ${displayName} (${methodLabel})`;

  const html = `
    <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:560px;margin:0 auto;background:#0b0908;color:#faf7f2;border-radius:16px;overflow:hidden;border:1px solid #ff8a2b33;">
      <div style="padding:18px 24px;background:linear-gradient(135deg,#1d120a 0%,#0b0908 100%);border-bottom:1px solid #ff8a2b2b;">
        <p style="margin:0;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#ffb86c;font-weight:700;">GUNA Rent A Car · Sign-In Alert</p>
        <h1 style="margin:6px 0 0;font-size:18px;color:#faf7f2;">Customer Signed In (${safeMethod})</h1>
      </div>
      <div style="padding:20px 24px;">
        <table style="width:100%;border-collapse:collapse;font-size:13px;line-height:1.5;">
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;width:36%;">Customer Name</td><td style="padding:8px 0;color:#faf7f2;font-weight:600;border-bottom:1px solid #ffffff12;">${safeName}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Email</td><td style="padding:8px 0;border-bottom:1px solid #ffffff12;"><a href="mailto:${safeEmail}" style="color:#ff8a2b;text-decoration:none;">${safeEmail}</a></td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Phone</td><td style="padding:8px 0;color:#faf7f2;border-bottom:1px solid #ffffff12;">${safePhone}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Sign-In Method</td><td style="padding:8px 0;color:#ffb86c;font-weight:600;border-bottom:1px solid #ffffff12;">${safeMethod}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;">Date &amp; Time (IST)</td><td style="padding:8px 0;color:#e7ded4;">${safeTime}</td></tr>
        </table>
      </div>
    </div>
  `;

  const text = [
    'GUNA RENT A CAR — CUSTOMER SIGN-IN ALERT',
    `Customer Name: ${displayName}`,
    `Email: ${cleanEmail}`,
    `Phone: ${displayPhone}`,
    `Sign-In Method: ${methodLabel}`,
    `Date & Time: ${istTime}`,
  ].join('\n');

  try {
    const { smtpUser, smtpPass } = getSmtpCredentials();
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
      auth: { user: smtpUser, pass: smtpPass },
    });

    await transporter.sendMail({
      from: `"GUNA Rent A Car Alerts" <${smtpUser}>`,
      to: OFFICIAL_GUNA_EMAIL,
      subject,
      text,
      html,
    });
    return { sent: true };
  } catch (err) {
    sentSignInAlerts.delete(cleanUid);
    console.warn(
      '[smtp] Customer sign-in alert email failed (non-blocking):',
      err instanceof Error ? err.message : 'Unknown error',
    );
    return { sent: false, reason: 'smtp_error' };
  }
}

export interface BookingStatusUpdateEmailPayload {
  dedupeKey?: string;
  referenceCode: string;
  status: 'confirmed' | 'cancelled';
  customerName: string;
  customerEmail: string;
  vehicleLabel: string;
  pickupDateTime: string;
  dropoffDateTime: string;
  pickupLocation: string;
  rentAmount: number;
}

const STATUS_EMAIL_DEDUPE_TTL_MS = 60 * 1000; // 1 minute per booking+status to prevent double-click duplicates
const sentStatusUpdateEmails = new Map<string, number>();

function cleanupSentStatusUpdateEmails(now: number): void {
  for (const [key, ts] of sentStatusUpdateEmails.entries()) {
    if (now - ts >= STATUS_EMAIL_DEDUPE_TTL_MS) {
      sentStatusUpdateEmails.delete(key);
    }
  }
}

/**
 * Sends a branded HTML + plain-text booking status update email (CONFIRMED or CANCELLED)
 * to the customer whenever an admin clicks Confirm or Cancel. Non-blocking & idempotent.
 */
export async function sendBookingStatusUpdateEmail(
  payload: BookingStatusUpdateEmailPayload,
): Promise<{ sent: boolean; reason?: string }> {
  if (!isSmtpConfigured()) {
    return { sent: false, reason: 'smtp_not_configured' };
  }

  const toEmail = String(payload.customerEmail || '').trim();
  if (!toEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(toEmail)) {
    return { sent: false, reason: 'missing_customer_email' };
  }

  const now = Date.now();
  cleanupSentStatusUpdateEmails(now);

  const dedupeKey = String(
    payload.dedupeKey || `status:${payload.referenceCode}:${payload.status}`,
  ).trim();
  if (dedupeKey) {
    const prevTs = sentStatusUpdateEmails.get(dedupeKey);
    if (prevTs && now - prevTs < STATUS_EMAIL_DEDUPE_TTL_MS) {
      return { sent: false, reason: 'duplicate_suppressed' };
    }
    sentStatusUpdateEmails.set(dedupeKey, now);
  }

  const isConfirmed = payload.status === 'confirmed';
  const badgeText = isConfirmed ? 'CONFIRMED' : 'CANCELLED';
  const badgeStyle = isConfirmed
    ? 'background:#059669;color:#ffffff;'
    : 'background:#dc2626;color:#ffffff;';
  const headingText = isConfirmed
    ? 'Your self-drive booking is confirmed!'
    : 'Your booking has been cancelled';
  const introText = isConfirmed
    ? 'Great news — our manager has confirmed your vehicle reservation. Please bring your mandatory original documents at pickup and pay the rental fare directly at the hub.'
    : 'Your booking reservation has been cancelled as requested or updated by our manager. If you have any questions or would like to rebook for different dates, please call or WhatsApp us anytime.';

  const safeRef = escapeHtml(payload.referenceCode);
  const safeName = escapeHtml(payload.customerName || 'Customer');
  const safeVehicle = escapeHtml(payload.vehicleLabel || 'Self-Drive Vehicle');
  const safePickup = escapeHtml(formatReadableDateTime(payload.pickupDateTime));
  const safeReturn = escapeHtml(formatReadableDateTime(payload.dropoffDateTime));
  const safeHub = escapeHtml(payload.pickupLocation || 'Somarasampettai Hub, Trichy');
  const safeRent = escapeHtml(formatInrAmount(payload.rentAmount));

  const subject = isConfirmed
    ? `Booking CONFIRMED — ${payload.vehicleLabel} (${payload.referenceCode}) | GUNA Rent A Car`
    : `Booking CANCELLED — ${payload.vehicleLabel} (${payload.referenceCode}) | GUNA Rent A Car`;

  const html = `
    <div style="font-family:'Segoe UI',Arial,sans-serif;max-width:600px;margin:0 auto;background:#0b0908;color:#faf7f2;border-radius:16px;overflow:hidden;border:1px solid #ff8a2b33;">
      <div style="padding:20px 24px;background:linear-gradient(135deg,#1d120a 0%,#0b0908 100%);border-bottom:1px solid #ff8a2b2b;">
        <p style="margin:0 0 8px;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#ffb86c;font-weight:700;">GUNA Rent A Car · Trichy</p>
        <span style="display:inline-block;padding:4px 12px;border-radius:999px;font-size:11px;font-weight:800;letter-spacing:0.08em;${badgeStyle}">${badgeText}</span>
        <h1 style="margin:10px 0 0;font-size:20px;color:#faf7f2;">${escapeHtml(headingText)}</h1>
        <p style="margin:6px 0 0;font-size:13px;color:#c9beb2;line-height:1.5;">Hi ${safeName}, ${escapeHtml(introText)}</p>
      </div>
      <div style="padding:20px 24px;">
        <table style="width:100%;border-collapse:collapse;font-size:13px;line-height:1.5;">
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;width:38%;">Booking Ref Code</td><td style="padding:8px 0;color:#ffb86c;font-weight:700;font-family:monospace;border-bottom:1px solid #ffffff12;">${safeRef}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Status</td><td style="padding:8px 0;border-bottom:1px solid #ffffff12;"><span style="display:inline-block;padding:2px 9px;border-radius:999px;font-size:11px;font-weight:700;${badgeStyle}">${badgeText}</span></td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Vehicle</td><td style="padding:8px 0;color:#faf7f2;font-weight:600;border-bottom:1px solid #ffffff12;">${safeVehicle}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Pickup Date &amp; Time</td><td style="padding:8px 0;color:#faf7f2;border-bottom:1px solid #ffffff12;">${safePickup}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Return Date &amp; Time</td><td style="padding:8px 0;color:#faf7f2;border-bottom:1px solid #ffffff12;">${safeReturn}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;border-bottom:1px solid #ffffff12;">Pickup Hub</td><td style="padding:8px 0;color:#faf7f2;border-bottom:1px solid #ffffff12;">${safeHub}</td></tr>
          <tr><td style="padding:8px 0;color:#a89e96;">Estimated Rent</td><td style="padding:8px 0;color:#ffb86c;font-weight:700;font-size:15px;">${safeRent} (Pay at Pickup)</td></tr>
        </table>
        <div style="margin-top:18px;padding-top:14px;border-top:1px solid #ffffff14;font-size:12px;color:#a89e96;line-height:1.6;">
          Need help? Call or WhatsApp <strong style="color:#ffb86c;">95976 83160</strong> / <strong style="color:#ffb86c;">98424 07150</strong><br/>
          Email: <a href="mailto:gunaselfdrive@gmail.com" style="color:#ffb86c;text-decoration:none;">gunaselfdrive@gmail.com</a>
        </div>
      </div>
    </div>
  `;

  const text = [
    `GUNA RENT A CAR — BOOKING ${badgeText}`,
    `Hi ${payload.customerName || 'Customer'},`,
    introText,
    '',
    `Booking Ref Code: ${payload.referenceCode}`,
    `Status: ${badgeText}`,
    `Vehicle: ${payload.vehicleLabel}`,
    `Pickup: ${formatReadableDateTime(payload.pickupDateTime)}`,
    `Return: ${formatReadableDateTime(payload.dropoffDateTime)}`,
    `Pickup Hub: ${payload.pickupLocation}`,
    `Estimated Rent: ${formatInrAmount(payload.rentAmount)} (Pay at Pickup)`,
    '',
    'Support: 95976 83160 / 98424 07150 | gunaselfdrive@gmail.com',
  ].join('\n');

  try {
    const { smtpUser, smtpPass } = getSmtpCredentials();
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      connectionTimeout: 8000,
      greetingTimeout: 8000,
      socketTimeout: 10000,
      auth: { user: smtpUser, pass: smtpPass },
    });

    await transporter.sendMail({
      from: `"GUNA Rent A Car" <${smtpUser}>`,
      to: toEmail,
      replyTo: OFFICIAL_GUNA_EMAIL,
      subject,
      text,
      html,
    });
    return { sent: true };
  } catch (err) {
    if (dedupeKey) {
      sentStatusUpdateEmails.delete(dedupeKey);
    }
    console.warn(
      '[smtp] Booking status update email failed (non-blocking):',
      err instanceof Error ? err.message : 'Unknown error',
    );
    return { sent: false, reason: 'smtp_error' };
  }
}

