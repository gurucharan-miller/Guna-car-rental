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
