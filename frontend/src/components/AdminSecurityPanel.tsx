import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  Smartphone,
} from 'lucide-react';
import {
  type AdminSecurityConfig,
  confirm2FASetup,
  markSession2FAVerified,
  regenerate2FABackupCodes,
  request2FASetup,
  saveAdminSecurityConfig,
  type Setup2FAResponse,
  verify2FACode,
} from '../lib/totpClient';

interface AdminSecurityPanelProps {
  user: User;
  securityConfig: AdminSecurityConfig;
  onConfigUpdated: (next: AdminSecurityConfig) => void;
}

export function AdminSecurityPanel({
  user,
  securityConfig,
  onConfigUpdated,
}: AdminSecurityPanelProps) {
  const [setupData, setSetupData] = useState<Setup2FAResponse | null>(null);
  const [setupCode, setSetupCode] = useState('');
  const [generatedBackupCodes, setGeneratedBackupCodes] = useState<string[] | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCodes, setCopiedCodes] = useState(false);

  const [actionMode, setActionMode] = useState<'none' | 'regenerate' | 'disable'>('none');
  const [confirmCode, setConfirmCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleStartSetup() {
    setErrorMsg(null);
    setSuccessMsg(null);
    setGeneratedBackupCodes(null);
    setBusy(true);
    try {
      const data = await request2FASetup(user);
      setSetupData(data);
      setSetupCode('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start 2FA setup.');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmSetup(e: React.FormEvent) {
    e.preventDefault();
    if (!setupData) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      const result = await confirm2FASetup(user, setupCode, setupData.encryptedPendingSecret);
      const nextConfig: AdminSecurityConfig = {
        enabled: true,
        encryptedSecret: result.encryptedSecret,
        backupCodeHashes: result.backupCodeHashes,
        lastUsedStep: result.matchedStep,
      };
      await saveAdminSecurityConfig(user.uid, nextConfig);
      markSession2FAVerified(user);
      onConfigUpdated(nextConfig);
      setGeneratedBackupCodes(result.backupCodes);
      setSetupData(null);
      setSetupCode('');
      setSuccessMsg(
        'Two-factor authentication is now enabled. Save your 10 single-use backup codes below.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRegenerateBackup(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const res = await regenerate2FABackupCodes(user, {
        code: confirmCode,
        encryptedSecret: securityConfig.encryptedSecret,
        lastUsedStep: securityConfig.lastUsedStep,
      });
      const nextConfig: AdminSecurityConfig = {
        ...securityConfig,
        backupCodeHashes: res.backupCodeHashes,
        lastUsedStep: res.matchedStep,
      };
      await saveAdminSecurityConfig(user.uid, nextConfig);
      onConfigUpdated(nextConfig);
      setGeneratedBackupCodes(res.backupCodes);
      setActionMode('none');
      setConfirmCode('');
      setSuccessMsg('Generated 10 fresh backup codes. Previous codes are no longer valid.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to regenerate backup codes.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDisable2FA(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const trimmed = confirmCode.trim();
      const isNumericSix = /^\d{6}$/.test(trimmed.replace(/\s+/g, ''));
      await verify2FACode(user, {
        code: isNumericSix ? trimmed : undefined,
        backupCode: isNumericSix ? undefined : trimmed,
        encryptedSecret: securityConfig.encryptedSecret,
        backupCodeHashes: securityConfig.backupCodeHashes,
        lastUsedStep: securityConfig.lastUsedStep,
      });
      const disabledConfig: AdminSecurityConfig = {
        enabled: false,
        encryptedSecret: '',
        backupCodeHashes: [],
        lastUsedStep: 0,
      };
      await saveAdminSecurityConfig(user.uid, disabledConfig);
      onConfigUpdated(disabledConfig);
      setActionMode('none');
      setConfirmCode('');
      setGeneratedBackupCodes(null);
      setSuccessMsg('Two-factor authentication has been disabled for your admin account.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification failed. 2FA stays enabled.');
    } finally {
      setBusy(false);
    }
  }

  async function copyText(text: string, which: 'key' | 'codes') {
    try {
      await navigator.clipboard.writeText(text);
      if (which === 'key') {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 2000);
      } else {
        setCopiedCodes(true);
        setTimeout(() => setCopiedCodes(false), 2000);
      }
    } catch {
      // Clipboard unavailable
    }
  }

  function downloadBackupCodes(codes: string[]) {
    const content = [
      'GUNA Rent A Car — Admin 2FA Backup Recovery Codes',
      `Account: ${user.email || user.uid}`,
      `Generated: ${new Date().toISOString()}`,
      '',
      'Each code can be used ONCE if you lose access to your authenticator app:',
      ...codes.map((c, idx) => `${String(idx + 1).padStart(2, '0')}. ${c}`),
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'guna-admin-2fa-backup-codes.txt';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-3xl space-y-6">
      {/* Status Overview Card */}
      <div className="glass-card rounded-2xl p-6 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                securityConfig.enabled
                  ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-400/30'
                  : 'bg-[#E8761A]/15 text-[#E8761A] border border-[#E8761A]/30'
              }`}
            >
              <ShieldCheck className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">
                Two-Factor Authentication (Authenticator App)
              </h2>
              <p className="mt-1 text-sm text-white/65 leading-relaxed">
                {securityConfig.enabled
                  ? 'Active — A 6-digit TOTP code from your authenticator app is required on every admin login.'
                  : 'Protect your private GUNA admin account with Google Authenticator, Authy, or 1Password.'}
              </p>
              {securityConfig.enabled && (
                <p className="mt-2 text-xs text-white/55 font-mono tabular-nums">
                  Unused recovery backup codes:{' '}
                  <span className="text-white font-semibold">
                    {securityConfig.backupCodeHashes.length} / 10
                  </span>
                </p>
              )}
            </div>
          </div>

          {!securityConfig.enabled && !setupData && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartSetup()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#E8761A] hover:bg-[#d46710] disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Smartphone className="w-4 h-4" aria-hidden="true" />
              <span>{busy ? 'Preparing...' : 'Enable 2FA'}</span>
            </button>
          )}
        </div>

        {successMsg && (
          <div className="mt-5 rounded-xl bg-emerald-500/15 border border-emerald-400/30 px-4 py-3 text-sm text-emerald-100">
            {successMsg}
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mt-5 rounded-xl bg-red-500/15 border border-red-400/30 px-4 py-3 text-sm text-red-100"
          >
            {errorMsg}
          </div>
        )}

        {/* Active 2FA Management Buttons */}
        {securityConfig.enabled && actionMode === 'none' && (
          <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setActionMode('regenerate');
                setConfirmCode('');
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/15 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#E8761A]" aria-hidden="true" />
              <span>Regenerate Backup Codes</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActionMode('disable');
                setConfirmCode('');
                setErrorMsg(null);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-400/25 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
            >
              <ShieldOff className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Disable 2FA</span>
            </button>
          </div>
        )}

        {/* Re-Verification Form for Regenerate / Disable */}
        {securityConfig.enabled && actionMode !== 'none' && (
          <form
            onSubmit={actionMode === 'regenerate' ? handleRegenerateBackup : handleDisable2FA}
            className="mt-6 pt-5 border-t border-white/10 space-y-4"
          >
            <p className="text-sm font-semibold text-white">
              {actionMode === 'regenerate'
                ? 'Confirm with your current 6-digit authenticator code to generate new backup codes'
                : 'Confirm with your current 6-digit authenticator code (or a backup code) to disable 2FA'}
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                required
                value={confirmCode}
                onChange={(e) => setConfirmCode(e.target.value)}
                placeholder={actionMode === 'regenerate' ? '6-digit code' : '6-digit or XXXX-XXXX'}
                className="flex-1 h-11 px-3.5 text-sm font-mono tracking-widest text-white placeholder:text-white/35 bg-white/5 border border-white/15 rounded-xl focus:outline-none focus:border-[#E8761A]"
              />
              <button
                type="submit"
                disabled={busy}
                className={`px-5 h-11 text-sm font-semibold text-white rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                  actionMode === 'disable'
                    ? 'bg-red-600 hover:bg-red-700'
                    : 'bg-[#E8761A] hover:bg-[#d46710]'
                }`}
              >
                {busy
                  ? 'Verifying...'
                  : actionMode === 'regenerate'
                    ? 'Generate New Codes'
                    : 'Confirm Disable'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setActionMode('none');
                  setConfirmCode('');
                  setErrorMsg(null);
                }}
                className="px-4 h-11 text-xs font-medium text-white/70 hover:text-white bg-white/5 hover:bg-white/10 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Setup Wizard: QR Code + 6-Digit Confirmation */}
      {setupData && (
        <div className="glass-card rounded-2xl p-6 sm:p-7 space-y-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#E8761A]">
                Step 1 &amp; 2 of 2
              </p>
              <h3 className="text-lg font-bold text-white mt-0.5">
                Scan QR Code &amp; Confirm Setup
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setSetupData(null);
                setErrorMsg(null);
              }}
              className="text-xs font-medium text-white/55 hover:text-white cursor-pointer"
            >
              Cancel Setup
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-5 flex flex-col items-center">
              <div className="p-3 bg-white rounded-2xl shadow-lg">
                <img
                  src={setupData.qrCodeDataUrl}
                  alt="Scan this QR code with Google Authenticator or Authy"
                  className="w-48 h-48 block"
                />
              </div>
              <p className="mt-3 text-xs text-white/55 text-center">
                Scan with Google Authenticator, Authy, or 1Password
              </p>
            </div>

            <div className="md:col-span-7 space-y-5">
              <div>
                <p className="text-xs font-semibold text-white/75 mb-1.5">
                  Can&apos;t scan? Enter this manual setup key:
                </p>
                <div className="flex items-center gap-2">
                  <code className="flex-1 px-3 py-2.5 text-xs font-mono tracking-wider text-[#FACC15] bg-black/40 border border-white/10 rounded-xl break-all">
                    {setupData.manualKey}
                  </code>
                  <button
                    type="button"
                    onClick={() => void copyText(setupData.manualKey, 'key')}
                    className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/15 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {copiedKey ? (
                      <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedKey ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <form onSubmit={handleConfirmSetup} className="space-y-3">
                <label
                  htmlFor="totp-setup-confirm"
                  className="block text-xs font-semibold text-white/80"
                >
                  Enter the 6-digit code shown in your authenticator app:
                </label>
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    id="totp-setup-confirm"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={setupCode}
                    onChange={(e) => setSetupCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="flex-1 h-11 px-4 text-center text-lg font-mono tracking-[0.35em] text-white placeholder:text-white/25 bg-white/5 border border-white/15 rounded-xl focus:outline-none focus:border-[#E8761A]"
                  />
                  <button
                    type="submit"
                    disabled={busy || setupCode.length !== 6}
                    className="px-5 h-11 text-sm font-semibold text-white bg-[#E8761A] hover:bg-[#d46710] disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {busy ? 'Verifying...' : 'Confirm & Enable'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* One-Time Backup Codes Display */}
      {generatedBackupCodes && (
        <div className="glass-card rounded-2xl p-6 sm:p-7 border-[#E8761A]/50 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#E8761A]/15 text-[#E8761A] flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-base font-bold text-white">
                  Save Your Backup Recovery Codes
                </h3>
                <p className="mt-1 text-xs text-white/65 leading-relaxed">
                  These 10 codes are shown only once. Store them in a password manager or safe
                  offline location—each code works once if you lose your phone.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {generatedBackupCodes.map((code) => (
              <div
                key={code}
                className="px-3 py-2.5 rounded-xl bg-black/45 border border-white/10 text-center font-mono text-xs font-semibold tracking-wider text-white select-all"
              >
                {code}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => void copyText(generatedBackupCodes.join('\n'), 'codes')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/15 rounded-xl transition-colors cursor-pointer"
            >
              {copiedCodes ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedCodes ? 'Copied All Codes' : 'Copy All'}</span>
            </button>
            <button
              type="button"
              onClick={() => downloadBackupCodes(generatedBackupCodes)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#E8761A] hover:bg-[#d46710] rounded-xl transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Download .txt</span>
            </button>
            <button
              type="button"
              onClick={() => setGeneratedBackupCodes(null)}
              className="ml-auto text-xs font-medium text-white/55 hover:text-white cursor-pointer"
            >
              I have saved these codes
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
