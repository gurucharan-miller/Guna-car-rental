import crypto from 'node:crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BACKUP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const TOTP_STEP_SECONDS = 30;
const TOTP_DIGITS = 6;
const MAX_FAILED_ATTEMPTS = 5;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

interface RateLimitEntry {
  attempts: number[];
}

const rateLimitStore = new Map<string, RateLimitEntry>();

/**
 * Derives a 32-byte AES-256 encryption key from TOTP_ENCRYPTION_KEY.
 * In production, set TOTP_ENCRYPTION_KEY to a 64-character hex string (32 random bytes).
 */
function getEncryptionKey(fallbackScope: string): Buffer {
  const configured = process.env.TOTP_ENCRYPTION_KEY?.trim();
  if (configured && configured !== 'REPLACE_WITH_64_HEX_CHAR_SECRET_KEY') {
    if (/^[0-9a-fA-F]{64}$/.test(configured)) {
      return Buffer.from(configured, 'hex');
    }
    return crypto.scryptSync(configured, 'guna-totp-aes256gcm-v1', 32);
  }

  // Deterministic development fallback scoped to this project when TOTP_ENCRYPTION_KEY is unset.
  // In production, always set TOTP_ENCRYPTION_KEY in your secret manager.
  return crypto.scryptSync(
    `${fallbackScope}:guna-dev-totp-fallback`,
    'guna-totp-dev-salt-v1',
    32,
  );
}

/** Encodes raw bytes into RFC 4648 Base32 (no padding) for authenticator apps. */
export function encodeBase32(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

/** Decodes RFC 4648 Base32 string back into raw secret bytes. */
export function decodeBase32(input: string): Buffer {
  const cleaned = input.toUpperCase().replace(/[\s=-]+/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) {
      throw new Error('Invalid Base32 character in TOTP secret');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

/** Generates a cryptographically strong 160-bit Base32 TOTP secret. */
export function generateBase32Secret(byteLength = 20): string {
  return encodeBase32(crypto.randomBytes(byteLength));
}

/** Builds a standard otpauth:// URI compatible with Google Authenticator, Authy, 1Password, etc. */
export function buildOtpAuthUri(
  accountEmail: string,
  secret: string,
  issuer = 'GUNA Rent A Car',
): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(accountEmail)}`;
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/** Computes a 6-digit RFC 4226 / RFC 6238 TOTP code for a given time step counter. */
export function computeTotpForStep(secretBase32: string, stepCounter: number): string {
  const key = decodeBase32(secretBase32);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(stepCounter));

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const otp = binary % 10 ** TOTP_DIGITS;
  return otp.toString().padStart(TOTP_DIGITS, '0');
}

export interface TotpVerificationResult {
  valid: boolean;
  replayed?: boolean;
  matchedStep: number | null;
}

/**
 * Validates a 6-digit TOTP code with ±1 time-step (±30s) clock-drift tolerance,
 * constant-time comparison, and replay protection via lastUsedStep.
 */
export function verifyTotpCode(
  secretBase32: string,
  rawCode: string,
  lastUsedStep = 0,
  window = 1,
): TotpVerificationResult {
  const normalized = rawCode.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false, matchedStep: null };
  }

  const currentStep = Math.floor(Date.now() / 1000 / TOTP_STEP_SECONDS);
  const providedBuf = Buffer.from(normalized, 'utf8');

  for (let delta = -window; delta <= window; delta += 1) {
    const candidateStep = currentStep + delta;
    if (candidateStep < 0) continue;

    const expected = computeTotpForStep(secretBase32, candidateStep);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (
      providedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
      if (lastUsedStep > 0 && candidateStep <= lastUsedStep) {
        return { valid: false, replayed: true, matchedStep: null };
      }
      return { valid: true, matchedStep: candidateStep };
    }
  }

  return { valid: false, matchedStep: null };
}

/**
 * Encrypts the TOTP secret using AES-256-GCM bound to the user's UID as AAD.
 * Format: v1:<ivHex>:<authTagHex>:<ciphertextHex>
 */
export function encryptTotpSecret(
  secretBase32: string,
  userUid: string,
  fallbackScope: string,
): string {
  const key = getEncryptionKey(fallbackScope);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(userUid, 'utf8'));

  const encrypted = Buffer.concat([cipher.update(secretBase32, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/** Decrypts an AES-256-GCM TOTP secret and verifies integrity + UID binding. */
export function decryptTotpSecret(
  payload: string,
  userUid: string,
  fallbackScope: string,
): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Unsupported encrypted secret format');
  }

  const [, ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey(fallbackScope);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAAD(Buffer.from(userUid, 'utf8'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

function normalizeBackupCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** Hashes a backup code using per-code random salt + scrypt (stored as saltHex:hashHex). */
export function hashBackupCode(rawCode: string): string {
  const normalized = normalizeBackupCode(rawCode);
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(normalized, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

/** Generates single-use human-readable backup recovery codes (XXXX-XXXX) and their hashes. */
export function generateBackupCodes(count = 10): { codes: string[]; hashes: string[] } {
  const codes: string[] = [];
  const hashes: string[] = [];

  for (let i = 0; i < count; i += 1) {
    const bytes = crypto.randomBytes(8);
    let raw = '';
    for (let j = 0; j < 8; j += 1) {
      raw += BACKUP_ALPHABET[bytes[j] % BACKUP_ALPHABET.length];
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    codes.push(formatted);
    hashes.push(hashBackupCode(formatted));
  }

  return { codes, hashes };
}

/** Verifies a backup code against stored salted scrypt hashes in constant time. Returns matched index or -1. */
export function verifyBackupCode(rawCode: string, storedHashes: string[]): number {
  const normalized = normalizeBackupCode(rawCode);
  if (normalized.length !== 8) return -1;

  for (let i = 0; i < storedHashes.length; i += 1) {
    const entry = storedHashes[i];
    const [salt, expectedHex] = entry.split(':');
    if (!salt || !expectedHex) continue;

    const derivedBuf = crypto.scryptSync(normalized, salt, 32);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (
      derivedBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(derivedBuf, expectedBuf)
    ) {
      return i;
    }
  }

  return -1;
}

/** Sliding-window brute-force limiter for 2FA verification attempts (max 5 failed attempts / 15 min). */
export function checkRateLimit(uid: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = rateLimitStore.get(uid);
  if (!entry) return { allowed: true, retryAfterSec: 0 };

  const recent = entry.attempts.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  entry.attempts = recent;

  if (recent.length >= MAX_FAILED_ATTEMPTS) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - oldest)) / 1000));
    return { allowed: false, retryAfterSec };
  }

  return { allowed: true, retryAfterSec: 0 };
}

export function recordFailedAttempt(uid: string): void {
  const now = Date.now();
  const existing = rateLimitStore.get(uid);
  if (!existing) {
    rateLimitStore.set(uid, { attempts: [now] });
    return;
  }
  existing.attempts = existing.attempts
    .filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS)
    .concat(now);
}

export function clearRateLimit(uid: string): void {
  rateLimitStore.delete(uid);
}
