import { useEffect, useState, type FormEvent } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import { ensureUserProfile, getFriendlyFirebaseError } from '../services/firestoreService';
import { COUNTRY_OPTIONS, type AuthResponse } from '../types/auth';
import {
  IconCheck,
  IconChevronDown,
  IconClose,
  IconPhone,
  IconShieldCode,
  IconSpinner,
} from './PremiumIcons';
import type { ModalType } from './SupportModal';

export type AuthTab = 'login' | 'register';

interface AuthFormProps {
  lang: Language;
  activeTab: AuthTab;
  onTabChange: (tab: AuthTab) => void;
  initialInviteCode: string;
  rememberedCountryCode: string;
  rememberedPhone: string;
  telegramUrl?: string;
  onRememberPreference: (remember: boolean, countryCode: string, phone: string) => void;
  onInviteCodeChange?: (code: string) => void;
  onAuthSuccess: (data: AuthResponse) => void;
  onOpenModal: (type: ModalType) => void;
}

function GoogleEmblem() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

async function solveProofOfWorkChallenge(): Promise<string> {
  const challengeResp = await fetch('/api/auth/challenge', {
    method: 'GET',
    credentials: 'include',
    headers: { 'X-MaxWin-Client': '1' },
  });
  if (!challengeResp.ok) {
    throw new Error('Security challenge unavailable.');
  }
  const challenge = (await challengeResp.json()) as {
    challengeId: string;
    nonce: string;
    prefix: string;
    expiresAt: number;
    signature: string;
  };

  const prefix = challenge.prefix || '00';
  const encoder = new TextEncoder();
  let solution = 0;

  for (let i = 0; i < 100000; i += 1) {
    const bytes = encoder.encode(`${challenge.nonce}:${i}`);
    const digestBuffer = await window.crypto.subtle.digest('SHA-256', bytes);
    const view = new Uint8Array(digestBuffer);
    const hexStart = view[0].toString(16).padStart(2, '0') + view[1].toString(16).padStart(2, '0');
    if (hexStart.startsWith(prefix)) {
      solution = i;
      break;
    }
  }

  const verifyResp = await fetch('/api/auth/verify-challenge', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-MaxWin-Client': '1',
    },
    body: JSON.stringify({
      challengeId: challenge.challengeId,
      nonce: challenge.nonce,
      expiresAt: challenge.expiresAt,
      signature: challenge.signature,
      solution: String(solution),
    }),
  });
  const verifyData = (await verifyResp.json().catch(() => ({}))) as {
    verified?: boolean;
    verificationToken?: string;
    error?: string;
  };
  if (!verifyResp.ok || !verifyData.verificationToken) {
    throw new Error(verifyData.error || 'Verification failed.');
  }
  return verifyData.verificationToken;
}

export default function AuthForm({
  lang,
  activeTab,
  onTabChange,
  initialInviteCode,
  rememberedCountryCode,
  rememberedPhone,
  telegramUrl = 'https://t.me/+1f0qPNTHZAg4Yzll',
  onRememberPreference,
  onInviteCodeChange,
  onAuthSuccess,
  onOpenModal,
}: AuthFormProps) {
  const t = TRANSLATIONS[lang];

  const [countryCode, setCountryCode] = useState(rememberedCountryCode || '+880');
  const [phoneNumber, setPhoneNumber] = useState(rememberedPhone || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [inviteCode, setInviteCode] = useState(initialInviteCode);
  const [agreedPolicy, setAgreedPolicy] = useState(true);
  const [submittingPhone, setSubmittingPhone] = useState(false);
  const [submittingGoogle, setSubmittingGoogle] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);

  useEffect(() => {
    setInviteCode(initialInviteCode);
  }, [initialInviteCode]);

  const isBusy = submittingPhone || submittingGoogle;

  const handlePhoneChange = (val: string) => {
    const cleaned = val.replace(/[^\d]/g, '');
    setPhoneNumber(cleaned);
    setErrorMessage(null);
  };

  const handleTabSwitch = (nextTab: AuthTab) => {
    if (nextTab === activeTab) return;
    setErrorMessage(null);
    onTabChange(nextTab);
  };

  const handlePhoneAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const digitsOnly = phoneNumber.replace(/[^\d]/g, '').replace(/^0+/, '');
    if (!/^\d{6,14}$/.test(digitsOnly)) {
      setErrorMessage(t.errInvalidPhone);
      return;
    }

    if (password.length < 6 || password.length > 72) {
      setErrorMessage(
        lang === 'bn'
          ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।'
          : 'Password must be between 6 and 72 characters.',
      );
      return;
    }

    if (activeTab === 'register') {
      if (password !== confirmPassword) {
        setErrorMessage(
          lang === 'bn' ? 'দুটি পাসওয়ার্ড একরকম নয়।' : 'Passwords do not match.',
        );
        return;
      }
      if (!agreedPolicy) {
        setErrorMessage(
          lang === 'bn'
            ? 'অ্যাকাউন্ট খুলতে প্রাইভেসি নীতিমালা মেনে নিন।'
            : 'Please accept the Privacy Agreement to continue.',
        );
        return;
      }
      const cleanInvite = inviteCode.trim();
      if (cleanInvite.length > 0 && !/^[a-zA-Z0-9_-]{4,24}$/.test(cleanInvite)) {
        setErrorMessage(t.errInvalidInvite);
        return;
      }
    }

    onRememberPreference(true, countryCode, digitsOnly);
    onInviteCodeChange?.(activeTab === 'register' ? inviteCode.trim() : '');

    setSubmittingPhone(true);
    try {
      const verificationToken = await solveProofOfWorkChallenge();
      const endpoint = activeTab === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        activeTab === 'register'
          ? {
              countryCode,
              phoneNumber: digitsOnly,
              password,
              confirmPassword,
              inviteCode: inviteCode.trim(),
              agreeTerms: agreedPolicy,
              verificationToken,
            }
          : {
              countryCode,
              phoneNumber: digitsOnly,
              password,
              verificationToken,
            };

      const resp = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-MaxWin-Client': '1',
        },
        body: JSON.stringify(payload),
      });

      const data = (await resp.json().catch(() => ({}))) as Partial<AuthResponse> & {
        error?: string;
      };
      if (!resp.ok || !data.token || !data.user) {
        throw new Error(
          data.error ||
            (activeTab === 'register'
              ? lang === 'bn'
                ? 'রেজিস্ট্রেশন ব্যর্থ হয়েছে।'
                : 'Registration failed.'
              : lang === 'bn'
                ? 'ফোন নম্বর বা পাসওয়ার্ড সঠিক নয়।'
                : 'Incorrect phone number or password.'),
        );
      }

      onAuthSuccess({
        token: data.token,
        user: data.user,
      });
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t.errNetwork);
    } finally {
      setSubmittingPhone(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);

    if (!agreedPolicy) {
      setErrorMessage(
        lang === 'bn'
          ? 'অ্যাকাউন্ট ব্যবহারের আগে প্রাইভেসি নীতিমালায় সম্মতি দিন।'
          : 'Please agree to the Privacy Policy before continuing.',
      );
      return;
    }

    const cleanInvite = inviteCode.trim();
    if (activeTab === 'register' && cleanInvite.length > 0 && !/^[a-zA-Z0-9_-]{4,24}$/.test(cleanInvite)) {
      setErrorMessage(t.errInvalidInvite);
      return;
    }

    const digitsOnly = phoneNumber.replace(/[^\d]/g, '').replace(/^0+/, '');
    if (digitsOnly.length > 0 && !/^\d{6,14}$/.test(digitsOnly)) {
      setErrorMessage(t.errInvalidPhone);
      return;
    }

    onRememberPreference(Boolean(digitsOnly), countryCode, digitsOnly);
    onInviteCodeChange?.(activeTab === 'register' ? cleanInvite : '');

    setSubmittingGoogle(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const userProfile = await ensureUserProfile(result.user, {
        inviteCode: activeTab === 'register' ? cleanInvite : undefined,
        countryCode,
        phoneNumber: digitsOnly,
      });

      onAuthSuccess({
        token: result.user.uid,
        user: userProfile,
      });
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setErrorMessage(
          lang === 'bn'
            ? 'গুগল সাইন-ইন বাতিল করা হয়েছে। আবার চেষ্টা করুন।'
            : 'Google sign-in popup was closed. Please try again.',
        );
      } else if (code === 'auth/popup-blocked') {
        setErrorMessage(
          lang === 'bn'
            ? 'ব্রাউজার পপ-আপ ব্লক করেছে। পপ-আপ অনুমতি দিয়ে আবার চেষ্টা করুন।'
            : 'Browser blocked the sign-in popup. Allow popups and try again.',
        );
      } else {
        setErrorMessage(getFriendlyFirebaseError(err, t.errNetwork));
      }
    } finally {
      setSubmittingGoogle(false);
    }
  };

  return (
    <>
      <div className="w-full space-y-3.5">
        {/* Segmented Mode Switcher: Login vs Register */}
        <div
          role="tablist"
          aria-label={lang === 'bn' ? 'লগইন বা রেজিস্ট্রেশন' : 'Login or Register'}
          className="grid grid-cols-2 gap-2 rounded-2xl border border-[#D4AF37]/45 bg-[#FAF4E4]/90 p-1.5 shadow-[inset_0_2px_4px_rgba(120,88,16,0.08)]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'login'}
            onClick={() => handleTabSwitch('login')}
            className={`h-10 rounded-xl font-display text-[13.5px] font-extrabold tracking-wide transition-all ${
              activeTab === 'login'
                ? 'glass-3d-btn text-[#261803]'
                : 'text-[#7A6748] hover:text-[#1A140B]'
            }`}
          >
            {lang === 'bn' ? 'লগইন' : 'Login'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'register'}
            onClick={() => handleTabSwitch('register')}
            className={`h-10 rounded-xl font-display text-[13.5px] font-extrabold tracking-wide transition-all ${
              activeTab === 'register'
                ? 'glass-3d-btn text-[#261803]'
                : 'text-[#7A6748] hover:text-[#1A140B]'
            }`}
          >
            {lang === 'bn' ? 'রেজিস্ট্রেশন' : 'Register'}
          </button>
        </div>

        {/* Phone Number + Password Auth Form */}
        <form onSubmit={handlePhoneAuthSubmit} className="space-y-2.5" noValidate>
          {/* Phone Input */}
          <div className="flex h-[50px] items-center overflow-hidden rounded-[14px] border border-[#D4AF37]/48 border-b-[2.5px] border-b-[#B8860B]/40 bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF4E4_100%)] shadow-[0_6px_14px_-4px_rgba(120,88,16,0.10),inset_0_2px_0_rgba(255,255,255,0.98)] transition-colors duration-150 focus-within:border-[#B8860B] focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(212,175,55,0.2)]">
            <div className="flex items-center pl-3.5 pr-1 text-[#B8860B]">
              <IconPhone className="h-[19px] w-[19px] shrink-0" />
            </div>

            <div className="relative flex items-center">
              <select
                aria-label="Country dial code"
                value={countryCode}
                onChange={(e) => setCountryCode(e.target.value)}
                className="h-[48px] appearance-none bg-transparent pl-2 pr-5 font-sans text-[15px] font-semibold text-[#1A140B] focus:outline-none cursor-pointer"
              >
                {COUNTRY_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code} className="bg-[#FAF8F2] text-[#1A140B]">
                    {opt.code}
                  </option>
                ))}
              </select>
              <IconChevronDown className="pointer-events-none absolute right-1 h-3.5 w-3.5 text-[#7A6748]" />
            </div>

            <input
              id="phone-input"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              aria-label={t.phonePlaceholder}
              value={phoneNumber}
              onChange={(e) => handlePhoneChange(e.target.value)}
              placeholder={lang === 'bn' ? 'মোবাইল নম্বর লিখুন' : 'Enter phone number'}
              className="h-full w-full bg-transparent px-2 text-[14.5px] font-medium text-[#1A140B] placeholder:font-normal placeholder:text-[#8F7D60] focus:outline-none"
            />
          </div>

          {/* Password Input */}
          <div className="relative flex h-[50px] items-center overflow-hidden rounded-[14px] border border-[#D4AF37]/48 border-b-[2.5px] border-b-[#B8860B]/40 bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF4E4_100%)] shadow-[0_6px_14px_-4px_rgba(120,88,16,0.10),inset_0_2px_0_rgba(255,255,255,0.98)] transition-colors duration-150 focus-within:border-[#B8860B] focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(212,175,55,0.2)]">
            <div className="flex items-center pl-3.5 text-[#B8860B]">
              <Lock className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            </div>
            <input
              id="password-input"
              type={showPassword ? 'text' : 'password'}
              autoComplete={activeTab === 'register' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setErrorMessage(null);
              }}
              placeholder={lang === 'bn' ? 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'Password (min 6 chars)'}
              className="h-full w-full bg-transparent pl-3 pr-11 text-[14.5px] font-medium text-[#1A140B] placeholder:font-normal placeholder:text-[#8F7D60] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowPassword((p) => !p)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-1.5 flex h-9 w-9 items-center justify-center rounded-lg text-[#7A6748] hover:text-[#1A140B]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          {/* Confirm Password & Invite Code (Register Only) */}
          {activeTab === 'register' && (
            <>
              <div className="relative flex h-[50px] items-center overflow-hidden rounded-[14px] border border-[#D4AF37]/48 border-b-[2.5px] border-b-[#B8860B]/40 bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF4E4_100%)] shadow-[0_6px_14px_-4px_rgba(120,88,16,0.10),inset_0_2px_0_rgba(255,255,255,0.98)] transition-colors duration-150 focus-within:border-[#B8860B] focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(212,175,55,0.2)]">
                <div className="flex items-center pl-3.5 text-[#B8860B]">
                  <ShieldCheck className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                </div>
                <input
                  id="confirm-password-input"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder={lang === 'bn' ? 'পুনরায় পাসওয়ার্ড দিন' : 'Confirm password'}
                  className="h-full w-full bg-transparent pl-3 pr-11 text-[14.5px] font-medium text-[#1A140B] placeholder:font-normal placeholder:text-[#8F7D60] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((p) => !p)}
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                  className="absolute right-1.5 flex h-9 w-9 items-center justify-center rounded-lg text-[#7A6748] hover:text-[#1A140B]"
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>

              <div className="relative flex h-[50px] items-center overflow-hidden rounded-[14px] border border-[#D4AF37]/48 border-b-[2.5px] border-b-[#B8860B]/40 bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF4E4_100%)] shadow-[0_6px_14px_-4px_rgba(120,88,16,0.10),inset_0_2px_0_rgba(255,255,255,0.98)] transition-colors duration-150 focus-within:border-[#B8860B] focus-within:bg-white focus-within:shadow-[0_0_0_3px_rgba(212,175,55,0.2)]">
                <div className="flex items-center pl-3.5 text-[#B8860B]">
                  <IconShieldCode className="h-[19px] w-[19px] shrink-0" />
                </div>
                <input
                  id="invite-code-input"
                  type="text"
                  aria-label={t.inviteCodePlaceholder}
                  value={inviteCode}
                  onChange={(e) => {
                    const next = e.target.value;
                    setInviteCode(next);
                    onInviteCodeChange?.(next.trim());
                    setErrorMessage(null);
                  }}
                  placeholder={t.inviteCodePlaceholder}
                  className="h-full w-full bg-transparent pl-3 pr-11 text-[14.5px] font-medium tracking-wide text-[#1A140B] placeholder:font-normal placeholder:tracking-normal placeholder:text-[#8F7D60] focus:outline-none"
                />
                {inviteCode.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setInviteCode('');
                      onInviteCodeChange?.('');
                    }}
                    aria-label="Clear invitation code"
                    className="absolute right-1.5 flex h-9 w-9 items-center justify-center rounded-lg text-[#7A6748] transition-colors hover:text-[#1A140B]"
                  >
                    <IconClose className="h-4 w-4" />
                  </button>
                )}
              </div>
            </>
          )}

          {/* Privacy Agreement / Forgot Password Row */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <label className="flex cursor-pointer items-center gap-2 select-none">
              <button
                type="button"
                role="checkbox"
                aria-checked={agreedPolicy}
                onClick={() => {
                  setAgreedPolicy((prev) => !prev);
                  setErrorMessage(null);
                }}
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-[5px] border transition-colors ${
                  agreedPolicy
                    ? 'border-[#B8860B] bg-[#EAB308] text-[#261803]'
                    : 'border-[#D4AF37]/55 bg-white/85 text-transparent'
                }`}
              >
                <IconCheck className="h-3.5 w-3.5" />
              </button>
              <span className="text-[12px] font-medium text-[#5C4B32]">
                {lang === 'bn' ? 'প্রাইভেসি নীতিমালা মেনে নিচ্ছি' : 'I agree to the Privacy Policy'}
              </span>
            </label>

            <div className="flex items-center gap-2.5">
              {activeTab === 'login' && (
                <button
                  type="button"
                  onClick={() => setForgotOpen(true)}
                  className="text-[12px] font-semibold text-[#8C5B04] hover:underline"
                >
                  {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot?'}
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenModal('privacy')}
                className="text-[12px] font-semibold text-[#A66E04] underline underline-offset-4 hover:text-[#784F02]"
              >
                {lang === 'bn' ? 'নীতিমালা' : 'Policy'}
              </button>
            </div>
          </div>

          {errorMessage && (
            <p className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-center text-xs font-semibold text-rose-700">
              {errorMessage}
            </p>
          )}

          {/* Primary Phone + Password Submit CTA */}
          <button
            type="submit"
            disabled={isBusy}
            className="flex h-[50px] w-full items-center justify-center gap-2.5 rounded-full glass-3d-btn px-5 text-[15px] font-extrabold tracking-wide text-[#261803] disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
          >
            {submittingPhone ? (
              <>
                <IconSpinner className="h-4 w-4 text-[#261803]" />
                <span>
                  {activeTab === 'register'
                    ? lang === 'bn'
                      ? 'অ্যাকাউন্ট তৈরি হচ্ছে...'
                      : 'Creating account...'
                    : lang === 'bn'
                      ? 'লগইন হচ্ছে...'
                      : 'Signing in...'}
                </span>
              </>
            ) : (
              <span>
                {activeTab === 'register'
                  ? lang === 'bn'
                    ? 'নাম্বার দিয়ে রেজিস্টার করুন'
                    : 'Register with Phone'
                  : lang === 'bn'
                    ? 'নাম্বার দিয়ে লগইন করুন'
                    : 'Login with Phone'}
              </span>
            )}
          </button>
        </form>

        {/* Divider */}
        <div className="flex items-center gap-3 px-2 py-0.5">
          <div className="h-px flex-1 bg-[#D4AF37]/30" />
          <span className="text-[11px] font-bold tracking-widest text-[#8F7D60] uppercase">
            {lang === 'bn' ? 'অথবা' : 'OR'}
          </span>
          <div className="h-px flex-1 bg-[#D4AF37]/30" />
        </div>

        {/* 1-Click Google Auth Button */}
        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleGoogleSignIn()}
          className="flex h-[48px] w-full items-center justify-center gap-3 rounded-full border border-[#D4AF37]/60 border-b-[2.5px] border-b-[#B8860B]/48 bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF3DF_100%)] px-5 text-[14.5px] font-bold text-[#1A140B] shadow-[0_8px_18px_-4px_rgba(120,88,16,0.16),inset_0_1.5px_0_rgba(255,255,255,0.98)] transition-transform active:translate-y-[1px] hover:bg-white disabled:opacity-60 whitespace-nowrap"
        >
          {submittingGoogle ? (
            <>
              <IconSpinner className="h-4 w-4 text-[#8C5B04]" />
              <span>
                {lang === 'bn' ? 'গুগলের সাথে সংযোগ হচ্ছে...' : 'Connecting Google...'}
              </span>
            </>
          ) : (
            <>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white shadow-xs">
                <GoogleEmblem />
              </span>
              <span>
                {activeTab === 'register'
                  ? lang === 'bn'
                    ? 'গুগল দিয়ে রেজিস্টার করুন'
                    : 'Continue with Google'
                  : lang === 'bn'
                    ? 'গুগল দিয়ে লগইন করুন'
                    : 'Sign in with Google'}
              </span>
            </>
          )}
        </button>
      </div>

      {/* Forgot Password Support Modal */}
      {forgotOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A140B]/40 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setForgotOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-[22px] border border-[#D4AF37]/50 bg-[#FFFDF8] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#D4AF37]/25 pb-3">
              <h3 className="font-display text-base font-extrabold text-[#1A140B]">
                {lang === 'bn' ? 'পাসওয়ার্ড রিসেট সহায়তা' : 'Password Recovery'}
              </h3>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#7A6748] hover:bg-[#FAF5E8]"
              >
                <IconClose className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#5C4B32]">
              {lang === 'bn'
                ? 'ফোন নাম্বারের পাসওয়ার্ড ভুলে গেলে বা অ্যাকাউন্ট রিকভারি করতে আমাদের অফিসিয়াল টেলিগ্রাম সাপোর্টে আপনার UID বা ফোন নাম্বার দিন।'
                : 'To recover your phone password, message our official Telegram support with your registered phone number or UID.'}
            </p>
            <div className="mt-4 flex flex-col gap-2.5">
              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex h-10 w-full items-center justify-center rounded-full glass-3d-btn text-xs font-extrabold text-[#261803]"
              >
                {lang === 'bn' ? 'টেলিগ্রাম সাপোর্টে যান' : 'Contact Telegram Support'}
              </a>
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="h-9 w-full rounded-full border border-[#D4AF37]/40 text-xs font-bold text-[#7A6748]"
              >
                {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
