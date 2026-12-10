import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ClipboardList, FileText } from 'lucide-react';
import type { Language } from '../i18n/translations';
import type { GiftRedemptionRecord, PublicUser } from '../types/auth';
import { getFriendlyFirebaseError } from '../services/firestoreService';
import { redeemGiftCodeUnified } from '../services/appApi';
import { buildProxiedImageUrl } from '../utils/safeFetch';
import {
  IconAlert,
  IconCheck,
  IconChevronBack,
  IconSpinner,
} from './PremiumIcons';

const GIFT_BANNER_PRIMARY_URL = '/assets/aistudio/1796814194759_aba7d185.jpg';
const GIFT_BANNER_REMOTE_FALLBACK = buildProxiedImageUrl(
  'https://i.postimg.cc/ph6FxyHd/1796814194759.jpg',
);

interface GiftPageProps {
  lang: Language;
  userId?: string;
  authToken: string | null;
  giftRedemptions: GiftRedemptionRecord[];
  initialCode?: string;
  onBack: () => void;
  onRedeemed: (
    nextBalance: number,
    nextRecords: GiftRedemptionRecord[],
    updatedUser?: PublicUser,
  ) => void;
}

export default function GiftPage({
  lang,
  userId,
  authToken,
  giftRedemptions,
  initialCode = '',
  onBack,
  onRedeemed,
}: GiftPageProps) {
  const [bannerSrc, setBannerSrc] = useState(GIFT_BANNER_PRIMARY_URL);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [codeInput, setCodeInput] = useState(initialCode);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const recordsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialCode) {
      setCodeInput(initialCode);
    }
  }, [initialCode]);

  const handleBannerError = () => {
    if (bannerSrc !== GIFT_BANNER_REMOTE_FALLBACK) {
      setBannerSrc(GIFT_BANNER_REMOTE_FALLBACK);
    } else {
      setBannerFailed(true);
    }
  };

  const handleScrollToRecords = () => {
    recordsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleaned = codeInput.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{4,24}$/.test(cleaned)) {
      setErrorMsg(
        lang === 'bn'
          ? 'অনুগ্রহ করে সঠিক গিফট কোড লিখুন।'
          : 'Please enter a valid gift code.',
      );
      return;
    }

    const targetUid = userId || authToken;
    if (!targetUid) {
      setErrorMsg(
        lang === 'bn'
          ? 'সেশন পাওয়া যায়নি। আবার লগইন করুন।'
          : 'Session expired. Please sign in again.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const { bonusAmount, snapshot } = await redeemGiftCodeUnified(
        targetUid,
        authToken,
        cleaned,
      );

      setSuccessMsg(
        lang === 'bn'
          ? `অভিনন্দন! ৳${bonusAmount.toLocaleString('en-US')} বোনাস আপনার ওয়ালেটে যুক্ত হয়েছে।`
          : `Success! ৳${bonusAmount.toLocaleString('en-US')} bonus has been credited to your wallet.`,
      );
      setCodeInput('');
      onRedeemed(snapshot.balance, snapshot.giftRedemptions, snapshot.user);
    } catch (err) {
      setErrorMsg(
        getFriendlyFirebaseError(
          err,
          lang === 'bn' ? 'গিফট কোড রিডিম করা যায়নি।' : 'Could not redeem gift code.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Reward Redemption Code"
      className="mx-auto min-h-dvh w-full max-w-[620px] pb-4"
    >
      {/* Top Sticky App Bar matching screenshot: Back < | Reward Redemption Code | Clipboard Records Icon */}
      <header className="glass-3d-bar sticky top-0 z-30 w-full border-b border-[#D4AF37]/30 gpu-layer">
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-[#D4AF37]/30 via-[#F5C542] to-[#D4AF37]/30"
        />
        <div className="mx-auto flex h-13 sm:h-14 w-full max-w-[620px] items-center justify-between px-2.5 sm:px-5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#1A140B] transition-colors hover:bg-[#F5C542]/15"
          >
            <IconChevronBack className="h-5 w-5" />
          </button>

          <h1 className="font-display text-[17px] sm:text-lg font-bold tracking-wide text-[#1A140B] truncate">
            Reward Redemption Code
          </h1>

          <button
            type="button"
            onClick={handleScrollToRecords}
            aria-label="View Redemption Records"
            className="flex h-11 w-11 items-center justify-center rounded-full text-[#A66E04] transition-colors hover:bg-[#F5C542]/15 hover:text-[#7A5103]"
          >
            <ClipboardList className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="px-3.5 pt-3.5 sm:px-5 sm:pt-4 space-y-3.5">
        {/* Top Promotional Community Bonus Banner Card */}
        <div className="glass-3d-card overflow-hidden rounded-[18px]">
          {bannerFailed ? (
            <div className="flex aspect-[2.35/1] w-full flex-col items-center justify-center bg-[radial-gradient(circle_at_50%_35%,rgba(245,197,66,0.28),rgba(250,245,232,0.98)_75%)] p-4 text-center">
              <p className="font-display text-lg font-extrabold tracking-wide text-[#A66E04]">
                MAX WIN COMMUNITY BONUS
              </p>
              <p className="mt-1 text-xs text-[#5C4B32]">
                Enter your official gift code below to claim rewards
              </p>
            </div>
          ) : (
            <img
              src={bannerSrc}
              alt="MAX WIN Join The Community Claim Your Bonus"
              referrerPolicy="no-referrer"
              decoding="async"
              onError={handleBannerError}
              className="block w-full aspect-[2.35/1] object-cover object-center select-none"
            />
          )}
        </div>

        {/* Gift Code Redemption Input Card */}
        <form
          onSubmit={handleSubmit}
          className="glass-3d-card rounded-[18px] p-4 sm:p-5"
        >
          <p className="text-[14.5px] sm:text-[15px] font-semibold text-[#1A140B]">
            {lang === 'bn' ? 'হাই! আপনার জন্য আমাদের একটি উপহার আছে' : 'Hi! We have a gift for you'}
          </p>

          <div className="mt-3.5">
            <input
              type="text"
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value.toUpperCase());
                setErrorMsg(null);
                setSuccessMsg(null);
              }}
              maxLength={24}
              autoCapitalize="characters"
              autoComplete="off"
              placeholder={lang === 'bn' ? 'অনুগ্রহ করে গিফট কোড লিখুন' : 'Please enter the gift code'}
              aria-label="Gift code"
              className="h-12 w-full rounded-xl border border-[#D4AF37]/42 bg-white/88 px-4 font-mono text-sm font-semibold tracking-wider text-[#1A140B] placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-[#8F7D60] focus:border-[#B8860B] focus:bg-white focus:outline-none"
            />
          </div>

          {errorMsg && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-700">
              <IconAlert className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3 py-2 text-xs font-medium text-emerald-700">
              <IconCheck className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full glass-3d-btn text-[15px] font-bold tracking-wide text-[#261803] disabled:opacity-60 gpu-layer"
          >
            {submitting && <IconSpinner className="h-4 w-4" />}
            <span>{submitting ? (lang === 'bn' ? 'যাচাই হচ্ছে...' : 'Processing...') : 'Confirm'}</span>
          </button>
        </form>

        {/* Claim Time | Bonus Table Header & Records */}
        <div ref={recordsRef} className="pt-0.5">
          <div className="glass-3d-card grid grid-cols-2 rounded-xl px-4 py-2.5 text-center text-[13.5px] font-semibold text-[#1A140B]">
            <span>Claim Time</span>
            <span>Bonus</span>
          </div>

          {giftRedemptions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-[#D4AF37]/30 bg-[#FAF5E8]/85 text-[#C8B282]">
                <FileText className="h-10 w-10" strokeWidth={1.6} aria-hidden="true" />
              </div>
              <p className="mt-3 text-xs font-medium text-[#7A6748]">
                {lang === 'bn' ? 'কোনো রেকর্ড নেই' : 'No Records'}
              </p>
            </div>
          ) : (
            <div className="mt-2.5 space-y-2">
              {giftRedemptions.map((item) => (
                <div
                  key={item.id}
                  className="glass-3d-card grid grid-cols-2 items-center rounded-xl px-4 py-3 text-center"
                >
                  <div className="min-w-0 text-left sm:text-center">
                    <p className="font-mono text-xs font-medium text-[#1A140B] tabular-nums">
                      {new Date(item.createdAt).toLocaleString([], {
                        year: 'numeric',
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#64543B]">
                      {item.code}
                    </p>
                  </div>
                  <div className="font-mono text-sm font-bold text-[#A66E04] tabular-nums">
                    +৳{item.bonusAmount.toLocaleString('en-US', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
