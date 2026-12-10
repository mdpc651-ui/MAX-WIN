import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Coins, Users } from 'lucide-react';
import type { Language } from '../i18n/translations';
import type {
  PublicUser,
  ReferralSummary,
  ReferralUidCheckResult,
} from '../types/auth';
import { getFriendlyFirebaseError } from '../services/firestoreService';
import {
  checkReferralUidUnified,
  claimReferralChestUnified,
  loadReferralSummaryUnified,
} from '../services/appApi';
import {
  IconCheck,
  IconCopy,
  IconGift,
  IconRefresh,
  IconSpinner,
} from './PremiumIcons';
import { WalletPageHeader } from './WalletShared';

interface ChestTier {
  target: number;
  bonus: number;
}

// 5 rows x 4 columns serpentine snake progression matching reference screenshot
const CHEST_ROWS: Array<{ direction: 'ltr' | 'rtl'; items: ChestTier[] }> = [
  {
    direction: 'ltr',
    items: [
      { target: 1, bonus: 90 },
      { target: 2, bonus: 100 },
      { target: 3, bonus: 110 },
      { target: 5, bonus: 240 },
    ],
  },
  {
    direction: 'rtl',
    items: [
      { target: 30, bonus: 1600 },
      { target: 20, bonus: 750 },
      { target: 15, bonus: 700 },
      { target: 10, bonus: 650 },
    ],
  },
  {
    direction: 'ltr',
    items: [
      { target: 50, bonus: 3400 },
      { target: 75, bonus: 4500 },
      { target: 100, bonus: 4750 },
      { target: 150, bonus: 10000 },
    ],
  },
  {
    direction: 'rtl',
    items: [
      { target: 750, bonus: 60000 },
      { target: 500, bonus: 46000 },
      { target: 300, bonus: 22000 },
      { target: 200, bonus: 10500 },
    ],
  },
  {
    direction: 'ltr',
    items: [
      { target: 1000, bonus: 62500 },
      { target: 1500, bonus: 130000 },
      { target: 2000, bonus: 135000 },
      { target: 3000, bonus: 280000 },
    ],
  },
];

function GoldCoinMini() {
  return <Coins className="h-3.5 w-3.5 shrink-0 text-[#D97706]" strokeWidth={2.2} aria-hidden="true" />;
}

function TreasureChestSvg({
  state,
}: {
  state: 'locked' | 'unlocked' | 'claimed';
}) {
  const isOpen = state === 'claimed';
  const isUnlocked = state === 'unlocked';

  return (
    <svg
      viewBox="0 0 72 64"
      fill="none"
      className={`h-13 w-14 sm:h-14 sm:w-16 select-none transition-transform duration-200 ${
        isUnlocked
          ? 'drop-shadow-[0_0_14px_rgba(250,204,21,0.75)] scale-105'
          : isOpen
            ? 'drop-shadow-[0_0_10px_rgba(34,197,94,0.45)]'
            : 'opacity-90'
      }`}
      aria-hidden="true"
    >
      {/* Golden aura behind unlocked/open chest */}
      {(isUnlocked || isOpen) && (
        <ellipse cx="36" cy="34" rx="28" ry="22" fill="#FACC15" opacity="0.22" />
      )}

      {isOpen ? (
        <>
          {/* Open Lid Tilted Back */}
          <path
            d="M12 22C12 13 22 9 36 9C50 9 60 13 60 22H12Z"
            fill="#0EA5E9"
            stroke="#FACC15"
            strokeWidth="3"
          />
          <path d="M22 11V22M50 11V22" stroke="#FACC15" strokeWidth="2.8" />
          {/* Glowing Coins Inside */}
          <ellipse cx="36" cy="27" rx="20" ry="6" fill="#FDE047" />
          <circle cx="27" cy="26" r="4" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1" />
          <circle cx="36" cy="24" r="4.5" fill="#FACC15" stroke="#FEF08A" strokeWidth="1" />
          <circle cx="45" cy="26" r="4" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1" />
        </>
      ) : (
        <>
          {/* Closed Top Lid */}
          <path
            d="M10 27C10 15 21 10 36 10C51 10 62 15 62 27H10Z"
            fill="#0284C7"
            stroke="#FACC15"
            strokeWidth="3.2"
          />
          <path d="M16 18H56" stroke="#38BDF8" strokeWidth="2" strokeOpacity="0.65" />
          <path d="M22 12V27M50 12V27" stroke="#FACC15" strokeWidth="3.2" />
        </>
      )}

      {/* Lower Chest Body */}
      <rect
        x="11"
        y="27"
        width="50"
        height="27"
        rx="5"
        fill="#0369A1"
        stroke="#FACC15"
        strokeWidth="3.2"
      />
      {/* Vertical Gold Straps */}
      <rect x="19" y="27" width="4.5" height="27" fill="#FACC15" />
      <rect x="48.5" y="27" width="4.5" height="27" fill="#FACC15" />
      {/* Center Turquoise Star Gem Clasp */}
      <polygon
        points="36,22 43,29 36,37 29,29"
        fill="#2DD4BF"
        stroke="#FDE047"
        strokeWidth="2.4"
      />
      <circle cx="36" cy="29.5" r="2.2" fill="#ECFEFF" />
      {/* Keyhole */}
      <circle cx="36" cy="43.5" r="2.3" fill="#FDE047" />
      <path d="M35 45H37L37.8 49H34.2L35 45Z" fill="#FDE047" />
    </svg>
  );
}

interface ReferPageProps {
  lang: Language;
  user: PublicUser | null;
  authToken: string | null;
  onBack: () => void;
  onOpenSupport: () => void;
  onUserUpdate?: (user: PublicUser) => void;
  onBalanceUpdated?: (nextBalance: number, user?: PublicUser) => void;
}

export default function ReferPage({
  lang,
  user,
  authToken,
  onBack,
  onOpenSupport,
  onUserUpdate,
  onBalanceUpdated,
}: ReferPageProps) {
  const [summary, setSummary] = useState<ReferralSummary>({
    totalInvited: user?.referralCount ?? 0,
    qualifiedDepositors: 0,
    totalDeposit: 0,
    totalTurnover: 0,
    claimedTiers: user?.claimedReferralTiers ?? [],
    referrals: [],
  });
  const [loadingSummary, setLoadingSummary] = useState(false);

  // UID check system state
  const [uidInput, setUidInput] = useState('');
  const [checkingUid, setCheckingUid] = useState(false);
  const [uidCheckError, setUidCheckError] = useState<string | null>(null);
  const [uidResult, setUidResult] = useState<ReferralUidCheckResult | null>(null);

  // Copy state
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);

  // Chest claim feedback
  const [claimingTarget, setClaimingTarget] = useState<number | null>(null);
  const [chestFeedback, setChestFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);
  const [showRulesModal, setShowRulesModal] = useState(false);

  const inviteCode = user?.inviteCode || '';
  const inviteLink =
    typeof window !== 'undefined' && inviteCode
      ? `${window.location.origin}/#/register?invitationCode=${encodeURIComponent(inviteCode)}`
      : '';

  const fetchSummary = useCallback(async () => {
    const targetUid = user?.id || authToken;
    if (!targetUid) return;
    setLoadingSummary(true);
    try {
      const data = await loadReferralSummaryUnified(targetUid, authToken);
      setSummary(data);
    } catch {
      // Retain existing summary
    } finally {
      setLoadingSummary(false);
    }
  }, [authToken, user?.id]);

  useEffect(() => {
    void fetchSummary();
  }, [fetchSummary]);

  const handleCheckUid = async (e: FormEvent) => {
    e.preventDefault();
    setUidCheckError(null);
    setUidResult(null);

    const cleanUid = uidInput.trim();
    if (!/^\d{4,12}$/.test(cleanUid)) {
      setUidCheckError(
        lang === 'bn'
          ? 'সঠিক ডিজিটের UID নম্বর লিখুন।'
          : 'Please enter a valid numeric UID.',
      );
      return;
    }

    const targetUid = user?.id || authToken;
    if (!targetUid) {
      setUidCheckError('Session expired. Please log in again.');
      return;
    }

    setCheckingUid(true);
    try {
      const result = await checkReferralUidUnified(targetUid, authToken, cleanUid);
      setUidResult(result);
    } catch (err) {
      setUidCheckError(
        getFriendlyFirebaseError(
          err,
          lang === 'bn' ? 'UID যাচাই করা যায়নি।' : 'Could not check UID.',
        ),
      );
    } finally {
      setCheckingUid(false);
    }
  };

  const handleCopy = async (kind: 'code' | 'link', value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      setCopiedType(null);
    }
  };

  const handleChestClick = async (tier: ChestTier) => {
    setChestFeedback(null);
    const alreadyClaimed = summary.claimedTiers.includes(tier.target);
    if (alreadyClaimed) {
      setChestFeedback({
        type: 'info',
        text:
          lang === 'bn'
            ? `+${tier.target} মেম্বার বক্সের ৳${tier.bonus.toLocaleString('en-US')} বোনাস ইতোমধ্যে নেওয়া হয়েছে।`
            : `Bonus ৳${tier.bonus.toLocaleString('en-US')} for +${tier.target} box already claimed.`,
      });
      return;
    }

    if (summary.qualifiedDepositors < tier.target) {
      const remaining = tier.target - summary.qualifiedDepositors;
      setChestFeedback({
        type: 'info',
        text:
          lang === 'bn'
            ? `এই বক্স ওপেন করতে আপনার রেফারে আরো ${remaining} জন ডিপোজিটকারী মেম্বার প্রয়োজন (বর্তমান: ${summary.qualifiedDepositors}/${tier.target})।`
            : `Invite & deposit ${remaining} more referral(s) to open this chest (${summary.qualifiedDepositors}/${tier.target}).`,
      });
      return;
    }

    const targetUid = user?.id || authToken;
    if (!targetUid) return;
    setClaimingTarget(tier.target);
    try {
      const data = await claimReferralChestUnified(targetUid, authToken, tier.target);

      setSummary((prev) => ({
        ...prev,
        claimedTiers: data.claimedTiers,
      }));
      onBalanceUpdated?.(data.balance, data.user);
      onUserUpdate?.(data.user);
      setChestFeedback({
        type: 'success',
        text:
          lang === 'bn'
            ? `অভিনন্দন! বক্স ওপেন করে ৳${Number(data.bonusAmount).toLocaleString('en-US')} বোনাস ব্যালেন্সে যোগ হয়েছে!`
            : `Chest opened! ৳${Number(data.bonusAmount).toLocaleString('en-US')} bonus credited to your balance!`,
      });
    } catch (err) {
      setChestFeedback({
        type: 'error',
        text: getFriendlyFirebaseError(err, 'Could not claim chest reward.'),
      });
    } finally {
      setClaimingTarget(null);
    }
  };

  return (
    <div className="relative min-h-dvh w-full flex flex-col">
      <WalletPageHeader
        title="Refer & Earn"
        onBack={onBack}
        onOpenSupport={onOpenSupport}
        showRightActions={false}
      />

      <main className="relative z-10 mx-auto w-full max-w-[620px] px-3.5 sm:px-5 pt-4 pb-4 space-y-4">
        {/* 1. UID CHECK SYSTEM */}
        <section
          aria-label="UID Referral Verification"
          className="glass-3d-card rounded-2xl p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[15px] font-bold text-[#1A140B]">
                {lang === 'bn' ? 'রেফার UID চেক করুন' : 'Check Referral UID'}
              </h2>
              <p className="mt-0.5 text-[11.5px] text-[#64543B]">
                {lang === 'bn'
                  ? 'কেউ আপনার রেফার কোডে অ্যাকাউন্ট খুলেছে কিনা তা UID দিয়ে যাচাই করুন'
                  : 'Verify if a member registered using your referral code'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void fetchSummary()}
              aria-label="Refresh referral summary"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/42 bg-white/88 text-[#A66E04] hover:border-[#B8860B]"
            >
              <IconRefresh className={`h-3.5 w-3.5 ${loadingSummary ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <form onSubmit={handleCheckUid} className="mt-3 flex gap-2" noValidate>
            <input
              type="text"
              inputMode="numeric"
              value={uidInput}
              onChange={(e) => {
                setUidInput(e.target.value);
                setUidCheckError(null);
              }}
              placeholder={lang === 'bn' ? 'মেম্বার UID লিখুন (যেমন: 12991502)' : 'Enter member UID'}
              className="h-11 flex-1 rounded-xl border border-[#D4AF37]/42 bg-white/88 px-3.5 font-mono text-sm text-[#1A140B] placeholder:font-sans placeholder:text-xs placeholder:text-[#8F7D60] focus:border-[#B8860B] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={checkingUid}
              className="flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl glass-3d-btn px-4 text-xs sm:text-[13px] font-extrabold text-[#261803] active:scale-[0.98] disabled:opacity-60"
            >
              {checkingUid ? (
                <IconSpinner className="h-4 w-4 text-[#261803]" />
              ) : (
                <span>{lang === 'bn' ? 'চেক করুন' : 'Check UID'}</span>
              )}
            </button>
          </form>

          {uidCheckError && (
            <p className="mt-2.5 text-xs font-medium text-rose-600">{uidCheckError}</p>
          )}

          {uidResult && (
            <div className="mt-3">
              {!uidResult.found ? (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                  {lang === 'bn'
                    ? 'এই UID আপনার রেফার কোডের মাধ্যমে যুক্ত কোনো মেম্বারের সাথে মেলেনি।'
                    : 'No member registered under your referral code matched this UID.'}
                </div>
              ) : !uidResult.isMyReferral ? (
                <div className="rounded-xl border border-amber-500/40 bg-amber-500/12 px-3.5 py-2.5 text-xs font-semibold text-amber-800">
                  {lang === 'bn'
                    ? 'এই UID আপনার রেফার কোডের মাধ্যমে অ্যাকাউন্ট খোলেনি।'
                    : 'This UID did not register under your referral code.'}
                </div>
              ) : (
                uidResult.member && (
                  <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                        <IconCheck className="h-4 w-4 shrink-0" />
                        {lang === 'bn'
                          ? 'আপনার রেফার কোডে অ্যাকাউন্ট খুলেছে!'
                          : 'Verified Under Your Referral Code'}
                      </span>
                      <span className="font-mono text-[11px] font-bold text-[#A66E04]">
                        UID: {uidResult.member.uid}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                      <div className="rounded-lg border border-[#D4AF37]/25 bg-white/85 px-2 py-1.5">
                        <p className="text-[10px] text-[#64543B]">Name</p>
                        <p className="text-xs font-bold text-[#1A140B] truncate">
                          {uidResult.member.nickname}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#D4AF37]/25 bg-white/85 px-2 py-1.5">
                        <p className="text-[10px] text-[#64543B]">Deposit</p>
                        <p className="font-mono text-xs font-bold text-[#A66E04]">
                          ৳{uidResult.member.totalDeposit.toLocaleString('en-US')}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#D4AF37]/25 bg-white/85 px-2 py-1.5">
                        <p className="text-[10px] text-[#64543B]">Turnover</p>
                        <p className="font-mono text-xs font-bold text-[#1A140B]">
                          ৳{uidResult.member.turnover.toLocaleString('en-US')}
                        </p>
                      </div>
                    </div>
                  </div>
                )
              )}
            </div>
          )}
        </section>

        {/* 2. COPY REFERRAL CODE & LINK */}
        <section
          aria-label="Copy Referral Code"
          className="glass-3d-card rounded-2xl p-4 space-y-3"
        >
          <h2 className="font-display text-[14.5px] font-bold text-[#1A140B]">
            {lang === 'bn' ? 'আপনার রেফার কোড ও লিংক' : 'Your Referral Code & Invite Link'}
          </h2>

          {/* Copy Code Row */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/32 bg-[#FAF5E8]/90 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-[11px] text-[#64543B]">
                {lang === 'bn' ? 'রেফার কোড' : 'Referral Code'}
              </p>
              <p className="font-mono text-base font-extrabold tracking-wider text-[#A66E04] truncate">
                {inviteCode || '--------'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy('code', inviteCode)}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg glass-3d-btn px-3.5 text-xs font-bold text-[#261803] active:scale-95"
            >
              {copiedType === 'code' ? (
                <>
                  <IconCheck className="h-3.5 w-3.5 text-emerald-700" />
                  <span>{lang === 'bn' ? 'কপি হয়েছে' : 'Copied'}</span>
                </>
              ) : (
                <>
                  <IconCopy className="h-3.5 w-3.5" />
                  <span>{lang === 'bn' ? 'কোড কপি' : 'Copy Code'}</span>
                </>
              )}
            </button>
          </div>

          {/* Copy Link Row */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/32 bg-[#FAF5E8]/90 px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="text-[11px] text-[#64543B]">
                {lang === 'bn' ? 'ইনভাইট লিংক' : 'Invite Link'}
              </p>
              <p className="font-mono text-xs text-[#1A140B] truncate">{inviteLink}</p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy('link', inviteLink)}
              className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-[#D4AF37]/50 bg-white px-3 text-xs font-bold text-[#A66E04] hover:border-[#B8860B] active:scale-95"
            >
              {copiedType === 'link' ? (
                <>
                  <IconCheck className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{lang === 'bn' ? 'কপি হয়েছে' : 'Copied'}</span>
                </>
              ) : (
                <>
                  <IconCopy className="h-3.5 w-3.5" />
                  <span>{lang === 'bn' ? 'লিংক কপি' : 'Copy Link'}</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* 3. REFERRAL STATS: INVITED COUNT + DEPOSIT + TURNOVER */}
        <section
          aria-label="Referral Statistics"
          className="glass-3d-card rounded-2xl p-4 space-y-3"
        >
          <h2 className="font-display text-[14.5px] font-bold text-[#1A140B]">
            {lang === 'bn'
              ? 'রেফার রিপোর্ট (অ্যাকাউন্ট, ডিপোজিট ও টার্নওভার)'
              : 'Referral Report (Members, Deposit & Turnover)'}
          </h2>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[#D4AF37]/28 bg-white/80 p-3">
              <p className="text-[11px] text-[#64543B]">
                {lang === 'bn' ? 'মোট রেফার অ্যাকাউন্ট' : 'Invited Members'}
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold text-[#1A140B] tabular-nums">
                {summary.totalInvited}
              </p>
            </div>

            <div className="rounded-xl border border-[#D4AF37]/28 bg-white/80 p-3">
              <p className="text-[11px] text-[#64543B]">
                {lang === 'bn' ? 'ডিপোজিটকারী মেম্বার' : 'Qualified Depositors'}
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold text-emerald-700 tabular-nums">
                {summary.qualifiedDepositors}
              </p>
            </div>

            <div className="rounded-xl border border-[#D4AF37]/28 bg-white/80 p-3">
              <p className="text-[11px] text-[#64543B]">
                {lang === 'bn' ? 'মোট রেফার ডিপোজিট' : 'Total Referral Deposit'}
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold text-[#A66E04] tabular-nums">
                ৳{summary.totalDeposit.toLocaleString('en-US', { maximumFractionDigits: 2 })}
              </p>
            </div>

            <div className="rounded-xl border border-[#D4AF37]/28 bg-white/80 p-3">
              <p className="text-[11px] text-[#64543B]">
                {lang === 'bn' ? 'মোট রেফার টার্নওভার' : 'Total Referral Turnover'}
              </p>
              <p className="mt-1 font-mono text-lg font-extrabold text-[#8C5B04] tabular-nums">
                ৳{summary.totalTurnover.toLocaleString('en-US', { maximumFractionDigits: 2 })}
              </p>
            </div>
          </div>

          {summary.referrals.length > 0 && (
            <div className="pt-1">
              <p className="mb-2 text-[11.5px] font-semibold text-[#5C4B32]">
                {lang === 'bn' ? 'আপনার রেফার করা মেম্বার তালিকা' : 'Invited Member Breakdown'}
              </p>
              <div className="max-h-40 space-y-1.5 overflow-y-auto pr-0.5">
                {summary.referrals.map((m) => (
                  <div
                    key={m.uid}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#D4AF37]/28 bg-white/80 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-[#1A140B] truncate">
                        {m.nickname}{' '}
                        <span className="font-mono text-[10.5px] text-[#7A6748]">
                          ({m.uid})
                        </span>
                      </p>
                      <p className="text-[10.5px] text-[#64543B]">
                        Deposit: ৳{m.totalDeposit.toLocaleString('en-US')} · Turnover: ৳
                        {m.turnover.toLocaleString('en-US')}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        m.hasDeposited
                          ? 'bg-emerald-500/15 text-emerald-700 border border-emerald-500/35'
                          : 'bg-[#EDE6D6] text-[#64543B]'
                      }`}
                    >
                      {m.hasDeposited ? 'Deposited' : 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* 4. INVITATION REWARDS TREASURE CHEST PROGRESSION GRID */}
        <section
          aria-label="Invitation Rewards"
          className="glass-3d-card rounded-2xl p-4"
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <IconGift className="h-5 w-5 text-[#B8860B]" />
              <h2 className="font-display text-base font-bold text-[#1A140B]">
                Invitation Rewards
              </h2>
              <button
                type="button"
                onClick={() => setShowRulesModal((prev) => !prev)}
                aria-label="Reward rules"
                className="flex h-5 w-5 items-center justify-center rounded-full border border-[#B8860B]/60 text-[11px] font-bold text-[#A66E04] hover:bg-[#F5C542]/15"
              >
                ?
              </button>
            </div>
            <span className="rounded-full border border-[#D4AF37]/45 bg-[#FEF7E0] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#A66E04]">
              {summary.qualifiedDepositors} Qualified
            </span>
          </div>

          {showRulesModal && (
            <div className="mb-4 rounded-xl border border-[#D4AF37]/40 bg-[#FEF7E0]/90 px-3.5 py-2.5 text-xs leading-relaxed text-[#4A3C28]">
              {lang === 'bn'
                ? 'আপনার রেফার কোড ব্যবহার করে নতুন মেম্বার অ্যাকাউন্ট খুলে ডিপোজিট করলে বক্স আনলক হবে। আনলক হওয়া বক্সে ক্লিক করলে সাথে সাথে বোনাস টাকা মূল ব্যালেন্সে যোগ হবে।'
                : 'Share your referral code or link. Once invited friends register and complete a deposit, the corresponding treasure chests unlock. Tap an unlocked chest to open it and claim your cash bonus!'}
            </div>
          )}

          {chestFeedback && (
            <div
              className={`mb-4 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                chestFeedback.type === 'success'
                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700'
                  : chestFeedback.type === 'error'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-700'
                    : 'border-[#D4AF37]/45 bg-[#FEF7E0] text-[#8C5B04]'
              }`}
            >
              {chestFeedback.text}
            </div>
          )}

          <div className="space-y-2">
            {CHEST_ROWS.map((row, rowIdx) => {
              const hasNextRow = rowIdx < CHEST_ROWS.length - 1;
              return (
                <div key={`row-${rowIdx}`}>
                  <div className="grid grid-cols-4 gap-1.5 sm:gap-2 items-center">
                    {row.items.map((tier, colIdx) => {
                      const isClaimed = summary.claimedTiers.includes(tier.target);
                      const isUnlocked =
                        !isClaimed && summary.qualifiedDepositors >= tier.target;
                      const state: 'locked' | 'unlocked' | 'claimed' = isClaimed
                        ? 'claimed'
                        : isUnlocked
                          ? 'unlocked'
                          : 'locked';
                      const isClaiming = claimingTarget === tier.target;

                      return (
                        <div key={tier.target} className="relative flex flex-col items-center">
                          {/* Horizontal Arrow to Next Chest */}
                          {colIdx < 3 && (
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute -right-2 top-1/2 -translate-y-1/2 z-10 text-[#B8860B]/45 text-sm font-bold"
                            >
                              {row.direction === 'ltr' ? '›' : '‹'}
                            </span>
                          )}

                          <button
                            type="button"
                            disabled={isClaiming}
                            onClick={() => void handleChestClick(tier)}
                            className={`group flex w-full flex-col items-center rounded-xl py-1.5 px-1 transition-all active:scale-95 ${
                              isUnlocked
                                ? 'bg-[#FEF6D8]/90 ring-1 ring-[#D4AF37]'
                                : isClaimed
                                  ? 'bg-emerald-500/10 ring-1 ring-emerald-500/45'
                                  : 'hover:bg-[#FEF8E7]/85'
                            }`}
                          >
                            {/* Top Bonus Amount + Coin */}
                            <div className="flex items-center justify-center gap-1">
                              <span className="font-mono text-[11.5px] sm:text-xs font-extrabold text-[#A66E04] tabular-nums">
                                +{tier.bonus}
                              </span>
                              <GoldCoinMini />
                            </div>

                            {/* Treasure Chest Graphic */}
                            <div className="relative my-0.5 flex items-center justify-center">
                              {isClaiming ? (
                                <div className="flex h-13 w-14 sm:h-14 sm:w-16 items-center justify-center">
                                  <IconSpinner className="h-6 w-6 text-[#A66E04]" />
                                </div>
                              ) : (
                                <TreasureChestSvg state={state} />
                              )}

                              {isUnlocked && (
                                <span className="absolute -bottom-0.5 rounded-full bg-[#F5C542] px-1.5 py-[1px] text-[8.5px] font-black uppercase tracking-wider text-[#261803] shadow-sm">
                                  OPEN
                                </span>
                              )}
                              {isClaimed && (
                                <span className="absolute -bottom-0.5 rounded-full bg-emerald-600 px-1.5 py-[1px] text-[8.5px] font-black uppercase tracking-wider text-white shadow-sm">
                                  ✓
                                </span>
                              )}
                            </div>

                            {/* Bottom People Count Pill */}
                            <div className="mt-0.5 inline-flex items-center justify-center gap-1 rounded-full border border-[#D4AF37]/40 bg-[#FAF3E0] px-2.5 py-0.5">
                              <Users className="h-3 w-3 text-[#A66E04]" strokeWidth={2.2} aria-hidden="true" />
                              <span className="font-mono text-[11px] font-bold text-[#1A140B] tabular-nums">
                                +{tier.target}
                              </span>
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Snake Vertical Down Arrow Between Rows */}
                  {hasNextRow && (
                    <div className="grid grid-cols-4 py-0.5">
                      <div className="flex justify-center">
                        {row.direction === 'rtl' && (
                          <span className="text-[#B8860B]/45 text-sm font-bold leading-none">
                            ⌄
                          </span>
                        )}
                      </div>
                      <div />
                      <div />
                      <div className="flex justify-center">
                        {row.direction === 'ltr' && (
                          <span className="text-[#B8860B]/45 text-sm font-bold leading-none">
                            ⌄
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
