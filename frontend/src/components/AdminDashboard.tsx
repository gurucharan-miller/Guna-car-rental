import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Bot,
  Car,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  Eye,
  EyeOff,
  Gauge,
  ImagePlus,
  IndianRupee,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  MessageCircle,
  Navigation,
  Phone,
  Plus,
  Power,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import {
  CONFIRMED_FLEET_PRESETS,
  FLEET_IMAGE_PRESETS,
  PICKUP_LOCATIONS,
} from '../data/fleetPresets';
import { apiUrl, resolveBackendAssetUrl } from '../lib/api';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAILS,
  confirmFirebasePasswordReset,
  db,
  handleFirestoreError,
  logOut,
  OperationType,
  sendFirebasePasswordReset,
  signInWithEmail,
  signInWithGoogle,
  verifyFirebaseResetCode,
} from '../lib/firebase';
import {
  type AdminSecurityConfig,
  clearSession2FAVerified,
  fetchAdminSecurityConfig,
  formatFriendlyAuthError,
  isSession2FAVerified,
  markSession2FAVerified,
  saveAdminSecurityConfig,
  verify2FACode,
} from '../lib/totpClient';
import type {
  CustomerEnquiryRecord,
  EnquiryStatus,
  FuelType,
  PhotoCategory,
  TransmissionType,
  VehicleAvailabilityStatus,
  VehicleCategory,
  VehiclePhoto,
  VehicleRecord,
} from '../types/rental';
import {
  calculateHalfDayRate,
  evaluateVehicleAvailability,
  formatFriendlyDateTime,
  formatINR,
  generateSafeDocId,
  getFallbackStudioPhotoForVehicle,
  isSafePhotoUrl,
  sanitizeText,
} from '../utils/rental';
import { AdminSecurityPanel } from './AdminSecurityPanel';
import { GunaLogoMark } from './GunaBrandMark';
import {
  DEFAULT_OFFER_BANNER,
  type OfferBannerConfig,
  readCachedOfferBanner,
  writeCachedOfferBanner,
} from './OfferBanner';
import { StatsCard } from './StatsCard';

interface AdminDashboardProps {
  initialTab?: AdminTab;
  onBackToHome: () => void;
  onVehiclesChanged: () => void;
}

type AdminTab = 'fleet' | 'enquiries' | 'security';

const STATUS_OPTIONS: EnquiryStatus[] = [
  'new',
  'contacted',
  'confirmed',
  'completed',
  'cancelled',
];

const STATUS_LABELS: Record<EnquiryStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const VEHICLE_CATEGORIES: VehicleCategory[] = [
  'Compact SUV',
  'Hatchback',
  'Sedan',
  '7-Seater MPV',
  '7-Seater SUV',
];

const TRANSMISSIONS: TransmissionType[] = ['Pending Confirmation', 'Manual', 'Automatic'];
const FUEL_TYPES: FuelType[] = ['Pending Confirmation', 'Petrol', 'Diesel', 'CNG'];

interface VehicleFormState {
  id: string | null;
  make: string;
  model: string;
  category: VehicleCategory;
  pickupLocation: string;
  ratePer24Hours: number;
  mileageMinKmpl: number;
  mileageMaxKmpl: number;
  includedKmPer24Hours: number;
  excessKmRate: number;
  extraHourRate: number;
  seatingCapacity: number;
  transmission: TransmissionType;
  fuelType: FuelType;
  published: boolean;
  photos: VehiclePhoto[];
  notes: string;
  liveTrackingUrl: string;
  totalUnits: number;
}

function emptyVehicleForm(): VehicleFormState {
  return {
    id: null,
    make: '',
    model: '',
    category: 'Compact SUV',
    pickupLocation: PICKUP_LOCATIONS[0],
    ratePer24Hours: 2500,
    mileageMinKmpl: 18,
    mileageMaxKmpl: 20,
    includedKmPer24Hours: 300,
    excessKmRate: 7,
    extraHourRate: 400,
    seatingCapacity: 5,
    transmission: 'Pending Confirmation',
    fuelType: 'Pending Confirmation',
    published: true,
    photos: [],
    notes: '',
    liveTrackingUrl: '',
    totalUnits: 1,
  };
}

interface GpsVehicleTelemetry {
  vehicleNumber: string;
  latitude: number | null;
  longitude: number | null;
  speedKmh: number;
  ignition: 'ON' | 'OFF';
  status: 'moving' | 'idle' | 'parked';
  address: string;
  lastUpdated: string;
}

interface GpsLiveApiResponse {
  configured?: boolean;
  vehicles?: GpsVehicleTelemetry[];
  fetchedAt?: string;
  error?: string;
}

function formatWhatsAppReceiptDateTime(dateTimeStr: string): string {
  const parsed = Date.parse(dateTimeStr);
  if (Number.isNaN(parsed)) {
    return dateTimeStr.replace('T', ' at ');
  }
  const d = new Date(parsed);
  const datePart = d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timePart = d.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return `${datePart} at ${timePart}`;
}

function buildAdminWhatsAppCustomerUrl(item: CustomerEnquiryRecord): string | null {
  const digits = item.customerPhone.replace(/\D/g, '');
  if (digits.length < 10) return null;
  const waNumber =
    digits.length === 10
      ? `91${digits}`
      : digits.startsWith('0') && digits.length === 11
        ? `91${digits.slice(1)}`
        : digits;

  const isPaid = item.paymentStatus === 'paid';
  const paymentSummary = isPaid
    ? `${formatINR(item.totalPaidAmount ?? item.estimatedTotal)} · PAID`
    : `${formatINR(item.rentAmount ?? item.estimatedTotal)} · PAY AT PICKUP`;

  const lines = [
    '*GUNA RENT A CAR — BOOKING RECEIPT*',
    '━━━━━━━━━━━━━━━━━━━━',
    '',
    `Hello *${item.customerName || 'Customer'}*, thank you for booking with us!`,
    '',
    `*Booking Ref:* ${item.referenceCode}`,
    `*Vehicle:* ${item.vehiclePreference}`,
    `*Pickup:* ${formatWhatsAppReceiptDateTime(item.pickupDateTime)}`,
    `*Return:* ${formatWhatsAppReceiptDateTime(item.dropoffDateTime)}`,
    `*Hub:* ${item.pickupLocation}`,
    '',
    '*PAYMENT & DEPOSIT*',
    `• *Rental Fare / Paid:* ${paymentSummary}`,
    '• *Security Deposit:* ₹10,000 Refundable OR Two-Wheeler with Original RC (offline at pickup)',
    '',
    '*MANDATORY DOCUMENTS (NO CHEQUE LEAF)*',
    '• Original Driving Licence + Original Aadhaar Card',
    '• Original Ration Card OR Original Passport',
    '',
    '*FUEL POLICY*',
    '• Full-to-Full (Provided full tank, return full tank)',
    '',
    '━━━━━━━━━━━━━━━━━━━━',
    '*24/7 Support:* 95976 83160 / 98424 07150',
  ];

  return `https://wa.me/${waNumber}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function AdminDashboard({
  initialTab = 'fleet',
  onBackToHome,
  onVehiclesChanged,
}: AdminDashboardProps) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [checkingRole, setCheckingRole] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [gpsVehicles, setGpsVehicles] = useState<GpsVehicleTelemetry[]>([]);
  const [gpsConfigured, setGpsConfigured] = useState<boolean | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsLastFetchedAt, setGpsLastFetchedAt] = useState<string | null>(null);

  // Forgot Password via Gmail SMTP state
  const [resetView, setResetView] = useState<'login' | 'request' | 'verify-otp' | 'done' | 'oob'>(
    'login',
  );
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetOobCode, setResetOobCode] = useState<string | null>(null);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  // 2FA TOTP state
  const [securityConfig, setSecurityConfig] = useState<AdminSecurityConfig>({
    enabled: false,
    encryptedSecret: '',
    backupCodeHashes: [],
    lastUsedStep: 0,
  });
  const [is2FAVerified, setIs2FAVerified] = useState(false);
  const [totpInput, setTotpInput] = useState('');
  const [useBackupMode, setUseBackupMode] = useState(false);
  const [verifying2FA, setVerifying2FA] = useState(false);
  const [totpError, setTotpError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);

  // Enquiries state
  const [enquiries, setEnquiries] = useState<CustomerEnquiryRecord[]>([]);
  const [loadingEnquiries, setLoadingEnquiries] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | EnquiryStatus>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [editingEnquiryId, setEditingEnquiryId] = useState<string | null>(null);
  const [draftStatus, setDraftStatus] = useState<EnquiryStatus>('new');
  const [draftAdminNotes, setDraftAdminNotes] = useState('');
  const [savingEnquiry, setSavingEnquiry] = useState(false);
  const [quickUpdatingEnquiryId, setQuickUpdatingEnquiryId] = useState<string | null>(null);

  // Fleet state
  const [vehicles, setVehicles] = useState<VehicleRecord[]>([]);
  const [loadingVehicles, setLoadingVehicles] = useState(false);
  const [fleetSearch, setFleetSearch] = useState('');
  const [formState, setFormState] = useState<VehicleFormState>(emptyVehicleForm());
  const [newPhotoUrl, setNewPhotoUrl] = useState('');
  const [newPhotoCategory, setNewPhotoCategory] = useState<PhotoCategory>('exterior');
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState<string | null>(null);
  const [isDragOverPhotos, setIsDragOverPhotos] = useState(false);
  const [brokenPhotoUrls, setBrokenPhotoUrls] = useState<Record<string, boolean>>({});
  const [savingVehicle, setSavingVehicle] = useState(false);
  const [seedingFleet, setSeedingFleet] = useState(false);
  const [confirmDeleteVehicleId, setConfirmDeleteVehicleId] = useState<string | null>(null);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Manager Daily Car Availability state (Available / Unavailable / Available After [Date/Time])
  const [editingAvailabilityId, setEditingAvailabilityId] = useState<string | null>(null);
  const [availabilityDraftAfter, setAvailabilityDraftAfter] = useState('');
  const [availabilityDraftNote, setAvailabilityDraftNote] = useState('');
  const [savingAvailabilityId, setSavingAvailabilityId] = useState<string | null>(null);

  // Festival / Seasonal Offer Banner state
  const [offerBannerEnabled, setOfferBannerEnabled] = useState<boolean>(
    () => readCachedOfferBanner()?.enabled ?? DEFAULT_OFFER_BANNER.enabled,
  );
  const [offerBannerMessage, setOfferBannerMessage] = useState<string>(
    () => readCachedOfferBanner()?.message ?? DEFAULT_OFFER_BANNER.message,
  );
  const [offerBannerCta, setOfferBannerCta] = useState<string>(
    () => readCachedOfferBanner()?.ctaLabel ?? DEFAULT_OFFER_BANNER.ctaLabel,
  );
  const [savingOfferBanner, setSavingOfferBanner] = useState(false);

  const formCardRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Prevent search engine indexing of private admin route
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  // Detect Firebase password reset link (?mode=resetPassword&oobCode=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const mode = params.get('mode');
    const code = params.get('oobCode');
    if (mode === 'resetPassword' && code) {
      setResetOobCode(code);
      setResetView('oob');
      setResetBusy(true);
      void verifyFirebaseResetCode(code)
        .then((email) => {
          setResetEmail(email);
          setResetError(null);
        })
        .catch(() => {
          setResetError('This password reset link is invalid or has expired. Please request a new one.');
        })
        .finally(() => setResetBusy(false));
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAuthError(null);
      setTotpError(null);

      if (!nextUser) {
        setIsAdminUser(false);
        setIs2FAVerified(false);
        setSecurityConfig({
          enabled: false,
          encryptedSecret: '',
          backupCodeHashes: [],
          lastUsedStep: 0,
        });
        setCheckingRole(false);
        setVehicles([]);
        setEnquiries([]);
        return;
      }

      setCheckingRole(true);
      try {
        let authorized =
          nextUser.emailVerified &&
          Boolean(nextUser.email) &&
          BOOTSTRAPPED_ADMIN_EMAILS.includes(nextUser.email!.toLowerCase());
        if (!authorized && nextUser.emailVerified) {
          const adminDoc = await getDoc(doc(db, 'admins', nextUser.uid));
          authorized = adminDoc.exists();
        }
        setIsAdminUser(authorized);

        if (authorized) {
          const cfg = await fetchAdminSecurityConfig(nextUser.uid);
          setSecurityConfig(cfg);
          setIs2FAVerified(!cfg.enabled || isSession2FAVerified(nextUser));
        } else {
          setIs2FAVerified(false);
        }
      } catch {
        setIsAdminUser(false);
        setIs2FAVerified(false);
      } finally {
        setCheckingRole(false);
      }
    });
    return unsubscribe;
  }, []);

  const fetchLiveGpsTelemetry = useCallback(async () => {
    if (!user || !isAdminUser || !is2FAVerified) return;
    setGpsLoading(true);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch(apiUrl('/api/admin/gps/live'), {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });
      const data = (await res.json().catch(() => ({}))) as GpsLiveApiResponse;

      if (!res.ok) {
        if (typeof data.configured === 'boolean') {
          setGpsConfigured(data.configured);
        }
        setGpsError(data.error || 'Unable to refresh live GPS telemetry right now.');
        return;
      }

      setGpsConfigured(Boolean(data.configured));
      setGpsVehicles(Array.isArray(data.vehicles) ? data.vehicles : []);
      setGpsLastFetchedAt(data.fetchedAt || new Date().toISOString());
      setGpsError(null);
    } catch {
      setGpsError('Network error while checking live GPS telemetry.');
    } finally {
      setGpsLoading(false);
    }
  }, [user, isAdminUser, is2FAVerified]);

  useEffect(() => {
    if (!user || !isAdminUser || !is2FAVerified) return;
    void fetchLiveGpsTelemetry();
    const intervalId = window.setInterval(() => {
      void fetchLiveGpsTelemetry();
    }, 30_000);
    return () => window.clearInterval(intervalId);
  }, [user, isAdminUser, is2FAVerified, fetchLiveGpsTelemetry]);

  const loadEnquiries = useCallback(async () => {
    if (!isAdminUser) return;
    setLoadingEnquiries(true);
    setErrorBanner(null);
    try {
      const q = query(collection(db, 'enquiries'), orderBy('createdAt', 'desc'), limit(100));
      const snap = await getDocs(q);
      const list: CustomerEnquiryRecord[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CustomerEnquiryRecord, 'id'>),
      }));
      setEnquiries(list);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.LIST, 'enquiries');
      } catch {
        setErrorBanner('Unable to load customer enquiries. Verify your admin sign-in.');
      }
    } finally {
      setLoadingEnquiries(false);
    }
  }, [isAdminUser]);

  const loadVehicles = useCallback(async () => {
    if (!isAdminUser) return;
    setLoadingVehicles(true);
    setErrorBanner(null);
    try {
      const q = query(collection(db, 'vehicles'), orderBy('ratePer24Hours', 'asc'), limit(50));
      const snap = await getDocs(q);
      const list: VehicleRecord[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<VehicleRecord, 'id'>),
      }));
      setVehicles(list);
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.LIST, 'vehicles');
      } catch {
        setErrorBanner('Unable to load fleet records.');
      }
    } finally {
      setLoadingVehicles(false);
    }
  }, [isAdminUser]);

  useEffect(() => {
    if (authReady && isAdminUser && is2FAVerified) {
      void loadEnquiries();
      void loadVehicles();
    }
  }, [authReady, isAdminUser, is2FAVerified, loadEnquiries, loadVehicles]);

  async function handleSignOut() {
    clearSession2FAVerified(user);
    setTotpInput('');
    setUseBackupMode(false);
    setTotpError(null);
    await logOut();
  }

  async function handleGoogleSignIn() {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      setAuthError(formatFriendlyAuthError(error));
    } finally {
      setSigningIn(false);
    }
  }

  async function handleEmailSignIn(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    const trimmedEmail = loginEmail.trim();
    if (!trimmedEmail || !loginPassword) {
      setAuthError('Please enter your admin email address and password.');
      return;
    }
    setSigningIn(true);
    try {
      await signInWithEmail(trimmedEmail, loginPassword);
    } catch (error) {
      setAuthError(formatFriendlyAuthError(error));
    } finally {
      setSigningIn(false);
    }
  }

  async function handleRequestResetOtp(e: React.FormEvent) {
    e.preventDefault();
    setResetError(null);
    setResetNotice(null);
    const email = resetEmail.trim().toLowerCase();
    if (!email) {
      setResetError('Please enter your admin email address.');
      return;
    }

    setResetBusy(true);
    try {
      const res = await fetch(apiUrl('/api/auth/forgot-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        sent?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(payload.error || 'Could not send reset code.');
      }
      setResetNotice(
        payload.message || `A 6-digit verification code has been sent to ${email}.`,
      );
      setResetOtp('');
      setResetView('verify-otp');
    } catch (error) {
      setResetError(error instanceof Error ? error.message : 'Unable to send verification code.');
    } finally {
      setResetBusy(false);
    }
  }

  async function handleVerifyResetOtp(e: React.FormEvent) {
    e.preventDefault();
    setResetError(null);
    setResetNotice(null);
    const email = resetEmail.trim().toLowerCase();

    setResetBusy(true);
    try {
      const res = await fetch(apiUrl('/api/auth/verify-reset-otp'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp: resetOtp }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        verified?: boolean;
        error?: string;
      };
      if (!res.ok || !payload.verified) {
        throw new Error(payload.error || 'Invalid verification code.');
      }

      // Dispatch the official Firebase Auth password reset link to the verified email
      try {
        await sendFirebasePasswordReset(email);
      } catch {
        // Account may use Google Sign-In only; still confirm Gmail OTP verification cleanly
      }

      setResetNotice(
        `Gmail verification passed. A secure password reset link has been sent to ${email}—check your inbox to set a new password, or sign in with Google below.`,
      );
      setResetOtp('');
      setResetView('done');
    } catch (error) {
      setResetError(error instanceof Error ? error.message : 'Invalid verification code.');
    } finally {
      setResetBusy(false);
    }
  }

  async function handleConfirmOobNewPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetOobCode) return;
    setResetError(null);

    if (resetNewPassword.length < 8) {
      setResetError('New password must be at least 8 characters long.');
      return;
    }
    if (resetNewPassword !== resetConfirmPassword) {
      setResetError('Passwords do not match.');
      return;
    }

    setResetBusy(true);
    try {
      await confirmFirebasePasswordReset(resetOobCode, resetNewPassword);
      window.history.replaceState({}, '', '/admin');
      setResetOobCode(null);
      setResetNewPassword('');
      setResetConfirmPassword('');
      setResetNotice('Your admin password has been updated. You can now sign in.');
      setResetView('done');
    } catch {
      setResetError('Unable to update password. The reset link may have expired.');
    } finally {
      setResetBusy(false);
    }
  }

  async function handleVerifyLogin2FA(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    setTotpError(null);

    const trimmed = totpInput.trim();
    if (!trimmed) {
      setTotpError(
        useBackupMode
          ? 'Enter one of your 8-character backup recovery codes.'
          : 'Enter the 6-digit code from your authenticator app.',
      );
      return;
    }

    setVerifying2FA(true);
    try {
      const result = await verify2FACode(user, {
        code: useBackupMode ? undefined : trimmed,
        backupCode: useBackupMode ? trimmed : undefined,
        encryptedSecret: securityConfig.encryptedSecret,
        backupCodeHashes: securityConfig.backupCodeHashes,
        lastUsedStep: securityConfig.lastUsedStep,
      });

      const nextConfig: AdminSecurityConfig = {
        ...securityConfig,
        lastUsedStep:
          typeof result.matchedStep === 'number'
            ? result.matchedStep
            : securityConfig.lastUsedStep,
        backupCodeHashes:
          result.method === 'backup' && typeof result.consumedBackupIndex === 'number'
            ? securityConfig.backupCodeHashes.filter(
                (_, idx) => idx !== result.consumedBackupIndex,
              )
            : securityConfig.backupCodeHashes,
      };

      await saveAdminSecurityConfig(user.uid, nextConfig);
      setSecurityConfig(nextConfig);
      markSession2FAVerified(user);
      setIs2FAVerified(true);
      setTotpInput('');
      setUseBackupMode(false);
    } catch (error) {
      setTotpError(
        error instanceof Error ? error.message : 'Verification failed. Please try again.',
      );
    } finally {
      setVerifying2FA(false);
    }
  }

  async function triggerBookingStatusEmail(
    enquiry: CustomerEnquiryRecord,
    nextStatus: 'confirmed' | 'cancelled',
  ): Promise<{ emailed: boolean; reason?: string }> {
    const activeUser = auth.currentUser;
    if (!activeUser) return { emailed: false, reason: 'not_signed_in' };
    try {
      const idToken = await activeUser.getIdToken();
      const response = await fetch(
        apiUrl(`/api/admin/enquiries/${encodeURIComponent(enquiry.id)}/status-email`),
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            status: nextStatus,
            referenceCode: enquiry.referenceCode,
            customerName: enquiry.customerName,
            customerEmail: enquiry.customerEmail,
            vehicleLabel: enquiry.vehiclePreference,
            pickupDateTime: enquiry.pickupDateTime,
            dropoffDateTime: enquiry.dropoffDateTime,
            pickupLocation: enquiry.pickupLocation,
            rentAmount: enquiry.rentAmount ?? enquiry.estimatedTotal ?? 0,
          }),
        },
      );
      if (!response.ok) return { emailed: false, reason: 'request_failed' };
      const data = (await response.json().catch(() => null)) as {
        emailed?: boolean;
        reason?: string;
      } | null;
      return { emailed: Boolean(data?.emailed), reason: data?.reason };
    } catch {
      return { emailed: false, reason: 'network_error' };
    }
  }

  useEffect(() => {
    if (!isAdminUser) return;
    let active = true;
    const loadOfferBannerConfig = async () => {
      try {
        const response = await fetch(apiUrl('/api/offer-banner'), { cache: 'no-store' });
        if (!response.ok) return;
        const data = (await response.json()) as Partial<OfferBannerConfig>;
        if (!active || typeof data.enabled !== 'boolean') return;
        const next: OfferBannerConfig = {
          enabled: data.enabled,
          message:
            typeof data.message === 'string' && data.message.trim()
              ? data.message.trim()
              : DEFAULT_OFFER_BANNER.message,
          ctaLabel:
            typeof data.ctaLabel === 'string' && data.ctaLabel.trim()
              ? data.ctaLabel.trim()
              : DEFAULT_OFFER_BANNER.ctaLabel,
          updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
        };
        setOfferBannerEnabled(next.enabled);
        setOfferBannerMessage(next.message);
        setOfferBannerCta(next.ctaLabel);
        writeCachedOfferBanner(next);
      } catch {
        // Keep cached or default banner values gracefully
      }
    };
    void loadOfferBannerConfig();
    return () => {
      active = false;
    };
  }, [isAdminUser]);

  async function handleSaveOfferBanner(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanMessage = sanitizeText(offerBannerMessage, 220) || DEFAULT_OFFER_BANNER.message;
    const cleanCta = sanitizeText(offerBannerCta, 32) || DEFAULT_OFFER_BANNER.ctaLabel;
    const nextLocal: OfferBannerConfig = {
      enabled: offerBannerEnabled,
      message: cleanMessage,
      ctaLabel: cleanCta,
      updatedAt: new Date().toISOString(),
    };

    setSavingOfferBanner(true);
    setErrorBanner(null);
    setFeedbackMessage(null);

    try {
      const activeUser = auth.currentUser;
      if (!activeUser) {
        writeCachedOfferBanner(nextLocal);
        window.dispatchEvent(new CustomEvent('guna:offer-banner-updated', { detail: nextLocal }));
        setFeedbackMessage('Offer banner saved locally (sign in again to sync to server).');
        return;
      }

      const idToken = await activeUser.getIdToken();
      const response = await fetch(apiUrl('/api/admin/offer-banner'), {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          enabled: offerBannerEnabled,
          message: cleanMessage,
          ctaLabel: cleanCta,
        }),
      });

      if (!response.ok) {
        writeCachedOfferBanner(nextLocal);
        window.dispatchEvent(new CustomEvent('guna:offer-banner-updated', { detail: nextLocal }));
        setFeedbackMessage('Offer banner updated locally (server endpoint unavailable).');
        return;
      }

      const data = (await response.json()) as { banner?: OfferBannerConfig };
      const saved = data.banner ?? nextLocal;
      setOfferBannerEnabled(saved.enabled);
      setOfferBannerMessage(saved.message);
      setOfferBannerCta(saved.ctaLabel);
      writeCachedOfferBanner(saved);
      window.dispatchEvent(new CustomEvent('guna:offer-banner-updated', { detail: saved }));
      setFeedbackMessage(
        saved.enabled
          ? 'Festival offer banner saved & live on storefront!'
          : 'Festival offer banner disabled & hidden on storefront.',
      );
    } catch {
      writeCachedOfferBanner(nextLocal);
      window.dispatchEvent(new CustomEvent('guna:offer-banner-updated', { detail: nextLocal }));
      setFeedbackMessage('Offer banner saved locally (network offline).');
    } finally {
      setSavingOfferBanner(false);
    }
  }

  async function applyEnquiryStatusUpdate(
    enquiry: CustomerEnquiryRecord,
    nextStatus: EnquiryStatus,
    nextAdminNotes: string,
  ): Promise<void> {
    await updateDoc(doc(db, 'enquiries', enquiry.id), {
      status: nextStatus,
      adminNotes: sanitizeText(nextAdminNotes, 500),
      updatedAt: serverTimestamp(),
    });

    // Keep non-PII /bookingSlots/{enquiry.id} in sync for date-range double-booking prevention
    const matchedVehicle = vehicles.find(
      (v) =>
        `${v.make} ${v.model}`.trim().toLowerCase() ===
        enquiry.vehiclePreference.trim().toLowerCase(),
    );
    const slotVehicleId =
      matchedVehicle?.id || generateSafeDocId(enquiry.vehiclePreference.toLowerCase());
    const slotRef = doc(db, 'bookingSlots', enquiry.id);
    const slotSnap = await getDoc(slotRef);

    if (nextStatus === 'confirmed') {
      if (slotSnap.exists()) {
        await updateDoc(slotRef, {
          vehicleId: slotVehicleId,
          vehicleLabel: sanitizeText(enquiry.vehiclePreference, 100),
          pickupDateTime: sanitizeText(enquiry.pickupDateTime, 40),
          dropoffDateTime: sanitizeText(enquiry.dropoffDateTime, 40),
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(slotRef, {
          vehicleId: slotVehicleId,
          vehicleLabel: sanitizeText(enquiry.vehiclePreference, 100),
          pickupDateTime: sanitizeText(enquiry.pickupDateTime, 40),
          dropoffDateTime: sanitizeText(enquiry.dropoffDateTime, 40),
          status: 'active',
          referenceCode: enquiry.referenceCode,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } else if ((nextStatus === 'completed' || nextStatus === 'cancelled') && slotSnap.exists()) {
      await updateDoc(slotRef, {
        status: 'released',
        updatedAt: serverTimestamp(),
      });
    }
  }

  async function handleQuickStatusChange(
    enquiry: CustomerEnquiryRecord,
    nextStatus: 'confirmed' | 'cancelled',
  ) {
    setQuickUpdatingEnquiryId(enquiry.id);
    setErrorBanner(null);
    setFeedbackMessage(null);
    try {
      await applyEnquiryStatusUpdate(enquiry, nextStatus, enquiry.adminNotes || '');
      const emailRes = await triggerBookingStatusEmail(enquiry, nextStatus);
      setFeedbackMessage(
        emailRes.emailed
          ? 'Status updated & customer emailed'
          : emailRes.reason === 'missing_customer_email'
            ? `Status updated to ${STATUS_LABELS[nextStatus]} (no customer email on file).`
            : `Status updated to ${STATUS_LABELS[nextStatus]} (email delivery skipped).`,
      );
      await loadEnquiries();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, `enquiries/${enquiry.id}`);
      } catch {
        setErrorBanner('Failed to update enquiry status.');
      }
    } finally {
      setQuickUpdatingEnquiryId(null);
    }
  }

  async function handleSaveEnquiryUpdate(enquiry: CustomerEnquiryRecord) {
    setSavingEnquiry(true);
    setErrorBanner(null);
    setFeedbackMessage(null);
    try {
      const statusChanged = enquiry.status !== draftStatus;
      await applyEnquiryStatusUpdate(enquiry, draftStatus, draftAdminNotes);
      let emailMessage = `Updated enquiry ${enquiry.referenceCode}.`;
      if (statusChanged && (draftStatus === 'confirmed' || draftStatus === 'cancelled')) {
        const emailRes = await triggerBookingStatusEmail(enquiry, draftStatus);
        emailMessage = emailRes.emailed
          ? 'Status updated & customer emailed'
          : `Updated enquiry ${enquiry.referenceCode}.`;
      }
      setEditingEnquiryId(null);
      setFeedbackMessage(emailMessage);
      await loadEnquiries();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, `enquiries/${enquiry.id}`);
      } catch {
        setErrorBanner('Failed to update enquiry status.');
      }
    } finally {
      setSavingEnquiry(false);
    }
  }

  async function handleInitializeConfirmedFleet() {
    setSeedingFleet(true);
    setErrorBanner(null);
    setFeedbackMessage(null);
    try {
      const batch = writeBatch(db);
      for (const preset of CONFIRMED_FLEET_PRESETS) {
        const ref = doc(db, 'vehicles', preset.id);
        batch.set(ref, {
          make: preset.make,
          model: preset.model,
          category: preset.category,
          pickupLocation: preset.pickupLocation,
          ratePer24Hours: preset.ratePer24Hours,
          mileageMinKmpl: preset.mileageMinKmpl,
          mileageMaxKmpl: preset.mileageMaxKmpl,
          includedKmPer24Hours: preset.includedKmPer24Hours,
          excessKmRate: preset.excessKmRate,
          extraHourRate: preset.extraHourRate,
          seatingCapacity: preset.seatingCapacity,
          transmission: preset.transmission,
          fuelType: preset.fuelType,
          published: preset.published,
          primaryPhotoUrl: preset.primaryPhotoUrl,
          photos: preset.photos,
          notes: preset.notes,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setFeedbackMessage('Loaded all 7 confirmed GUNA vehicles into Firestore.');
      await loadVehicles();
      onVehiclesChanged();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.WRITE, 'vehicles');
      } catch {
        setErrorBanner('Could not initialize the 7 fleet records.');
      }
    } finally {
      setSeedingFleet(false);
    }
  }

  function applyConfirmedPreset(presetId: string) {
    const preset = CONFIRMED_FLEET_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setFormState((prev) => ({
      ...prev,
      make: preset.make,
      model: preset.model,
      category: preset.category,
      ratePer24Hours: preset.ratePer24Hours,
      mileageMinKmpl: preset.mileageMinKmpl,
      mileageMaxKmpl: preset.mileageMaxKmpl,
      includedKmPer24Hours: preset.includedKmPer24Hours,
      excessKmRate: preset.excessKmRate,
      extraHourRate: preset.extraHourRate,
      seatingCapacity: preset.seatingCapacity,
      notes: prev.notes || preset.notes,
      photos: prev.photos.length > 0 ? prev.photos : preset.photos,
    }));
  }

  function startAddingNewCar() {
    setFormState(emptyVehicleForm());
    setConfirmDeleteVehicleId(null);
    setFeedbackMessage(null);
    setErrorBanner(null);
    formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function startEditingVehicle(vehicle: VehicleRecord) {
    setFormState({
      id: vehicle.id,
      make: vehicle.make,
      model: vehicle.model,
      category: vehicle.category,
      pickupLocation: vehicle.pickupLocation,
      ratePer24Hours: vehicle.ratePer24Hours,
      mileageMinKmpl: vehicle.mileageMinKmpl,
      mileageMaxKmpl: vehicle.mileageMaxKmpl,
      includedKmPer24Hours: vehicle.includedKmPer24Hours,
      excessKmRate: vehicle.excessKmRate,
      extraHourRate: vehicle.extraHourRate,
      seatingCapacity: vehicle.seatingCapacity,
      transmission: vehicle.transmission,
      fuelType: vehicle.fuelType,
      published: vehicle.published,
      photos: vehicle.photos ?? [],
      notes: vehicle.notes ?? '',
      liveTrackingUrl: vehicle.liveTrackingUrl ?? '',
      totalUnits: Math.max(1, Math.min(50, Math.round(vehicle.totalUnits || 1))),
    });
    setConfirmDeleteVehicleId(null);
    setFeedbackMessage(null);
    setErrorBanner(null);
    formCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Could not read image file.'));
        }
      };
      reader.onerror = () => reject(new Error('Could not read image file.'));
      reader.readAsDataURL(file);
    });
  }

  function estimateDataUrlBytes(dataUrl: string): number {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) return dataUrl.length;
    const base64Len = dataUrl.length - commaIdx - 1;
    return Math.floor((base64Len * 3) / 4);
  }

  async function compressCarPhotoForUpload(
    file: File,
  ): Promise<{ dataUrl: string; sizeKB: number; formatLabel: string }> {
    const allowedMime = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const nameLower = file.name.toLowerCase();
    const hasAllowedExt =
      nameLower.endsWith('.jpg') ||
      nameLower.endsWith('.jpeg') ||
      nameLower.endsWith('.png') ||
      nameLower.endsWith('.webp');

    if (!allowedMime.includes(file.type.toLowerCase()) && !hasAllowedExt) {
      throw new Error(`"${file.name}" is not a supported JPG, PNG, or WebP image.`);
    }

    if (file.size > 20 * 1024 * 1024) {
      throw new Error(`"${file.name}" is larger than 20 MB. Please choose a smaller photo.`);
    }

    const MAX_WIDTH = 1280;
    const TARGET_MAX_BYTES = 400 * 1024; // 400 KB target for fast mobile loading

    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error(`Unable to decode "${file.name}".`));
        el.src = objectUrl;
      });

      const renderAtWidth = (maxWidth: number): HTMLCanvasElement | null => {
        const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
        const targetWidth = Math.max(1, Math.round(img.naturalWidth * scale));
        const targetHeight = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
        return canvas;
      };

      let canvas = renderAtWidth(MAX_WIDTH);
      if (!canvas) {
        const fallbackDataUrl = await readFileAsDataUrl(file);
        return {
          dataUrl: fallbackDataUrl,
          sizeKB: Math.max(1, Math.round(estimateDataUrlBytes(fallbackDataUrl) / 1024)),
          formatLabel: 'IMG',
        };
      }

      // Detect WebP canvas encoding support; fall back cleanly to JPEG if unsupported
      const webpProbe = canvas.toDataURL('image/webp', 0.8);
      const preferredMime = webpProbe.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
      const formatLabel = preferredMime === 'image/webp' ? 'WebP' : 'JPEG';

      const qualitySteps = [0.82, 0.72, 0.62, 0.52, 0.42];
      let bestDataUrl = '';
      let bestBytes = Number.POSITIVE_INFINITY;

      for (const q of qualitySteps) {
        const candidate = canvas.toDataURL(preferredMime, q);
        const bytes = estimateDataUrlBytes(candidate);
        if (bytes < bestBytes) {
          bestDataUrl = candidate;
          bestBytes = bytes;
        }
        if (bytes <= TARGET_MAX_BYTES) {
          break;
        }
      }

      // If still above 400 KB (e.g., high-noise photo), step width down to 960px and re-encode
      if (bestBytes > TARGET_MAX_BYTES && img.naturalWidth > 960) {
        const smallerCanvas = renderAtWidth(960);
        if (smallerCanvas) {
          canvas = smallerCanvas;
          for (const q of [0.72, 0.58, 0.46]) {
            const candidate = canvas.toDataURL(preferredMime, q);
            const bytes = estimateDataUrlBytes(candidate);
            if (bytes < bestBytes) {
              bestDataUrl = candidate;
              bestBytes = bytes;
            }
            if (bytes <= TARGET_MAX_BYTES) break;
          }
        }
      }

      return {
        dataUrl: bestDataUrl,
        sizeKB: Math.max(1, Math.round(bestBytes / 1024)),
        formatLabel,
      };
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function handleUploadPhotoFiles(fileList: FileList | File[] | null) {
    if (!fileList || fileList.length === 0) return;
    if (!user) {
      setErrorBanner('Please sign in again before uploading car photos.');
      return;
    }

    const remainingSlots = Math.max(0, 12 - formState.photos.length);
    if (remainingSlots === 0) {
      setErrorBanner('Each vehicle can store up to 12 photos. Remove an old photo first.');
      return;
    }

    const selectedFiles = Array.from(fileList).slice(0, remainingSlots);
    setUploadingPhotos(true);
    setErrorBanner(null);
    setFeedbackMessage(null);

    const uploadedEntries: VehiclePhoto[] = [];
    const failedMessages: string[] = [];
    let usedCloudinary = false;
    let storageNotice: string | null = null;

    try {
      const idToken = await user.getIdToken();

      for (let i = 0; i < selectedFiles.length; i += 1) {
        const file = selectedFiles[i];
        setUploadProgressText(
          `Compressing photo ${i + 1} of ${selectedFiles.length}...`,
        );

        try {
          const compressed = await compressCarPhotoForUpload(file);
          setUploadProgressText(
            `Uploading photo ${i + 1} of ${selectedFiles.length} (${compressed.sizeKB} KB ${compressed.formatLabel})...`,
          );
          const response = await fetch(apiUrl('/api/admin/upload-car-photo'), {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ dataUrl: compressed.dataUrl }),
          });

          const payload = (await response.json().catch(() => ({}))) as {
            url?: string;
            storage?: 'cloudinary' | 'local';
            notice?: string;
            error?: string;
          };

          if (!response.ok || !payload.url || !isSafePhotoUrl(payload.url)) {
            failedMessages.push(payload.error || `Failed to upload "${file.name}".`);
            continue;
          }

          if (payload.storage === 'cloudinary') {
            usedCloudinary = true;
          } else if (payload.notice) {
            storageNotice = payload.notice;
          }

          uploadedEntries.push({
            url: payload.url,
            category: newPhotoCategory,
            isPrimary: false,
          });
        } catch (err) {
          failedMessages.push(
            err instanceof Error ? err.message : `Failed to process "${file.name}".`,
          );
        }
      }

      if (uploadedEntries.length > 0) {
        setFormState((prev) => {
          const onlyStockPhotosBefore =
            prev.photos.length === 0 ||
            prev.photos.every((p) => p.url.startsWith('/src/assets/'));

          const existingPhotos = onlyStockPhotosBefore
            ? prev.photos.map((p) => ({ ...p, isPrimary: false }))
            : prev.photos;

          const hasPrimaryAlready = existingPhotos.some((p) => p.isPrimary);
          const normalizedNew = uploadedEntries.map((entry, idx) => ({
            ...entry,
            isPrimary: !hasPrimaryAlready && idx === 0,
          }));

          return {
            ...prev,
            photos: [...existingPhotos, ...normalizedNew].slice(0, 12),
          };
        });

        const destinationLabel = usedCloudinary ? ' to Cloudinary CDN' : '';
        const suffix = storageNotice ? ` (${storageNotice})` : '';
        setFeedbackMessage(
          `Uploaded ${uploadedEntries.length} compressed car photo${uploadedEntries.length > 1 ? 's' : ''}${destinationLabel}. Click "${formState.id ? 'Save Changes' : 'Add Car to Fleet'}" below to publish ${uploadedEntries.length > 1 ? 'them' : 'it'} on the website.${suffix}`,
        );
      }

      if (failedMessages.length > 0) {
        setErrorBanner(failedMessages[0]);
      }
    } finally {
      setUploadingPhotos(false);
      setUploadProgressText(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function handleRemoveStockPhotos() {
    setFormState((prev) => {
      const next = prev.photos.filter((p) => !p.url.startsWith('/src/assets/'));
      if (next.length > 0 && !next.some((p) => p.isPrimary)) {
        next[0] = { ...next[0], isPrimary: true };
      }
      return { ...prev, photos: next };
    });
  }

  function handleRemoveBrokenPhotos() {
    setFormState((prev) => {
      const next = prev.photos.filter(
        (p) => !brokenPhotoUrls[p.url] && !p.url.startsWith('/assets/uploads/'),
      );
      if (next.length > 0 && !next.some((p) => p.isPrimary)) {
        next[0] = { ...next[0], isPrimary: true };
      }
      return { ...prev, photos: next };
    });
    setFeedbackMessage(
      'Removed expired local upload links. Upload fresh car photos below (saved permanently to Cloudinary CDN) and click "Save Changes".',
    );
  }

  function handleAddPhoto(urlInput: string, category: PhotoCategory) {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!isSafePhotoUrl(trimmed)) {
      setErrorBanner('Photo URLs must start with https:// or /assets/.');
      return;
    }
    if (formState.photos.length >= 12) {
      setErrorBanner('Each vehicle can store up to 12 photos.');
      return;
    }
    setErrorBanner(null);
    setFormState((prev) => {
      const hasPrimary = prev.photos.some((p) => p.isPrimary);
      return {
        ...prev,
        photos: [
          ...prev.photos,
          { url: trimmed, category, isPrimary: !hasPrimary },
        ],
      };
    });
    setNewPhotoUrl('');
  }

  function handleSetPrimaryPhoto(index: number) {
    setFormState((prev) => ({
      ...prev,
      photos: prev.photos.map((photo, idx) => ({
        ...photo,
        isPrimary: idx === index,
      })),
    }));
  }

  function handleRemovePhoto(index: number) {
    setFormState((prev) => {
      const next = prev.photos.filter((_, idx) => idx !== index);
      if (next.length > 0 && !next.some((p) => p.isPrimary)) {
        next[0] = { ...next[0], isPrimary: true };
      }
      return { ...prev, photos: next };
    });
  }

  async function handleSaveVehicle(e: React.FormEvent) {
    e.preventDefault();
    setErrorBanner(null);
    setFeedbackMessage(null);

    const make = sanitizeText(formState.make, 60);
    const model = sanitizeText(formState.model, 80);
    if (!make || !model) {
      setErrorBanner('Vehicle make and model are required.');
      return;
    }
    if (formState.mileageMaxKmpl < formState.mileageMinKmpl) {
      setErrorBanner('Maximum mileage must be greater than or equal to minimum mileage.');
      return;
    }

    const trimmedLiveTrackingUrl = formState.liveTrackingUrl.trim();
    if (trimmedLiveTrackingUrl && !/^https:\/\/.+/i.test(trimmedLiveTrackingUrl)) {
      setErrorBanner('Live Tracking Share URL must start with https://.');
      return;
    }

    const primaryPhoto = formState.photos.find((p) => p.isPrimary) ?? formState.photos[0];
    const primaryPhotoUrl = primaryPhoto ? primaryPhoto.url : '';

    const payload = {
      make,
      model,
      category: formState.category,
      pickupLocation: sanitizeText(formState.pickupLocation, 140),
      ratePer24Hours: Math.max(500, Math.min(50000, Number(formState.ratePer24Hours) || 2000)),
      mileageMinKmpl: Math.max(5, Math.min(50, Number(formState.mileageMinKmpl) || 15)),
      mileageMaxKmpl: Math.max(5, Math.min(50, Number(formState.mileageMaxKmpl) || 18)),
      includedKmPer24Hours: Math.max(
        50,
        Math.min(2000, Number(formState.includedKmPer24Hours) || 300),
      ),
      excessKmRate: Math.max(1, Math.min(100, Number(formState.excessKmRate) || 7)),
      extraHourRate: Math.max(50, Math.min(5000, Number(formState.extraHourRate) || 400)),
      seatingCapacity: Math.max(0, Math.min(12, Number(formState.seatingCapacity) || 0)),
      transmission: formState.transmission,
      fuelType: formState.fuelType,
      published: formState.published,
      primaryPhotoUrl,
      photos: formState.photos.slice(0, 12),
      notes: sanitizeText(formState.notes, 400),
      liveTrackingUrl: trimmedLiveTrackingUrl.slice(0, 500),
      totalUnits: Math.max(1, Math.min(50, Math.round(Number(formState.totalUnits) || 1))),
      updatedAt: serverTimestamp(),
    };

    setSavingVehicle(true);
    try {
      if (formState.id) {
        await updateDoc(doc(db, 'vehicles', formState.id), payload);
        setFeedbackMessage(`Updated ${make} ${model}.`);
      } else {
        const newId = generateSafeDocId(`${make}-${model}`.toLowerCase());
        await setDoc(doc(db, 'vehicles', newId), {
          ...payload,
          createdAt: serverTimestamp(),
        });
        setFeedbackMessage(
          `Added ${make} ${model}${formState.published ? ' (Published live)' : ' (Saved as draft)'}.`,
        );
      }
      setFormState(emptyVehicleForm());
      await loadVehicles();
      onVehiclesChanged();
    } catch (error) {
      try {
        handleFirestoreError(
          error,
          formState.id ? OperationType.UPDATE : OperationType.CREATE,
          formState.id ? `vehicles/${formState.id}` : 'vehicles',
        );
      } catch {
        setErrorBanner('Could not save vehicle record. Please check all fields.');
      }
    } finally {
      setSavingVehicle(false);
    }
  }

  async function handleTogglePublish(vehicle: VehicleRecord) {
    setErrorBanner(null);
    setFeedbackMessage(null);
    try {
      await updateDoc(doc(db, 'vehicles', vehicle.id), {
        published: !vehicle.published,
        updatedAt: serverTimestamp(),
      });
      setFeedbackMessage(
        `${vehicle.make} ${vehicle.model} is now ${!vehicle.published ? 'Published on Homepage' : 'Hidden Draft'}.`,
      );
      await loadVehicles();
      onVehiclesChanged();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, `vehicles/${vehicle.id}`);
      } catch {
        setErrorBanner('Failed to toggle publish status.');
      }
    }
  }

  async function handleDeleteVehicle(vehicleId: string) {
    setErrorBanner(null);
    setFeedbackMessage(null);
    try {
      await deleteDoc(doc(db, 'vehicles', vehicleId));
      setConfirmDeleteVehicleId(null);
      if (formState.id === vehicleId) {
        setFormState(emptyVehicleForm());
      }
      setFeedbackMessage('Car permanently deleted from fleet inventory.');
      await loadVehicles();
      onVehiclesChanged();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.DELETE, `vehicles/${vehicleId}`);
      } catch {
        setErrorBanner('Could not delete vehicle record.');
      }
    }
  }

  function getDefaultAvailableAfterValue(existing?: string): string {
    if (existing && !Number.isNaN(Date.parse(existing))) return existing;
    const d = new Date(Date.now() + 3 * 60 * 60 * 1000);
    d.setMinutes(0, 0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  async function handleUpdateVehicleAvailability(
    vehicle: VehicleRecord,
    nextStatus: VehicleAvailabilityStatus,
    afterDateTime: string = '',
    note: string = '',
  ) {
    if (nextStatus === 'available_after' && !afterDateTime) {
      setErrorBanner('Please choose the exact date and time when this car becomes available.');
      return;
    }

    setSavingAvailabilityId(vehicle.id);
    setErrorBanner(null);
    setFeedbackMessage(null);
    try {
      const cleanAfter = nextStatus === 'available_after' ? sanitizeText(afterDateTime, 40) : '';
      const cleanNote = sanitizeText(note, 160);
      await updateDoc(doc(db, 'vehicles', vehicle.id), {
        availabilityStatus: nextStatus,
        availableAfterDateTime: cleanAfter,
        availabilityNote: cleanNote,
        availabilityUpdatedAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
      setEditingAvailabilityId(null);
      const statusText =
        nextStatus === 'available'
          ? 'Available Now'
          : nextStatus === 'unavailable'
            ? 'Unavailable Today'
            : `Available after ${formatFriendlyDateTime(cleanAfter)}`;
      setFeedbackMessage(
        `${vehicle.make} ${vehicle.model} marked as "${statusText}" — live on website & AI bot.`,
      );
      await loadVehicles();
      onVehiclesChanged();
    } catch (error) {
      try {
        handleFirestoreError(error, OperationType.UPDATE, `vehicles/${vehicle.id}`);
      } catch {
        setErrorBanner('Could not update daily availability status. Please try again.');
      }
    } finally {
      setSavingAvailabilityId(null);
    }
  }

  const filteredVehicles = useMemo(() => {
    const term = fleetSearch.trim().toLowerCase();
    if (!term) return vehicles;
    return vehicles.filter(
      (v) =>
        v.make.toLowerCase().includes(term) ||
        v.model.toLowerCase().includes(term) ||
        v.category.toLowerCase().includes(term),
    );
  }, [vehicles, fleetSearch]);

  const filteredEnquiries = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return enquiries.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!term) return true;
      return (
        item.referenceCode.toLowerCase().includes(term) ||
        item.customerName.toLowerCase().includes(term) ||
        item.customerPhone.toLowerCase().includes(term) ||
        item.vehiclePreference.toLowerCase().includes(term)
      );
    });
  }, [enquiries, statusFilter, searchTerm]);

  const dashboardMetrics = useMemo(() => {
    const totalCars = vehicles.length;
    const publishedCars = vehicles.filter((v) => v.published).length;
    const publishedPct = totalCars > 0 ? Math.round((publishedCars / totalCars) * 100) : 0;
    const minRate =
      vehicles.length > 0 ? Math.min(...vehicles.map((v) => v.ratePer24Hours)) : 2000;
    const confirmedCount = enquiries.filter((e) => e.status === 'confirmed').length;
    const confirmedPct =
      enquiries.length > 0 ? Math.round((confirmedCount / enquiries.length) * 100) : 0;

    return {
      totalCars,
      publishedCars,
      publishedPct,
      minRate,
      totalEnquiries: enquiries.length,
      newEnquiries: enquiries.filter((e) => e.status === 'new').length,
      confirmedCount,
      confirmedPct,
    };
  }, [vehicles, enquiries]);

  // Private Centered Obsidian & Warm Amber Admin Login & 2FA Gate
  if (!authReady || checkingRole || !user || !isAdminUser || !is2FAVerified) {
    return (
      <div className="min-h-screen bg-[#050403] text-[#FAF7F2] relative overflow-hidden flex items-center justify-center px-4 py-12">
        {/* Warm ambient burnt-orange horizon & spotlight glows */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 left-1/2 -translate-x-1/2 w-[min(920px,95vw)] h-[360px] rounded-full opacity-75"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(255,138,43,0.34) 0%, rgba(201,72,8,0.12) 48%, rgba(5,4,3,0) 75%)',
            filter: 'blur(36px)',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-36 left-1/2 -translate-x-1/2 w-[min(1100px,105vw)] h-[320px] rounded-full opacity-80"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(242,107,29,0.42) 0%, rgba(160,54,8,0.16) 50%, rgba(5,4,3,0) 76%)',
            filter: 'blur(40px)',
          }}
        />

        {/* Centered Obsidian Featured Login Card */}
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10 w-full max-w-[440px]"
        >
          <div className="relative obsidian-bento-featured rounded-3xl p-8 sm:p-9 overflow-hidden">
            {!authReady || checkingRole ? (
              <div className="relative py-12 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[#FF8A2B] flex items-center justify-center mx-auto">
                  <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-[#D6CBC0]">
                  Verifying administrator session...
                </p>
              </div>
            ) : !user && resetView !== 'login' ? (
              <div className="relative">
                <div className="mb-6">
                  <GunaLogoMark inverted />
                </div>

                <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#FAF7F2]">
                  Reset <span className="text-[#FF8A2B]">Password</span>
                </h1>
                <p className="mt-1.5 text-xs sm:text-sm text-[#A89E96] leading-relaxed">
                  {resetView === 'request'
                    ? 'Enter your authorized admin Gmail to receive a 6-digit verification code via Gmail SMTP.'
                    : resetView === 'verify-otp'
                      ? `Enter the 6-digit code sent to ${resetEmail}.`
                      : resetView === 'oob'
                        ? `Choose a new password for ${resetEmail || 'your admin account'}.`
                        : 'Verification complete.'}
                </p>

                {resetError && (
                  <div
                    role="alert"
                    className="mt-5 rounded-2xl bg-red-500/15 border border-red-400/30 px-3.5 py-2.5 text-xs text-red-200 leading-relaxed"
                  >
                    {resetError}
                  </div>
                )}

                {resetNotice && (
                  <div className="mt-5 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 px-3.5 py-2.5 text-xs text-emerald-100 leading-relaxed">
                    {resetNotice}
                  </div>
                )}

                {resetView === 'request' && (
                  <form onSubmit={handleRequestResetOtp} className="mt-6 space-y-4">
                    <div>
                      <label
                        htmlFor="reset-admin-email"
                        className="block text-xs font-medium text-[#E7DED4] mb-1.5"
                      >
                        Admin Gmail Address
                      </label>
                      <div className="relative">
                        <Mail
                          className="w-4 h-4 text-[#8F857D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          id="reset-admin-email"
                          type="email"
                          required
                          value={resetEmail}
                          onChange={(e) => setResetEmail(e.target.value)}
                          placeholder="Enter your email"
                          className="obsidian-input w-full h-11 pl-10 pr-3.5 text-sm rounded-xl"
                        />
                      </div>
                    </div>

                    <motion.button
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.99 }}
                      type="submit"
                      disabled={resetBusy}
                      className="btn-amber-pill w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold disabled:opacity-60 cursor-pointer"
                    >
                      <span>{resetBusy ? 'Sending Code...' : 'Send Reset Code'}</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </motion.button>
                  </form>
                )}

                {resetView === 'verify-otp' && (
                  <form onSubmit={handleVerifyResetOtp} className="mt-6 space-y-4">
                    <div>
                      <label
                        htmlFor="reset-gmail-otp"
                        className="block text-xs font-medium text-[#E7DED4] mb-1.5"
                      >
                        6-Digit Gmail Verification Code
                      </label>
                      <input
                        id="reset-gmail-otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        autoFocus
                        required
                        maxLength={6}
                        value={resetOtp}
                        onChange={(e) =>
                          setResetOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder="000000"
                        className="obsidian-input w-full h-12 px-4 text-center text-lg font-mono tracking-[0.35em] rounded-xl"
                      />
                    </div>

                    <motion.button
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.99 }}
                      type="submit"
                      disabled={resetBusy || resetOtp.length !== 6}
                      className="btn-amber-pill w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      <span>{resetBusy ? 'Verifying...' : 'Verify Gmail Code'}</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </motion.button>

                    <button
                      type="button"
                      disabled={resetBusy}
                      onClick={() => {
                        setResetError(null);
                        setResetNotice(null);
                        setResetView('request');
                      }}
                      className="w-full text-xs text-[#FFB86C] hover:underline font-medium cursor-pointer"
                    >
                      Didn&apos;t receive a code? Send again
                    </button>
                  </form>
                )}

                {resetView === 'oob' && (
                  <form onSubmit={handleConfirmOobNewPassword} className="mt-6 space-y-4">
                    <div>
                      <label
                        htmlFor="reset-new-password"
                        className="block text-xs font-medium text-[#E7DED4] mb-1.5"
                      >
                        New Password
                      </label>
                      <input
                        id="reset-new-password"
                        type="password"
                        required
                        minLength={8}
                        value={resetNewPassword}
                        onChange={(e) => setResetNewPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="obsidian-input w-full h-11 px-3.5 text-sm rounded-xl"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reset-confirm-password"
                        className="block text-xs font-medium text-[#E7DED4] mb-1.5"
                      >
                        Confirm New Password
                      </label>
                      <input
                        id="reset-confirm-password"
                        type="password"
                        required
                        minLength={8}
                        value={resetConfirmPassword}
                        onChange={(e) => setResetConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className="obsidian-input w-full h-11 px-3.5 text-sm rounded-xl"
                      />
                    </div>
                    <motion.button
                      whileHover={{ y: -1 }}
                      whileTap={{ scale: 0.99 }}
                      type="submit"
                      disabled={resetBusy}
                      className="btn-amber-pill w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      <span>{resetBusy ? 'Updating...' : 'Update Password'}</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </motion.button>
                  </form>
                )}

                {resetView === 'done' && (
                  <div className="mt-6">
                    <button
                      type="button"
                      onClick={() => {
                        setResetError(null);
                        setResetNotice(null);
                        setResetView('login');
                      }}
                      className="btn-amber-pill w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer"
                    >
                      <span>Return to Admin Login</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

                <div className="mt-6 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setResetError(null);
                      setResetNotice(null);
                      setResetView('login');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A89E96] hover:text-[#FFB86C] transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Back to Admin Login</span>
                  </button>
                </div>
              </div>
            ) : !user ? (
              <div className="relative">
                <div className="mb-6">
                  <GunaLogoMark inverted />
                </div>

                <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#FAF7F2]">
                  Admin <span className="text-[#FF8A2B]">Login</span>
                </h1>
                <p className="mt-1.5 text-xs sm:text-sm text-[#A89E96]">
                  Sign in to access your private workspace
                </p>

                {authError && (
                  <div
                    role="alert"
                    className="mt-5 rounded-2xl bg-red-500/15 border border-red-400/30 px-3.5 py-2.5 text-xs text-red-200"
                  >
                    {authError}
                  </div>
                )}

                {/* Primary Recommended Google Sign-In */}
                <div className="mt-6 space-y-2.5">
                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.99 }}
                    type="button"
                    disabled={signingIn}
                    onClick={() => void handleGoogleSignIn()}
                    className="btn-amber-pill w-full h-12 inline-flex items-center justify-center gap-2.5 text-sm font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0 shadow-sm">
                      <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#EA4335"
                          d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.8-5.4 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                        />
                        <path
                          fill="#34A853"
                          d="M3.5 7.3l3.2 2.3C7.6 7.5 9.6 6 12 6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 8.2 2.4 5 4.5 3.5 7.3z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M12 21.6c2.5 0 4.7-.8 6.3-2.3l-2.9-2.4c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.4c1.6 3.2 4.9 5.4 8.8 5.4z"
                        />
                        <path
                          fill="#4285F4"
                          d="M21.2 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.4c-.3 1.4-1.1 2.4-2.1 3.1l2.9 2.4c1.7-1.6 3-4.1 3-7.8z"
                        />
                      </svg>
                    </span>
                    <span>{signingIn ? 'Signing In...' : 'Continue with Google'}</span>
                  </motion.button>
                  <p className="text-[11px] text-center text-[#C9BEB2] leading-relaxed px-2">
                    Recommended for authorized admins — no separate website password required.
                  </p>
                </div>

                {/* Divider */}
                <div className="my-5 flex items-center gap-3">
                  <span className="h-px flex-1 bg-white/10" aria-hidden="true" />
                  <span className="text-[11px] font-medium uppercase tracking-widest text-[#8F857D]">
                    Or sign in with email &amp; password
                  </span>
                  <span className="h-px flex-1 bg-white/10" aria-hidden="true" />
                </div>

                <form onSubmit={handleEmailSignIn} className="space-y-4">
                  <div>
                    <label
                      htmlFor="admin-login-email"
                      className="block text-xs font-medium text-[#E7DED4] mb-1.5"
                    >
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail
                        className="w-4 h-4 text-[#8F857D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="admin-login-email"
                        type="email"
                        autoComplete="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="Enter your email"
                        className="obsidian-input w-full h-11 pl-10 pr-3.5 text-sm rounded-xl"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label
                        htmlFor="admin-login-password"
                        className="block text-xs font-medium text-[#E7DED4]"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setResetEmail(loginEmail.trim());
                          setResetError(null);
                          setResetNotice(null);
                          setResetView('request');
                        }}
                        className="text-xs font-medium text-[#FF8A2B] hover:text-[#FFB86C] transition-colors cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock
                        className="w-4 h-4 text-[#8F857D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="admin-login-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="••••••••"
                        className="obsidian-input w-full h-11 pl-10 pr-10 text-sm rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8F857D] hover:text-[#FAF7F2] transition-colors cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <Eye className="w-4 h-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.99 }}
                    type="submit"
                    disabled={signingIn}
                    className="btn-obsidian-pill mt-2 w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold disabled:opacity-60 cursor-pointer"
                  >
                    <span>{signingIn ? 'Signing In...' : 'Sign In with Email'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </motion.button>
                </form>

                <div className="mt-6 text-center">
                  <button
                    type="button"
                    onClick={onBackToHome}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#A89E96] hover:text-[#FFB86C] transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Back to Website</span>
                  </button>
                </div>
              </div>
            ) : !isAdminUser ? (
              <div className="relative text-center">
                <div className="w-12 h-12 rounded-2xl bg-red-500/15 border border-red-400/30 text-red-400 flex items-center justify-center mx-auto mb-5">
                  <ShieldAlert className="w-6 h-6" aria-hidden="true" />
                </div>
                <h1 className="text-2xl font-bold text-[#FAF7F2] tracking-tight">Access Denied</h1>
                <p className="mt-2 text-sm text-[#A89E96] leading-relaxed">
                  Signed in as <strong className="text-[#FAF7F2]">{user.email}</strong>. This account
                  is not authorized for admin access.
                </p>
                <div className="mt-6 flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="btn-amber-pill flex-1 h-11 text-sm font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Switch Account
                  </button>
                  <button
                    type="button"
                    onClick={onBackToHome}
                    className="btn-obsidian-pill flex-1 h-11 text-sm font-medium whitespace-nowrap cursor-pointer"
                  >
                    Back to Website
                  </button>
                </div>
              </div>
            ) : (
              <div className="relative">
                <div className="mb-6">
                  <GunaLogoMark inverted />
                </div>

                <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-[#FAF7F2]">
                  Two-Factor <span className="text-[#FF8A2B]">Verification</span>
                </h1>
                <p className="mt-1.5 text-xs sm:text-sm text-[#A89E96] leading-relaxed">
                  {useBackupMode
                    ? 'Enter one of your single-use backup recovery codes (XXXX-XXXX).'
                    : 'Enter the 6-digit code from your authenticator app to unlock the admin console.'}
                </p>

                {totpError && (
                  <div
                    role="alert"
                    className="mt-5 rounded-2xl bg-red-500/15 border border-red-400/30 px-3.5 py-2.5 text-xs text-red-200"
                  >
                    {totpError}
                  </div>
                )}

                <form onSubmit={handleVerifyLogin2FA} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="admin-2fa-code"
                      className="block text-xs font-medium text-[#E7DED4] mb-1.5"
                    >
                      {useBackupMode ? 'Backup Recovery Code' : '6-Digit Authenticator Code'}
                    </label>
                    <input
                      id="admin-2fa-code"
                      type="text"
                      inputMode={useBackupMode ? 'text' : 'numeric'}
                      autoComplete="one-time-code"
                      autoFocus
                      required
                      maxLength={useBackupMode ? 12 : 6}
                      value={totpInput}
                      onChange={(e) =>
                        setTotpInput(
                          useBackupMode
                            ? e.target.value.toUpperCase()
                            : e.target.value.replace(/\D/g, '').slice(0, 6),
                        )
                      }
                      placeholder={useBackupMode ? 'XXXX-XXXX' : '000000'}
                      className="obsidian-input w-full h-12 px-4 text-center text-lg font-mono tracking-[0.35em] rounded-xl"
                    />
                  </div>

                  <motion.button
                    whileHover={{ y: -1 }}
                    whileTap={{ scale: 0.99 }}
                    type="submit"
                    disabled={verifying2FA || (!useBackupMode && totpInput.length !== 6)}
                    className="btn-amber-pill w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <span>{verifying2FA ? 'Verifying...' : 'Verify & Continue'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </motion.button>
                </form>

                <div className="mt-5 flex items-center justify-between gap-3 pt-4 border-t border-white/[0.08] text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setUseBackupMode((v) => !v);
                      setTotpInput('');
                      setTotpError(null);
                    }}
                    className="text-[#FFB86C] hover:underline font-medium cursor-pointer"
                  >
                    {useBackupMode ? 'Use 6-digit authenticator code' : 'Use a backup code'}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="text-[#A89E96] hover:text-[#FAF7F2] transition-colors cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    );
  }

  // Authenticated Private Admin Workspace
  return (
    <div className="min-h-screen bg-[#050403] text-[#FAF7F2] relative">
      {/* Subtle top ambient amber glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 left-1/2 -translate-x-1/2 w-[min(920px,95vw)] h-[280px] rounded-full bg-[#F26B1D]/14 blur-[130px]"
      />

      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#080604]/92 backdrop-blur-md border-b border-[#FF8A2B]/15">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={onBackToHome}
              className="flex items-center gap-2 cursor-pointer shrink-0"
              aria-label="Return to GUNA Homepage"
            >
              <GunaLogoMark inverted />
            </button>
            <span className="hidden sm:inline-block h-5 w-px bg-white/15" aria-hidden="true" />
            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF8A2B] truncate">
              <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Private Admin Console</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                document
                  .getElementById('live-gps-panel')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                void fetchLiveGpsTelemetry();
              }}
              className="btn-obsidian-pill inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs font-semibold text-[#FFD29D] hover:text-white whitespace-nowrap cursor-pointer"
            >
              <Navigation className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
              <span>Live GPS</span>
              {gpsVehicles.length > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 tabular-nums">
                  {gpsVehicles.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onBackToHome}
              className="btn-obsidian-pill hidden md:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
              <span>Public Website</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="btn-obsidian-pill inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-7xl mx-auto px-6 py-10 space-y-8">
        {/* Workspace Header & Tab Switcher */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5">
          <div>
            <p className="text-xs font-medium text-[#8F857D]">
              Verified Admin: <span className="text-[#E7DED4]">{user.email}</span>
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#FAF7F2] tracking-tight mt-1">
              Car Fleet &amp; Enquiries{' '}
              <span className="text-[#8F857D]">Control Center</span>
            </h1>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1.5 p-1.5 bg-[#0C0907] border border-[#FF8A2B]/18 rounded-full self-start md:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab('fleet')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'fleet'
                  ? 'btn-amber-pill'
                  : 'text-[#A89E96] hover:text-[#FAF7F2]'
              }`}
            >
              <Car className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Manage Cars ({vehicles.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('enquiries')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'enquiries'
                  ? 'btn-amber-pill'
                  : 'text-[#A89E96] hover:text-[#FAF7F2]'
              }`}
            >
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Enquiries ({enquiries.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'security'
                  ? 'btn-amber-pill'
                  : 'text-[#A89E96] hover:text-[#FAF7F2]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Security (2FA)</span>
            </button>
          </div>
        </div>

        {/* Animated Obsidian & Amber Live KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatsCard
            title="Total Fleet Cars"
            value={dashboardMetrics.totalCars}
            change={dashboardMetrics.publishedPct}
            changeSuffix="% live"
            icon={Car}
            gradient="from-[#FF9D42] via-[#F26B1D] to-[#C94808]"
          />
          <StatsCard
            title="Published on Site"
            value={dashboardMetrics.publishedCars}
            change={dashboardMetrics.totalCars - dashboardMetrics.publishedCars}
            changeSuffix=" drafts"
            icon={ShoppingBag}
            gradient="from-emerald-500 to-teal-600"
          />
          <StatsCard
            title="Customer Enquiries"
            value={dashboardMetrics.totalEnquiries}
            change={dashboardMetrics.newEnquiries}
            changeSuffix=" new"
            icon={Users}
            gradient="from-amber-500 to-orange-600"
          />
          <StatsCard
            title="Starting 24h Rate"
            value={formatINR(dashboardMetrics.minRate)}
            change={dashboardMetrics.confirmedPct}
            changeSuffix="% confirmed"
            icon={IndianRupee}
            gradient="from-[#E86614] to-[#9E3506]"
          />
        </div>

        {/* Festival / Seasonal Offer Banner Control Card */}
        <section
          id="offer-banner-panel"
          aria-label="Festival Offer Banner Settings"
          className="obsidian-bento-glow rounded-3xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[#FF8A2B] flex items-center justify-center shrink-0 shadow-[0_0_20px_-6px_rgba(242,107,29,0.55)]">
                <Megaphone className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold text-[#FF9A3C] tracking-wide">
                    Storefront Announcement Strip
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                      offerBannerEnabled
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                        : 'bg-white/10 text-[#A89E96] border-white/15'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        offerBannerEnabled ? 'bg-emerald-400' : 'bg-[#8F857D]'
                      }`}
                    />
                    <span>{offerBannerEnabled ? 'Enabled' : 'Disabled'}</span>
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-[#FAF7F2] mt-0.5">
                  Festival Offer Banner
                </h2>
                <p className="text-xs text-[#A89E96] mt-0.5">
                  Toggle the top announcement bar on the storefront and customize the seasonal promo
                  text anytime.
                </p>
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={offerBannerEnabled}
              onClick={() => setOfferBannerEnabled((prev) => !prev)}
              className={`relative inline-flex h-8 w-14 items-center rounded-full border transition-colors shrink-0 cursor-pointer ${
                offerBannerEnabled
                  ? 'bg-[#FF8A2B] border-[#FFB86C]/60'
                  : 'bg-[#1B1714] border-white/20'
              }`}
              aria-label="Toggle Festival Offer Banner"
            >
              <span
                className={`inline-block h-6 w-6 transform rounded-full bg-[#070707] shadow transition-transform ${
                  offerBannerEnabled ? 'translate-x-7' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          <form onSubmit={(e) => void handleSaveOfferBanner(e)} className="space-y-3">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-8">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="admin-offer-banner-message"
                    className="text-xs font-semibold text-[#D6CBC0]"
                  >
                    Banner Message
                  </label>
                  <span className="text-[11px] font-mono text-[#8F857D]">
                    {offerBannerMessage.length}/220
                  </span>
                </div>
                <input
                  id="admin-offer-banner-message"
                  type="text"
                  maxLength={220}
                  value={offerBannerMessage}
                  onChange={(e) => setOfferBannerMessage(e.target.value)}
                  placeholder={DEFAULT_OFFER_BANNER.message}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#070707] border border-white/[0.14] text-sm text-[#FAF7F2] placeholder:text-[#6E655D] focus:outline-none focus:border-[#FF8A2B] transition-colors"
                />
              </div>

              <div className="lg:col-span-2">
                <label
                  htmlFor="admin-offer-banner-cta"
                  className="block text-xs font-semibold text-[#D6CBC0] mb-1.5"
                >
                  Button Label
                </label>
                <input
                  id="admin-offer-banner-cta"
                  type="text"
                  maxLength={32}
                  value={offerBannerCta}
                  onChange={(e) => setOfferBannerCta(e.target.value)}
                  placeholder="Book Now"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#070707] border border-white/[0.14] text-sm text-[#FAF7F2] placeholder:text-[#6E655D] focus:outline-none focus:border-[#FF8A2B] transition-colors"
                />
              </div>

              <div className="lg:col-span-2">
                <button
                  type="submit"
                  disabled={savingOfferBanner}
                  className="btn-amber-pill w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {savingOfferBanner ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Save Banner</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {offerBannerEnabled && (
              <div className="rounded-xl bg-[#070707] border border-[#FF8A2B]/30 px-3.5 py-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8F857D]">
                  Live Preview
                </span>
                <span className="text-xs font-semibold text-[#FFB86C]">
                  {offerBannerMessage.trim() || DEFAULT_OFFER_BANNER.message}
                </span>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-[#FF8A2B] text-[#070707]">
                  {(offerBannerCta.trim() || DEFAULT_OFFER_BANNER.ctaLabel).replace(
                    /\s*→\s*$/,
                    '',
                  )}{' '}
                  →
                </span>
              </div>
            )}
          </form>
        </section>

        {/* Always-On Live Fleet GPS Tracking (WheelsEye Pull API v1 + Per-Car Share Links) */}
        <section
          id="live-gps-panel"
          aria-label="Live Fleet GPS Tracking"
          className="obsidian-bento-glow rounded-3xl p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 text-[#FF8A2B] flex items-center justify-center shrink-0 shadow-[0_0_20px_-6px_rgba(242,107,29,0.55)]">
                <Navigation className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-semibold text-[#FF9A3C] tracking-wide">
                    Always-On Fleet Telemetry
                  </p>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span>Auto-refreshes every 30s</span>
                  </span>
                </div>
                <h2 className="text-base sm:text-lg font-bold text-[#FAF7F2] mt-0.5">
                  Live Fleet GPS Tracking (WheelsEye)
                </h2>
                <p className="text-xs text-[#A89E96] mt-0.5">
                  {gpsLastFetchedAt
                    ? `Last synced ${formatFriendlyDateTime(gpsLastFetchedAt)}`
                    : 'Live vehicle speed, ignition, address & Google Maps pins without OTP logins.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void fetchLiveGpsTelemetry()}
              disabled={gpsLoading}
              className="btn-obsidian-pill inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold whitespace-nowrap self-start sm:self-auto cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#FF8A2B] ${gpsLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{gpsLoading ? 'Syncing GPS...' : 'Refresh Now'}</span>
            </button>
          </div>

          {gpsError && (
            <div className="rounded-2xl bg-red-500/12 border border-red-400/30 px-4 py-3 text-xs text-red-200 flex flex-wrap items-center justify-between gap-3">
              <span>{gpsError}</span>
              <button
                type="button"
                onClick={() => void fetchLiveGpsTelemetry()}
                className="font-semibold text-[#FFB86C] hover:underline cursor-pointer"
              >
                Retry
              </button>
            </div>
          )}

          {gpsConfigured === false ? (
            <div className="rounded-2xl bg-[#FF8A2B]/10 border border-[#FF8A2B]/30 px-4 py-3.5 text-xs text-[#E7DED4] leading-relaxed">
              <p className="font-semibold text-[#FFB86C]">
                WheelsEye Pull API Token Pending in Render
              </p>
              <p className="mt-1 text-[#C9BEB2]">
                Paste your <code className="px-1.5 py-0.5 rounded bg-black/40 text-[#FFD29D]">WHEELSEYE_ACCESS_TOKEN</code> (and{' '}
                <code className="px-1.5 py-0.5 rounded bg-black/40 text-[#FFD29D]">WHEELSEYE_API_URL</code> if custom) into{' '}
                <strong>Render → Environment</strong> to stream live GPS speed, ignition, and map
                pins automatically every 30 seconds. Meanwhile, use the{' '}
                <strong>Per-Car Live Tracking Share Links</strong> below.
              </p>
            </div>
          ) : gpsConfigured === true && gpsVehicles.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {gpsVehicles.map((item) => {
                const statusStyles =
                  item.status === 'moving'
                    ? 'bg-emerald-500/18 text-emerald-300 border-emerald-400/35'
                    : item.status === 'idle'
                      ? 'bg-amber-500/18 text-amber-300 border-amber-400/35'
                      : 'bg-white/10 text-[#C9BEB2] border-white/15';
                const statusLabel =
                  item.status === 'moving'
                    ? 'Moving'
                    : item.status === 'idle'
                      ? 'Idle'
                      : 'Parked';
                const hasCoords = item.latitude !== null && item.longitude !== null;
                const mapPinUrl = hasCoords
                  ? `https://www.google.com/maps?q=${encodeURIComponent(`${item.latitude},${item.longitude}`)}`
                  : null;

                return (
                  <div
                    key={item.vehicleNumber}
                    className="rounded-2xl bg-[#0B0806]/90 border border-[#FF8A2B]/20 p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-[#FAF7F2] tracking-wide truncate">
                          {item.vehicleNumber}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusStyles}`}
                        >
                          {statusLabel}
                        </span>
                      </div>

                      <div className="flex items-center gap-4 text-xs text-[#D6CBC0] tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <Gauge className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
                          <span>{item.speedKmh} km/h</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Power
                            className={`w-3.5 h-3.5 ${
                              item.ignition === 'ON' ? 'text-emerald-400' : 'text-[#8F857D]'
                            }`}
                            aria-hidden="true"
                          />
                          <span>Ignition {item.ignition}</span>
                        </span>
                      </div>

                      <p className="text-xs text-[#A89E96] flex items-start gap-1.5 leading-relaxed">
                        <MapPin className="w-3.5 h-3.5 text-[#FF8A2B] shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{item.address || 'Location address unavailable'}</span>
                      </p>
                    </div>

                    <div className="pt-2 border-t border-white/[0.08] flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#8F857D] truncate">
                        {item.lastUpdated
                          ? formatFriendlyDateTime(item.lastUpdated) || item.lastUpdated
                          : 'Just now'}
                      </span>
                      {mapPinUrl && (
                        <a
                          href={mapPinUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-amber-pill inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0"
                        >
                          <span>View Live Map Pin</span>
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : gpsConfigured === true && !gpsLoading && !gpsError ? (
            <div className="rounded-2xl bg-[#0B0806]/80 border border-white/10 px-4 py-3 text-xs text-[#A89E96]">
              Connected to WheelsEye Pull API. Waiting for active vehicle telemetry records.
            </div>
          ) : null}

          {/* Backup Method: Per-Car Direct Live Share Links */}
          <div className="pt-4 border-t border-white/[0.08]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <p className="text-xs font-semibold text-[#E7DED4]">
                Per-Car Live Tracking Share Links (Backup — No OTP Required)
              </p>
              <span className="text-[11px] text-[#8F857D]">
                Edit any car below to paste its WheelsEye share link
              </span>
            </div>

            {vehicles.some((v) => v.liveTrackingUrl && /^https:\/\/.+/i.test(v.liveTrackingUrl)) ? (
              <div className="flex flex-wrap gap-2">
                {vehicles
                  .filter((v) => v.liveTrackingUrl && /^https:\/\/.+/i.test(v.liveTrackingUrl))
                  .map((v) => (
                    <a
                      key={v.id}
                      href={v.liveTrackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-obsidian-pill inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#FFD29D] hover:text-white"
                    >
                      <Navigation className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
                      <span>
                        {v.make} {v.model}
                      </span>
                      <span className="text-[#FF9A3C]">· Track Live</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
                    </a>
                  ))}
              </div>
            ) : (
              <p className="text-xs text-[#8F857D]">
                No per-car share URLs saved yet. Click <strong>Edit</strong> on any car card to add
                its direct WheelsEye live-share URL.
              </p>
            )}
          </div>
        </section>

        {feedbackMessage && (
          <div className="bg-emerald-500/15 border border-emerald-400/30 text-emerald-100 rounded-2xl px-4 py-3 text-sm flex items-center justify-between gap-4">
            <span>{feedbackMessage}</span>
            <button
              type="button"
              onClick={() => setFeedbackMessage(null)}
              className="text-xs font-semibold text-emerald-300 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            className="bg-red-500/15 border border-red-400/30 text-red-100 rounded-2xl px-4 py-3 text-sm flex items-center justify-between gap-4"
          >
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              className="text-xs font-semibold text-red-300 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* TAB 1: CAR FLEET MANAGER (ADD / EDIT / DELETE CARS) */}
        {activeTab === 'fleet' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Car Inventory List */}
            <div className="lg:col-span-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-[#FAF7F2]">Car Inventory</h2>
                <div className="flex items-center gap-2">
                  {vehicles.length === 0 && !loadingVehicles && (
                    <button
                      type="button"
                      disabled={seedingFleet}
                      onClick={() => void handleInitializeConfirmedFleet()}
                      className="btn-obsidian-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      <Car className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
                      <span>
                        {seedingFleet ? 'Loading 7 Cars...' : 'Load 7 GUNA Cars'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={startAddingNewCar}
                    className="btn-amber-pill inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Add New Car</span>
                  </button>
                </div>
              </div>

              {/* Fleet Search Bar */}
              <div className="flex items-center gap-2.5">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-[#8F857D] absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={fleetSearch}
                    onChange={(e) => setFleetSearch(e.target.value)}
                    placeholder="Filter cars by make, model, or category..."
                    className="obsidian-input w-full h-10 pl-10 pr-3 text-sm rounded-full"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void loadVehicles()}
                  disabled={loadingVehicles}
                  className="btn-obsidian-pill inline-flex items-center justify-center w-10 h-10 cursor-pointer shrink-0"
                  aria-label="Refresh fleet inventory"
                >
                  <RefreshCw
                    className={`w-4 h-4 text-[#FF8A2B] ${loadingVehicles ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                </button>
              </div>

              {loadingVehicles ? (
                <div className="obsidian-bento rounded-3xl p-10 text-center text-sm text-[#A89E96]">
                  Loading fleet records...
                </div>
              ) : filteredVehicles.length === 0 ? (
                <div className="obsidian-bento rounded-3xl p-8 text-center space-y-4">
                  <p className="text-sm font-semibold text-[#FAF7F2]">
                    {vehicles.length === 0
                      ? 'No live cars saved in Firestore yet'
                      : 'No cars match your search'}
                  </p>
                  <p className="text-xs text-[#A89E96] leading-relaxed max-w-md mx-auto">
                    {vehicles.length === 0
                      ? 'Import your 7 GUNA models in one click so you can edit each car and upload real car photos directly from your phone or computer.'
                      : 'Clear the search filter to see all saved cars.'}
                  </p>
                  {vehicles.length === 0 && (
                    <button
                      type="button"
                      onClick={() => void handleInitializeConfirmedFleet()}
                      disabled={seedingFleet}
                      className="btn-amber-pill inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold disabled:opacity-60 cursor-pointer"
                    >
                      <Car className="w-4 h-4" aria-hidden="true" />
                      <span>{seedingFleet ? 'Loading 7 Cars...' : 'Load 7 GUNA Cars to Edit Photos'}</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredVehicles.map((vehicle) => {
                    const avail = evaluateVehicleAvailability(vehicle);
                    const isEditingAvail = editingAvailabilityId === vehicle.id;
                    const isSavingAvail = savingAvailabilityId === vehicle.id;
                    return (
                      <div
                        key={vehicle.id}
                        className={`rounded-3xl p-4 transition-all ${
                          formState.id === vehicle.id
                            ? 'obsidian-bento-featured'
                            : 'obsidian-bento-glow'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="flex items-start gap-3.5 min-w-0">
                            <div className="w-20 h-16 rounded-2xl overflow-hidden bg-[#080604] border border-white/10 shrink-0 flex items-center justify-center relative">
                              {vehicle.primaryPhotoUrl ? (
                                <img
                                  src={
                                    brokenPhotoUrls[vehicle.primaryPhotoUrl]
                                      ? getFallbackStudioPhotoForVehicle(vehicle)
                                      : resolveBackendAssetUrl(vehicle.primaryPhotoUrl)
                                  }
                                  alt={`${vehicle.make} ${vehicle.model} fleet preview`}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={() => {
                                    if (
                                      vehicle.primaryPhotoUrl &&
                                      !brokenPhotoUrls[vehicle.primaryPhotoUrl]
                                    ) {
                                      setBrokenPhotoUrls((prev) => ({
                                        ...prev,
                                        [vehicle.primaryPhotoUrl]: true,
                                      }));
                                    }
                                  }}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Car className="w-6 h-6 text-[#8F857D]" aria-hidden="true" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs text-[#8F857D]">
                                <span
                                  className={
                                    vehicle.published
                                      ? 'text-emerald-400 font-semibold'
                                      : 'text-amber-300 font-semibold'
                                  }
                                >
                                  {vehicle.published ? 'Live on Site' : 'Hidden Draft'}
                                </span>{' '}
                                · {vehicle.category}
                              </p>
                              <h3 className="text-sm font-bold text-[#FAF7F2] truncate mt-0.5">
                                {vehicle.make} {vehicle.model}
                              </h3>
                              <p className="text-xs text-[#FFB86C] font-mono tabular-nums mt-0.5">
                                {formatINR(vehicle.ratePer24Hours)}/24h · Half Day:{' '}
                                {formatINR(calculateHalfDayRate(vehicle.ratePer24Hours))}/12h ·{' '}
                                {vehicle.mileageMinKmpl}–{vehicle.mileageMaxKmpl} km/L · ₹
                                {vehicle.excessKmRate}/km
                              </p>
                              <p className="text-xs text-[#A89E96] mt-1">
                                Seats:{' '}
                                {vehicle.seatingCapacity > 0
                                  ? `${vehicle.seatingCapacity}-Seater`
                                  : 'Pending'}{' '}
                                · {vehicle.transmission} · {vehicle.fuelType} ·{' '}
                                {Math.max(1, Math.round(vehicle.totalUnits || 1))}{' '}
                                {Math.max(1, Math.round(vehicle.totalUnits || 1)) === 1
                                  ? 'Unit'
                                  : 'Units'}
                              </p>
                            </div>
                          </div>

                          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0">
                            <div className="flex flex-wrap items-center gap-2">
                              {vehicle.liveTrackingUrl &&
                                /^https:\/\/.+/i.test(vehicle.liveTrackingUrl) && (
                                  <a
                                    href={vehicle.liveTrackingUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-3 py-1.5 text-xs font-semibold rounded-full bg-[#FF8A2B]/15 text-[#FFB86C] hover:bg-[#FF8A2B]/25 border border-[#FF8A2B]/35 inline-flex items-center gap-1 transition-colors"
                                  >
                                    <Navigation className="w-3 h-3" aria-hidden="true" />
                                    <span>Track Live</span>
                                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                                  </a>
                                )}
                              <button
                                type="button"
                                onClick={() => startEditingVehicle(vehicle)}
                                className="btn-obsidian-pill inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3 text-[#FF8A2B]" aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleTogglePublish(vehicle)}
                                className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                                  vehicle.published
                                    ? 'text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/25'
                                    : 'text-emerald-200 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/25'
                                }`}
                              >
                                {vehicle.published ? 'Hide' : 'Publish'}
                              </button>
                            </div>

                            {confirmDeleteVehicleId === vehicle.id ? (
                              <div className="flex items-center gap-2.5 text-xs pt-1">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteVehicle(vehicle.id)}
                                  className="font-semibold text-red-400 hover:text-red-300 underline cursor-pointer"
                                >
                                  Confirm Delete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteVehicleId(null)}
                                  className="text-[#A89E96] hover:text-[#FAF7F2] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteVehicleId(vehicle.id)}
                                className="inline-flex items-center gap-1 text-xs text-[#8F857D] hover:text-red-400 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                                <span>Delete Car</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Daily Availability Quick Control (Available / Unavailable / Available After Time) */}
                        <div className="mt-3.5 pt-3 border-t border-white/[0.08] space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 font-semibold rounded-full border ${
                                  avail.status === 'available'
                                    ? 'text-emerald-300 bg-emerald-500/15 border-emerald-400/30'
                                    : avail.status === 'unavailable'
                                      ? 'text-red-300 bg-red-500/15 border-red-400/30'
                                      : 'text-amber-200 bg-amber-500/15 border-amber-400/30'
                                }`}
                              >
                                <Clock className="w-3 h-3" aria-hidden="true" />
                                <span>{avail.badgeText}</span>
                              </span>
                              {vehicle.availabilityUpdatedAt && (
                                <span className="text-[11px] text-[#8F857D]">
                                  Updated {formatFriendlyDateTime(vehicle.availabilityUpdatedAt)}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isSavingAvail}
                                onClick={() =>
                                  void handleUpdateVehicleAvailability(vehicle, 'available', '', '')
                                }
                                className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border transition-colors cursor-pointer ${
                                  avail.status === 'available' && !isEditingAvail
                                    ? 'bg-emerald-500 text-white border-emerald-400'
                                    : 'bg-[#080604] text-[#C9BEB2] border-white/10 hover:border-emerald-400/50 hover:text-emerald-300'
                                }`}
                              >
                                Available
                              </button>
                              <button
                                type="button"
                                disabled={isSavingAvail}
                                onClick={() =>
                                  void handleUpdateVehicleAvailability(
                                    vehicle,
                                    'unavailable',
                                    '',
                                    '',
                                  )
                                }
                                className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border transition-colors cursor-pointer ${
                                  avail.status === 'unavailable' && !isEditingAvail
                                    ? 'bg-red-500 text-white border-red-400'
                                    : 'bg-[#080604] text-[#C9BEB2] border-white/10 hover:border-red-400/50 hover:text-red-300'
                                }`}
                              >
                                Unavailable
                              </button>
                              <button
                                type="button"
                                disabled={isSavingAvail}
                                onClick={() => {
                                  if (isEditingAvail) {
                                    setEditingAvailabilityId(null);
                                  } else {
                                    setEditingAvailabilityId(vehicle.id);
                                    setAvailabilityDraftAfter(
                                      getDefaultAvailableAfterValue(vehicle.availableAfterDateTime),
                                    );
                                    setAvailabilityDraftNote(vehicle.availabilityNote || '');
                                  }
                                }}
                                className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border transition-colors cursor-pointer ${
                                  avail.status === 'available_after' || isEditingAvail
                                    ? 'bg-gradient-to-b from-[#FF9D42] to-[#C94808] text-white border-[#FFBE78]/45'
                                    : 'bg-[#080604] text-[#C9BEB2] border-white/10 hover:border-[#FF8A2B]/50 hover:text-[#FFB86C]'
                                }`}
                              >
                                After Time
                              </button>
                            </div>
                          </div>

                          {vehicle.availabilityNote && !isEditingAvail && (
                            <p className="text-[11px] text-[#A89E96]">
                              Status note: {vehicle.availabilityNote}
                            </p>
                          )}

                          {isEditingAvail && (
                            <div className="bg-[#0B0806] border border-[#FF8A2B]/30 rounded-2xl p-3.5 space-y-2.5">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-[11px] font-semibold text-[#FFB86C] mb-1">
                                    Available After (Date &amp; Time) *
                                  </label>
                                  <input
                                    type="datetime-local"
                                    value={availabilityDraftAfter}
                                    onChange={(e) => setAvailabilityDraftAfter(e.target.value)}
                                    className="obsidian-input w-full h-9 px-2.5 text-xs rounded-xl tabular-nums"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[11px] font-semibold text-[#E7DED4] mb-1">
                                    Optional Note (e.g. Returning from Madurai)
                                  </label>
                                  <input
                                    type="text"
                                    maxLength={160}
                                    value={availabilityDraftNote}
                                    onChange={(e) => setAvailabilityDraftNote(e.target.value)}
                                    placeholder="e.g. Returning by 6 PM today"
                                    className="obsidian-input w-full h-9 px-2.5 text-xs rounded-xl"
                                  />
                                </div>
                              </div>
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingAvailabilityId(null)}
                                  className="px-3 py-1 text-xs text-[#A89E96] hover:text-[#FAF7F2] cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={isSavingAvail}
                                  onClick={() =>
                                    void handleUpdateVehicleAvailability(
                                      vehicle,
                                      'available_after',
                                      availabilityDraftAfter,
                                      availabilityDraftNote,
                                    )
                                  }
                                  className="btn-amber-pill px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                                >
                                  {isSavingAvail ? 'Saving...' : 'Save Availability Time'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Add / Edit Car Details & Photo Manager */}
            <div ref={formCardRef} className="lg:col-span-6 obsidian-bento-glow rounded-3xl p-6 sm:p-7">
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
                <div>
                  <h2 className="text-lg font-bold text-[#FAF7F2]">
                    {formState.id ? 'Edit Car Details' : 'Add New Car'}
                  </h2>
                  <p className="text-xs text-[#A89E96] mt-0.5">
                    Add a car, edit rates and specifications, or remove photos below.
                  </p>
                </div>
                {formState.id && (
                  <button
                    type="button"
                    onClick={startAddingNewCar}
                    className="text-xs font-semibold text-[#FF8A2B] hover:text-[#FFB86C] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    + New Blank Car
                  </button>
                )}
              </div>

              {/* Quick Confirmed Preset Loader */}
              <div className="mt-4 pb-4 border-b border-white/[0.08]">
                <label
                  htmlFor="preset-loader"
                  className="block text-xs font-semibold text-[#E7DED4] mb-1.5"
                >
                  Quick-Fill Confirmed GUNA Model Preset (Optional)
                </label>
                <select
                  id="preset-loader"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) applyConfirmedPreset(e.target.value);
                  }}
                  className="obsidian-input w-full h-10 px-3 text-xs rounded-xl"
                >
                  <option value="" className="bg-[#120D0A] text-[#FAF7F2]">Choose a preset model...</option>
                  {CONFIRMED_FLEET_PRESETS.map((p) => (
                    <option key={p.id} value={p.id} className="bg-[#120D0A] text-[#FAF7F2]">
                      {p.make} {p.model} — {formatINR(p.ratePer24Hours)}/24h ({p.mileageMinKmpl}–
                      {p.mileageMaxKmpl} km/L, ₹{p.excessKmRate}/km)
                    </option>
                  ))}
                </select>
              </div>

              <form onSubmit={handleSaveVehicle} className="mt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                      Car Make *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={formState.make}
                      onChange={(e) => setFormState((s) => ({ ...s, make: e.target.value }))}
                      placeholder="e.g. Maruti Suzuki"
                      className="obsidian-input w-full h-10 px-3 text-sm rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                      Car Model *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={formState.model}
                      onChange={(e) => setFormState((s) => ({ ...s, model: e.target.value }))}
                      placeholder="e.g. Ertiga"
                      className="obsidian-input w-full h-10 px-3 text-sm rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                      Category
                    </label>
                    <select
                      value={formState.category}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          category: e.target.value as VehicleCategory,
                        }))
                      }
                      className="obsidian-input w-full h-10 px-3 text-sm rounded-xl"
                    >
                      {VEHICLE_CATEGORIES.map((c) => (
                        <option key={c} value={c} className="bg-[#120D0A] text-[#FAF7F2]">
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                      Pickup Hub
                    </label>
                    <select
                      value={formState.pickupLocation}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, pickupLocation: e.target.value }))
                      }
                      className="obsidian-input w-full h-10 px-3 text-sm rounded-xl"
                    >
                      {PICKUP_LOCATIONS.map((loc) => (
                        <option key={loc} value={loc} className="bg-[#120D0A] text-[#FAF7F2]">
                          {loc}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                      24-Hr Rate (₹)
                    </label>
                    <input
                      type="number"
                      min={500}
                      max={50000}
                      value={formState.ratePer24Hours}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          ratePer24Hours: Number(e.target.value),
                        }))
                      }
                      className="obsidian-input w-full h-10 px-3 text-sm font-mono tabular-nums rounded-xl"
                    />
                    <p className="mt-1 text-[11px] text-[#FFB86C] font-mono tabular-nums">
                      Half Day (12 hrs • 100 km):{' '}
                      {formatINR(calculateHalfDayRate(Number(formState.ratePer24Hours) || 0))} (60%)
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                      Included km
                    </label>
                    <input
                      type="number"
                      min={50}
                      max={2000}
                      value={formState.includedKmPer24Hours}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          includedKmPer24Hours: Number(e.target.value),
                        }))
                      }
                      className="obsidian-input w-full h-10 px-3 text-sm font-mono tabular-nums rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                      Excess (₹/km)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={formState.excessKmRate}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          excessKmRate: Number(e.target.value),
                        }))
                      }
                      className="obsidian-input w-full h-10 px-3 text-sm font-mono tabular-nums rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                      Mileage Min
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={50}
                      value={formState.mileageMinKmpl}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          mileageMinKmpl: Number(e.target.value),
                        }))
                      }
                      className="obsidian-input w-full h-10 px-3 text-sm font-mono tabular-nums rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                      Mileage Max
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={50}
                      value={formState.mileageMaxKmpl}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          mileageMaxKmpl: Number(e.target.value),
                        }))
                      }
                      className="obsidian-input w-full h-10 px-3 text-sm font-mono tabular-nums rounded-xl"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="vehicle-total-units"
                      className="block text-xs font-semibold text-[#E7DED4] mb-1"
                    >
                      Total Fleet Units
                    </label>
                    <input
                      id="vehicle-total-units"
                      type="number"
                      min={1}
                      max={50}
                      value={formState.totalUnits}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          totalUnits: Number(e.target.value),
                        }))
                      }
                      className="obsidian-input w-full h-10 px-3 text-sm font-mono tabular-nums rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                      Seating
                    </label>
                    <select
                      value={formState.seatingCapacity}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          seatingCapacity: Number(e.target.value),
                        }))
                      }
                      className="obsidian-input w-full h-10 px-3 text-xs rounded-xl"
                    >
                      <option value={0} className="bg-[#120D0A] text-[#FAF7F2]">Pending Confirmation</option>
                      <option value={5} className="bg-[#120D0A] text-[#FAF7F2]">5 Seater</option>
                      <option value={7} className="bg-[#120D0A] text-[#FAF7F2]">7 Seater</option>
                      <option value={8} className="bg-[#120D0A] text-[#FAF7F2]">8 Seater</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                      Transmission
                    </label>
                    <select
                      value={formState.transmission}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          transmission: e.target.value as TransmissionType,
                        }))
                      }
                      className="obsidian-input w-full h-10 px-3 text-xs rounded-xl"
                    >
                      {TRANSMISSIONS.map((t) => (
                        <option key={t} value={t} className="bg-[#120D0A] text-[#FAF7F2]">
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                      Fuel Type
                    </label>
                    <select
                      value={formState.fuelType}
                      onChange={(e) =>
                        setFormState((s) => ({
                          ...s,
                          fuelType: e.target.value as FuelType,
                        }))
                      }
                      className="obsidian-input w-full h-10 px-3 text-xs rounded-xl"
                    >
                      {FUEL_TYPES.map((f) => (
                        <option key={f} value={f} className="bg-[#120D0A] text-[#FAF7F2]">
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                    Car Description &amp; Highlights
                  </label>
                  <textarea
                    rows={2}
                    maxLength={400}
                    value={formState.notes}
                    onChange={(e) => setFormState((s) => ({ ...s, notes: e.target.value }))}
                    placeholder="Highlight comfort, luggage space, or highway suitability..."
                    className="obsidian-input w-full p-3 text-sm rounded-xl"
                  />
                </div>

                <div>
                  <label
                    htmlFor="vehicle-live-tracking-url"
                    className="block text-xs font-semibold text-[#E7DED4] mb-1"
                  >
                    Live Tracking Share URL (Optional — WheelsEye)
                  </label>
                  <input
                    id="vehicle-live-tracking-url"
                    type="url"
                    maxLength={500}
                    value={formState.liveTrackingUrl}
                    onChange={(e) =>
                      setFormState((s) => ({ ...s, liveTrackingUrl: e.target.value }))
                    }
                    placeholder="https://... (paste direct WheelsEye live-share link for Track Live)"
                    className="obsidian-input w-full h-10 px-3 text-sm rounded-xl"
                  />
                </div>

                {/* Photo Manager */}
                <div className="pt-4 border-t border-white/[0.08] space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-[#FAF7F2]">
                      Car Photos ({formState.photos.length}/12)
                    </label>
                    <div className="flex flex-wrap items-center gap-2.5">
                      {formState.photos.some(
                        (p) => brokenPhotoUrls[p.url] || p.url.startsWith('/assets/uploads/'),
                      ) && (
                        <button
                          type="button"
                          onClick={handleRemoveBrokenPhotos}
                          className="text-[11px] font-semibold text-rose-300 hover:text-rose-200 underline cursor-pointer"
                        >
                          Remove Expired Local Photos
                        </button>
                      )}
                      {formState.photos.some((p) => p.url.startsWith('/src/assets/')) && (
                        <button
                          type="button"
                          onClick={handleRemoveStockPhotos}
                          className="text-[11px] font-semibold text-amber-300 hover:text-amber-200 underline cursor-pointer"
                        >
                          Remove Stock Placeholder(s)
                        </button>
                      )}
                      <span className="text-xs text-[#8F857D]">Upload real car photos</span>
                    </div>
                  </div>

                  {formState.photos.some(
                    (p) => brokenPhotoUrls[p.url] || p.url.startsWith('/assets/uploads/'),
                  ) && (
                    <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 px-3 py-2.5 text-[11px] text-amber-100 leading-relaxed">
                      <span className="font-semibold text-amber-300">
                        Old temporary uploads expired:
                      </span>{' '}
                      Photos uploaded before Cloudinary was connected were stored on temporary
                      server disk and cleared after restart. Click{' '}
                      <button
                        type="button"
                        onClick={handleRemoveBrokenPhotos}
                        className="underline font-semibold text-[#FAF7F2] cursor-pointer"
                      >
                        Remove Expired Local Photos
                      </button>{' '}
                      and re-upload your real car photos below — Cloudinary CDN is now active so new
                      uploads stay permanent.
                    </div>
                  )}

                  {/* Direct Device / Phone Photo Upload Dropzone */}
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragOverPhotos(true);
                    }}
                    onDragLeave={(e) => {
                      e.preventDefault();
                      setIsDragOverPhotos(false);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragOverPhotos(false);
                      void handleUploadPhotoFiles(e.dataTransfer.files);
                    }}
                    className={`rounded-2xl border border-dashed p-4 transition-colors ${
                      isDragOverPhotos
                        ? 'border-[#FF8A2B] bg-[#FF8A2B]/14'
                        : 'border-[#FF8A2B]/28 bg-[#0B0806]/70 hover:border-[#FF8A2B]/65'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      disabled={uploadingPhotos || formState.photos.length >= 12}
                      onChange={(e) => void handleUploadPhotoFiles(e.target.files)}
                      className="hidden"
                    />

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-[#FF8A2B]/14 border border-[#FF8A2B]/35 flex items-center justify-center shrink-0">
                          {uploadingPhotos ? (
                            <Loader2 className="w-5 h-5 text-[#FF8A2B] animate-spin" aria-hidden="true" />
                          ) : (
                            <Upload className="w-5 h-5 text-[#FF8A2B]" aria-hidden="true" />
                          )}
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-[#FAF7F2]">
                            {uploadProgressText || 'Upload Car Photos from Computer or Phone'}
                          </p>
                          <p className="text-[11px] text-[#A89E96] mt-0.5">
                            JPG, PNG, or WebP · Drag & drop here or choose multiple photos (auto-optimized)
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <select
                          aria-label="Photo category"
                          value={newPhotoCategory}
                          onChange={(e) => setNewPhotoCategory(e.target.value as PhotoCategory)}
                          className="obsidian-input h-9 px-2.5 text-xs rounded-xl"
                        >
                          <option value="exterior" className="bg-[#120D0A] text-[#FAF7F2]">Exterior</option>
                          <option value="interior" className="bg-[#120D0A] text-[#FAF7F2]">Interior</option>
                          <option value="other" className="bg-[#120D0A] text-[#FAF7F2]">Other</option>
                        </select>
                        <button
                          type="button"
                          disabled={uploadingPhotos || formState.photos.length >= 12}
                          onClick={() => fileInputRef.current?.click()}
                          className="btn-amber-pill inline-flex items-center justify-center gap-1.5 px-4 h-9 text-xs font-semibold disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{uploadingPhotos ? 'Uploading...' : 'Choose Photos'}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Secondary Option: Paste Image URL */}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={newPhotoUrl}
                      onChange={(e) => setNewPhotoUrl(e.target.value)}
                      placeholder="Or paste an https:// image link..."
                      className="obsidian-input flex-1 h-9 px-3 text-xs rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddPhoto(newPhotoUrl, newPhotoCategory)}
                      className="btn-obsidian-pill inline-flex items-center justify-center gap-1 px-4 h-9 text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-[#FF8A2B]" aria-hidden="true" />
                      <span>Add Link</span>
                    </button>
                  </div>

                  {formState.photos.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
                      {formState.photos.map((photo, idx) => {
                        const isCloudinaryPhoto = photo.url.startsWith('https://res.cloudinary.com/');
                        const isUploadedPhoto =
                          isCloudinaryPhoto || photo.url.startsWith('/assets/uploads/');
                        const isStockPhoto = photo.url.startsWith('/src/assets/');
                        const isBroken = Boolean(brokenPhotoUrls[photo.url]);
                        return (
                          <div
                            key={`${photo.url}-${idx}`}
                            className={`border rounded-2xl overflow-hidden bg-[#0B0806] ${
                              isBroken
                                ? 'border-amber-500/45'
                                : photo.isPrimary
                                  ? 'border-[#FF8A2B]'
                                  : 'border-white/10'
                            }`}
                          >
                            <div className="relative aspect-[4/3] bg-black/50 overflow-hidden">
                              {isBroken ? (
                                <div className="w-full h-full flex flex-col items-center justify-center p-2.5 text-center bg-[#1b140f]">
                                  <ShieldAlert
                                    className="w-5 h-5 text-amber-400 mb-1"
                                    aria-hidden="true"
                                  />
                                  <p className="text-[10px] font-semibold text-amber-200 leading-tight">
                                    Expired Local File
                                  </p>
                                  <p className="text-[9px] text-[#A89E96] mt-0.5 leading-tight">
                                    Delete &amp; re-upload to Cloud CDN
                                  </p>
                                </div>
                              ) : (
                                <img
                                  src={resolveBackendAssetUrl(photo.url)}
                                  alt={`Vehicle ${photo.category} view`}
                                  loading="lazy"
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  onError={() =>
                                    setBrokenPhotoUrls((prev) => ({
                                      ...prev,
                                      [photo.url]: true,
                                    }))
                                  }
                                  className="w-full h-full object-cover"
                                />
                              )}
                              <span
                                className={`absolute top-1.5 left-1.5 px-2 py-0.5 text-[10px] font-semibold rounded-full ${
                                  isBroken
                                    ? 'bg-amber-600/90 text-white'
                                    : isUploadedPhoto
                                      ? 'bg-emerald-600/90 text-white'
                                      : isStockPhoto
                                        ? 'bg-black/75 text-amber-200'
                                        : 'bg-black/75 text-white/90'
                                }`}
                              >
                                {isBroken
                                  ? 'Expired'
                                  : isCloudinaryPhoto
                                    ? 'Cloud CDN'
                                    : isUploadedPhoto
                                      ? 'Local'
                                      : isStockPhoto
                                        ? 'Stock'
                                        : photo.category}
                              </span>
                            </div>
                            <div className="p-2 flex items-center justify-between gap-1 text-[11px]">
                              <button
                                type="button"
                                onClick={() => handleSetPrimaryPhoto(idx)}
                                className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
                                  photo.isPrimary
                                    ? 'text-[#FF8A2B]'
                                    : 'text-[#A89E96] hover:text-[#FAF7F2]'
                                }`}
                              >
                                <Star className="w-3 h-3" aria-hidden="true" />
                                <span>{photo.isPrimary ? 'Primary' : 'Set Main'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemovePhoto(idx)}
                                className="text-[#8F857D] hover:text-red-400 cursor-pointer"
                                aria-label="Remove photo"
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <details className="pt-1">
                    <summary className="text-[11px] text-[#8F857D] hover:text-[#D6CBC0] cursor-pointer select-none">
                      Optional stock placeholder visuals
                    </summary>
                    <div className="flex flex-wrap gap-1.5 pt-2">
                      {FLEET_IMAGE_PRESETS.map((preset, idx) => (
                        <button
                          key={`${preset.label}-${idx}`}
                          type="button"
                          onClick={() => handleAddPhoto(preset.url, preset.category)}
                          className="px-3 py-1 text-xs text-[#FFD1A1] bg-[#FF8A2B]/14 hover:bg-[#FF8A2B]/24 border border-[#FF8A2B]/28 rounded-full transition-colors cursor-pointer"
                        >
                          + {preset.label.split(' (')[0]}
                        </button>
                      ))}
                    </div>
                  </details>
                </div>

                <div className="pt-4 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <label className="inline-flex items-center gap-2.5 text-sm text-[#E7DED4] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formState.published}
                      onChange={(e) =>
                        setFormState((s) => ({ ...s, published: e.target.checked }))
                      }
                      className="w-4 h-4 rounded border-white/25 bg-[#0B0806] accent-[#F26B1D]"
                    />
                    <span>Show on public website</span>
                  </label>

                  <div className="flex items-center gap-2.5">
                    {formState.id && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetId = formState.id;
                          if (!targetId) return;
                          if (confirmDeleteVehicleId === targetId) {
                            void handleDeleteVehicle(targetId);
                          } else {
                            setConfirmDeleteVehicleId(targetId);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-red-300 bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 rounded-full transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {confirmDeleteVehicleId === formState.id
                            ? 'Confirm Delete'
                            : 'Delete Car'}
                        </span>
                      </button>
                    )}

                    <button
                      type="submit"
                      disabled={savingVehicle}
                      className="btn-amber-pill inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold disabled:opacity-60 whitespace-nowrap cursor-pointer"
                    >
                      {formState.id ? (
                        <Check className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>
                        {savingVehicle
                          ? 'Saving...'
                          : formState.id
                            ? 'Update Car Details'
                            : 'Save New Car'}
                      </span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* TAB 2: CUSTOMER ENQUIRIES */}
        {activeTab === 'enquiries' && (
          <div className="space-y-6">
            {/* Filter & Search Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 obsidian-bento rounded-3xl p-4">
              <div className="flex items-center gap-1.5 p-1.5 bg-[#080604] border border-[#FF8A2B]/15 rounded-full overflow-x-auto">
                <button
                  type="button"
                  onClick={() => setStatusFilter('all')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap cursor-pointer ${
                    statusFilter === 'all'
                      ? 'btn-amber-pill'
                      : 'text-[#A89E96] hover:text-[#FAF7F2]'
                  }`}
                >
                  All
                </button>
                {STATUS_OPTIONS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap cursor-pointer ${
                      statusFilter === st
                        ? 'btn-amber-pill'
                        : 'text-[#A89E96] hover:text-[#FAF7F2]'
                    }`}
                  >
                    {STATUS_LABELS[st]}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-3">
                <div className="relative flex-1 lg:w-72">
                  <Search
                    className="w-4 h-4 text-[#8F857D] absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search name, phone, car, ref..."
                    className="obsidian-input w-full h-10 pl-9 pr-3 text-sm rounded-full"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void loadEnquiries()}
                  disabled={loadingEnquiries}
                  className="btn-obsidian-pill inline-flex items-center gap-1.5 px-4 h-10 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 text-[#FF8A2B] ${loadingEnquiries ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* Enquiries List */}
            <div className="obsidian-bento rounded-3xl overflow-hidden">
              {loadingEnquiries ? (
                <div className="p-10 text-center text-sm text-[#A89E96]">
                  Loading enquiries...
                </div>
              ) : filteredEnquiries.length === 0 ? (
                <div className="p-12 text-center">
                  <p className="text-sm font-medium text-[#FAF7F2]">No customer enquiries found</p>
                  <p className="text-xs text-[#A89E96] mt-1">
                    New enquiries submitted on the public website appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.08]">
                  {filteredEnquiries.map((item) => {
                    const isEditing = editingEnquiryId === item.id;
                    return (
                      <div key={item.id} className="p-5 sm:p-6 hover:bg-[#FF8A2B]/[0.04] transition-colors">
                        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-[#8F857D]">
                              <span className="font-mono font-semibold text-[#FAF7F2]">
                                {item.referenceCode}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span
                                className={`font-semibold ${
                                  item.status === 'confirmed'
                                    ? 'text-emerald-400'
                                    : item.status === 'new'
                                      ? 'text-[#FF8A2B]'
                                      : item.status === 'cancelled'
                                        ? 'text-red-400'
                                        : 'text-[#D6CBC0]'
                                }`}
                              >
                                Status: {STATUS_LABELS[item.status]}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#C9BEB2]">{item.vehiclePreference}</span>
                              {item.source === 'ai-bot' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold text-[#FFD1A1] bg-[#FF8A2B]/14 border border-[#FF8A2B]/30 rounded-full">
                                  <Bot className="w-3 h-3" aria-hidden="true" />
                                  <span>AI Bot</span>
                                </span>
                              )}
                              {item.paymentStatus === 'paid' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200 bg-emerald-500/15 border border-emerald-400/30 rounded-full">
                                  <CreditCard className="w-3 h-3" aria-hidden="true" />
                                  <span>Paid Online</span>
                                </span>
                              )}
                            </div>

                            <h3 className="text-base font-bold text-[#FAF7F2]">{item.customerName}</h3>

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#C9BEB2] tabular-nums">
                              <a
                                href={`tel:${item.customerPhone.replace(/\s+/g, '')}`}
                                className="inline-flex items-center gap-1 font-semibold text-[#FF8A2B] hover:text-[#FFB86C] hover:underline"
                              >
                                <Phone className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{item.customerPhone}</span>
                              </a>
                              {item.customerEmail && <span>{item.customerEmail}</span>}
                              <span>{item.pickupLocation}</span>
                            </div>

                            <p className="text-xs text-[#A89E96] tabular-nums pt-1">
                              Trip:{' '}
                              <strong className="text-[#FAF7F2]">
                                {item.pickupDateTime.replace('T', ' ')}
                              </strong>{' '}
                              to{' '}
                              <strong className="text-[#FAF7F2]">
                                {item.dropoffDateTime.replace('T', ' ')}
                              </strong>{' '}
                              ({item.estimatedHours} hrs · {item.includedKm} km included · Rent{' '}
                              <span className="text-[#FFB86C] font-semibold">
                                {formatINR(item.rentAmount ?? item.estimatedTotal)}
                              </span>
                              )
                            </p>

                            {item.paymentStatus === 'paid' && (
                              <div className="mt-2 bg-emerald-500/10 border border-emerald-400/25 rounded-2xl px-3.5 py-2 text-xs">
                                <p className="text-emerald-200 font-medium tabular-nums">
                                  Paid{' '}
                                  <strong className="text-[#FAF7F2]">
                                    {formatINR(item.totalPaidAmount ?? item.estimatedTotal)}
                                  </strong>
                                </p>
                              </div>
                            )}

                            {item.notes && (
                              <p className="text-xs text-[#A89E96] pt-1">
                                Customer note: {item.notes}
                              </p>
                            )}
                            {item.adminNotes && !isEditing && (
                              <p className="text-xs text-[#E7DED4] bg-[#0B0806] border border-[#FF8A2B]/18 rounded-xl px-3 py-2 mt-2">
                                Manager note: {item.adminNotes}
                              </p>
                            )}
                          </div>

                          <div className="shrink-0 flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2">
                            {!isEditing && (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={
                                    quickUpdatingEnquiryId === item.id ||
                                    item.status === 'confirmed'
                                  }
                                  onClick={() => void handleQuickStatusChange(item, 'confirmed')}
                                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  {quickUpdatingEnquiryId === item.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                                  ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  )}
                                  <span>{item.status === 'confirmed' ? 'Confirmed' : 'Confirm'}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    quickUpdatingEnquiryId === item.id ||
                                    item.status === 'cancelled'
                                  }
                                  onClick={() => void handleQuickStatusChange(item, 'cancelled')}
                                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-full bg-red-600 hover:bg-red-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  {quickUpdatingEnquiryId === item.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
                                  ) : (
                                    <XCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  )}
                                  <span>{item.status === 'cancelled' ? 'Cancelled' : 'Cancel'}</span>
                                </button>
                              </div>
                            )}
                            {(() => {
                              const waUrl = buildAdminWhatsAppCustomerUrl(item);
                              if (!waUrl) return null;
                              return (
                                <a
                                  href={waUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                                >
                                  <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                  <span>WhatsApp Customer</span>
                                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                </a>
                              );
                            })()}
                            {!isEditing ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingEnquiryId(item.id);
                                  setDraftStatus(item.status);
                                  setDraftAdminNotes(item.adminNotes || '');
                                }}
                                className="btn-obsidian-pill px-4 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
                              >
                                Update Status &amp; Notes
                              </button>
                            ) : (
                              <div className="w-full lg:w-80 bg-[#0D0A08] border border-[#FF8A2B]/30 rounded-2xl p-4 space-y-3">
                                <div>
                                  <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                                    Booking Status
                                  </label>
                                  <select
                                    value={draftStatus}
                                    onChange={(e) =>
                                      setDraftStatus(e.target.value as EnquiryStatus)
                                    }
                                    className="obsidian-input w-full h-9 px-2.5 text-xs rounded-xl"
                                  >
                                    {STATUS_OPTIONS.map((opt) => (
                                      <option key={opt} value={opt} className="bg-[#120D0A] text-[#FAF7F2]">
                                        {STATUS_LABELS[opt]}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-[#E7DED4] mb-1">
                                    Internal Manager Notes
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={draftAdminNotes}
                                    onChange={(e) => setDraftAdminNotes(e.target.value)}
                                    maxLength={500}
                                    placeholder="Payment verified, handover time, documents checked..."
                                    className="obsidian-input w-full p-2.5 text-xs rounded-xl"
                                  />
                                </div>
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingEnquiryId(null)}
                                    className="px-3 py-1.5 text-xs font-medium text-[#A89E96] hover:text-[#FAF7F2] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingEnquiry}
                                    onClick={() => void handleSaveEnquiryUpdate(item)}
                                    className="btn-amber-pill px-4 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
                                  >
                                    {savingEnquiry ? 'Saving...' : 'Save Changes'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: ACCOUNT SECURITY (TOTP 2FA & BACKUP CODES) */}
        {activeTab === 'security' && (
          <AdminSecurityPanel
            user={user}
            securityConfig={securityConfig}
            onConfigUpdated={setSecurityConfig}
          />
        )}
      </main>
    </div>
  );
}
