import type { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { apiUrl } from './api';
import { db } from './firebase';

export interface AdminSecurityConfig {
  enabled: boolean;
  encryptedSecret: string;
  backupCodeHashes: string[];
  lastUsedStep: number;
}

export interface Setup2FAResponse {
  qrCodeDataUrl: string;
  manualKey: string;
  encryptedPendingSecret: string;
}

export interface Confirm2FAResponse {
  verified: boolean;
  encryptedSecret: string;
  backupCodes: string[];
  backupCodeHashes: string[];
  matchedStep: number;
}

export interface Verify2FAResponse {
  verified: boolean;
  method: 'totp' | 'backup';
  matchedStep?: number;
  consumedBackupIndex?: number;
}

export interface RegenerateBackupResponse {
  verified: boolean;
  backupCodes: string[];
  backupCodeHashes: string[];
  matchedStep: number;
}

const SESSION_STORAGE_PREFIX = 'guna_admin_2fa_verified:';

export function get2FASessionKey(user: User): string {
  const signInStamp = user.metadata.lastSignInTime || 'session';
  return `${SESSION_STORAGE_PREFIX}${user.uid}:${signInStamp}`;
}

export function isSession2FAVerified(user: User): boolean {
  try {
    return window.sessionStorage.getItem(get2FASessionKey(user)) === '1';
  } catch {
    return false;
  }
}

export function markSession2FAVerified(user: User): void {
  try {
    window.sessionStorage.setItem(get2FASessionKey(user), '1');
  } catch {
    // Ignore storage unavailability
  }
}

export function clearSession2FAVerified(user?: User | null): void {
  try {
    if (user) {
      window.sessionStorage.removeItem(get2FASessionKey(user));
    }
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const k = window.sessionStorage.key(i);
      if (k && k.startsWith(SESSION_STORAGE_PREFIX)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.sessionStorage.removeItem(k));
  } catch {
    // Ignore storage unavailability
  }
}

export async function fetchAdminSecurityConfig(uid: string): Promise<AdminSecurityConfig> {
  const snap = await getDoc(doc(db, 'adminSecurity', uid));
  if (!snap.exists()) {
    return {
      enabled: false,
      encryptedSecret: '',
      backupCodeHashes: [],
      lastUsedStep: 0,
    };
  }
  const data = snap.data() as Partial<AdminSecurityConfig>;
  return {
    enabled: Boolean(data.enabled),
    encryptedSecret: typeof data.encryptedSecret === 'string' ? data.encryptedSecret : '',
    backupCodeHashes: Array.isArray(data.backupCodeHashes) ? data.backupCodeHashes : [],
    lastUsedStep: typeof data.lastUsedStep === 'number' ? data.lastUsedStep : 0,
  };
}

export async function saveAdminSecurityConfig(
  uid: string,
  config: AdminSecurityConfig,
): Promise<void> {
  await setDoc(doc(db, 'adminSecurity', uid), {
    enabled: config.enabled,
    encryptedSecret: config.encryptedSecret,
    backupCodeHashes: config.backupCodeHashes.slice(0, 10),
    lastUsedStep: config.lastUsedStep,
    updatedAt: serverTimestamp(),
  });
}

async function authedPost<T>(user: User, path: string, body: Record<string, unknown>): Promise<T> {
  const idToken = await user.getIdToken();
  const res = await fetch(apiUrl(path), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(body),
  });

  const payload = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(payload.error || 'Two-factor authentication request failed.');
  }
  return payload;
}

export function request2FASetup(user: User): Promise<Setup2FAResponse> {
  return authedPost<Setup2FAResponse>(user, '/api/2fa/setup', {});
}

export function confirm2FASetup(
  user: User,
  code: string,
  encryptedPendingSecret: string,
): Promise<Confirm2FAResponse> {
  return authedPost<Confirm2FAResponse>(user, '/api/2fa/confirm', {
    code,
    encryptedPendingSecret,
  });
}

export function verify2FACode(
  user: User,
  params: {
    code?: string;
    backupCode?: string;
    encryptedSecret: string;
    backupCodeHashes: string[];
    lastUsedStep: number;
  },
): Promise<Verify2FAResponse> {
  return authedPost<Verify2FAResponse>(user, '/api/2fa/verify', params);
}

export function regenerate2FABackupCodes(
  user: User,
  params: {
    code: string;
    encryptedSecret: string;
    lastUsedStep: number;
  },
): Promise<RegenerateBackupResponse> {
  return authedPost<RegenerateBackupResponse>(user, '/api/2fa/regenerate-backup', params);
}

export function formatFriendlyAuthError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Sign-in window was closed. Please click Google again to sign in.';
  }
  if (raw.includes('auth/cancelled-popup-request')) {
    return 'Another sign-in popup was already open. Please try again.';
  }
  if (raw.includes('auth/popup-blocked')) {
    return 'Your browser blocked the sign-in popup. Please allow popups for this site.';
  }
  if (
    raw.includes('auth/invalid-credential') ||
    raw.includes('auth/wrong-password') ||
    raw.includes('auth/user-not-found')
  ) {
    return 'Invalid email or password, or sign in with Google below.';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Too many login attempts. Please wait a few minutes and try again.';
  }
  if (raw.includes('auth/network-request-failed')) {
    return 'Network error while connecting. Check your connection and retry.';
  }
  return 'Unable to complete sign-in. Please try again.';
}
