import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { apiUrl } from '../lib/api';
import { signInWithEmail, signInWithGoogle, signUpWithEmail } from '../lib/firebase';
import { CHOREO_EASE } from './ScrollReveal';

function notifyCustomerSignIn(
  user: User,
  signInMethod: 'Google' | 'Email',
  fallbackName?: string,
): void {
  void user
    .getIdToken()
    .then((idToken) =>
      fetch(apiUrl('/api/auth/signin-alert'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          signInMethod,
          displayName: user.displayName || fallbackName || '',
          phoneNumber: user.phoneNumber || '',
        }),
      }),
    )
    .catch(() => {
      // Strictly non-blocking; never interrupt customer sign-in.
    });
}

interface CustomerAuthModalProps {
  open: boolean;
  reason?: string | null;
  onClose: () => void;
  onSuccess?: (user: User) => void;
}

function formatCustomerAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Google sign-in was closed before completing. Please try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the sign-in popup. Please allow popups for this site and try again.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email address or password. Please check your details or create a new account.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Switch to Sign In to access it.';
  }
  if (code === 'auth/invalid-email') {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters long.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Email & password sign-in is not enabled yet. Please use Continue with Google.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many failed attempts. Please wait a minute or continue with Google.';
  }
  return 'Could not sign you in right now. Please try again.';
}

export function CustomerAuthModal({
  open,
  reason,
  onClose,
  onSuccess,
}: CustomerAuthModalProps) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMessage(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy && !googleBusy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, googleBusy, onClose]);

  async function handleGoogleAuth() {
    setErrorMessage(null);
    setGoogleBusy(true);
    try {
      const result = await signInWithGoogle();
      notifyCustomerSignIn(result.user, 'Google');
      onSuccess?.(result.user);
      onClose();
    } catch (error) {
      setErrorMessage(formatCustomerAuthError(error));
    } finally {
      setGoogleBusy(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const cleanEmail = email.trim();
    const cleanName = fullName.trim();

    if (mode === 'signup' && cleanName.length < 2) {
      setErrorMessage('Please enter your full name to create your account.');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters long.');
      return;
    }

    setBusy(true);
    try {
      const credential =
        mode === 'signup'
          ? await signUpWithEmail(cleanEmail, password, cleanName)
          : await signInWithEmail(cleanEmail, password);
      setPassword('');
      notifyCustomerSignIn(credential.user, 'Email', cleanName || undefined);
      onSuccess?.(credential.user);
      onClose();
    } catch (error) {
      setErrorMessage(formatCustomerAuthError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-auth-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => {
              if (!busy && !googleBusy) onClose();
            }}
            className="absolute inset-0 bg-black/75 backdrop-blur-md"
          />

          {/* Modal Card */}
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.28, ease: CHOREO_EASE }}
            className="relative z-10 w-full max-w-md obsidian-bento-featured rounded-3xl p-6 sm:p-7 text-[#FAF7F2] shadow-[0_24px_80px_-16px_rgba(0,0,0,0.85)]"
          >
            <button
              type="button"
              onClick={onClose}
              disabled={busy || googleBusy}
              aria-label="Close sign in dialog"
              className="absolute top-5 right-5 p-2 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[#C9BEB2] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="pr-8">
              <p className="text-xs font-semibold text-[#FF9A3C] tracking-wide">
                GUNA Customer Account
              </p>
              <h2
                id="customer-auth-modal-title"
                className="text-xl sm:text-2xl font-bold text-[#FAF7F2] mt-1 tracking-tight"
              >
                {mode === 'signin' ? 'Sign in to book your car' : 'Create your customer account'}
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-[#A89E96] leading-relaxed">
                {reason ||
                  'Sign in once to auto-fill your booking details and complete your self-drive reservation securely.'}
              </p>
            </div>

            {/* Mode Switcher */}
            <div className="mt-5 grid grid-cols-2 gap-1.5 p-1 bg-[#0B0806] border border-[#FF8A2B]/18 rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMessage(null);
                }}
                className={`py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  mode === 'signin'
                    ? 'btn-amber-pill'
                    : 'text-[#A89E96] hover:text-[#FAF7F2]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMessage(null);
                }}
                className={`py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
                  mode === 'signup'
                    ? 'btn-amber-pill'
                    : 'text-[#A89E96] hover:text-[#FAF7F2]'
                }`}
              >
                Create Account
              </button>
            </div>

            {/* Google Sign-In CTA */}
            <div className="mt-5">
              <button
                type="button"
                onClick={() => void handleGoogleAuth()}
                disabled={busy || googleBusy}
                className="w-full h-11 px-4 rounded-xl bg-white hover:bg-[#FAF7F2] text-[#0B0908] font-semibold text-sm inline-flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                {googleBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#D95B0E]" aria-hidden="true" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.29A7.18 7.18 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76z"
                    />
                  </svg>
                )}
                <span>{googleBusy ? 'Connecting to Google...' : 'Continue with Google'}</span>
              </button>
            </div>

            <div className="my-5 flex items-center gap-3 text-[11px] text-[#8F857D]">
              <span className="h-px flex-1 bg-white/[0.1]" />
              <span>or use email &amp; password</span>
              <span className="h-px flex-1 bg-white/[0.1]" />
            </div>

            <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3.5" noValidate>
              {mode === 'signup' && (
                <div>
                  <label
                    htmlFor="customer-auth-name"
                    className="block text-xs font-medium text-[#D8CFC7] mb-1.5"
                  >
                    Full Name
                  </label>
                  <div className="relative">
                    <UserIcon
                      className="w-4 h-4 text-[#FF8A2B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="customer-auth-name"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Rajesh Kumar"
                      autoComplete="name"
                      maxLength={100}
                      className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#0B0806] border border-white/[0.12] focus:border-[#FF8A2B] focus:outline-none text-sm text-[#FAF7F2] placeholder:text-[#766D66]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label
                  htmlFor="customer-auth-email"
                  className="block text-xs font-medium text-[#D8CFC7] mb-1.5"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 text-[#FF8A2B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="customer-auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    maxLength={120}
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#0B0806] border border-white/[0.12] focus:border-[#FF8A2B] focus:outline-none text-sm text-[#FAF7F2] placeholder:text-[#766D66]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="customer-auth-password"
                  className="block text-xs font-medium text-[#D8CFC7] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 text-[#FF8A2B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="customer-auth-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signup' ? 'Create a password (min 6 chars)' : 'Enter your password'}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    className="w-full h-11 pl-10 pr-10 rounded-xl bg-[#0B0806] border border-white/[0.12] focus:border-[#FF8A2B] focus:outline-none text-sm text-[#FAF7F2] placeholder:text-[#766D66]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8F857D] hover:text-[#FAF7F2] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-amber-500/15 border border-amber-400/35 px-3.5 py-2.5 text-xs text-amber-100 leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy || googleBusy}
                className="btn-amber-pill w-full h-11 inline-flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>
                  {busy
                    ? mode === 'signup'
                      ? 'Creating Account...'
                      : 'Signing In...'
                    : mode === 'signup'
                      ? 'Create Account & Continue'
                      : 'Sign In & Continue'}
                </span>
              </button>
            </form>

            <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#8F857D]">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              <span>Secured by Firebase Authentication · Customer booking access only</span>
            </p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
