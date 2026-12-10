import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CreditCard, ShieldCheck, ThumbsUp } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Language } from '../i18n/translations';
import {
  addSavedWithdrawAccountUnified,
  loadMergedSitePublicConfig,
  removeSavedWithdrawAccountUnified,
  submitWithdrawalOrderUnified,
} from '../services/appApi';
import { cleanWalletNumber, getFriendlyFirebaseError } from '../services/firestoreService';
import type {
  DepositMethod,
  DepositRecord,
  PublicUser,
  SavedWithdrawAccount,
  SitePublicConfig,
  WithdrawRecord,
} from '../types/auth';
import {
  IconCheck,
  IconChevronDown,
  IconChevronForward,
  IconClose,
  IconProfile,
  IconSpinner,
} from './PremiumIcons';
import {
  DualBalanceCards,
  formatDateYmd,
  getMethodIcon,
  getMethodLabel,
  maskWalletNumber,
  PAYMENT_ASSET_URLS,
  WalletPageHeader,
} from './WalletShared';

type WithdrawChannel = 'ewallet' | 'usdt';

const BIND_WALLET_OPTIONS: Array<{ id: DepositMethod; label: string; icon: string }> = [
  { id: 'nagad', label: 'NAGAD', icon: PAYMENT_ASSET_URLS.nagad },
  { id: 'bkash', label: 'bKash', icon: PAYMENT_ASSET_URLS.bkash },
  { id: 'rocket', label: 'Rocket', icon: PAYMENT_ASSET_URLS.ewallet },
  { id: 'usdt', label: 'USDT (TRC20)', icon: PAYMENT_ASSET_URLS.usdt },
];

interface WithdrawPageProps {
  lang: Language;
  balance: number;
  wagerRequired?: number;
  user: PublicUser | null;
  authToken: string | null;
  deposits: DepositRecord[];
  withdrawals: WithdrawRecord[];
  savedAccounts: SavedWithdrawAccount[];
  refreshingWallet: boolean;
  onRefreshWallet: () => void;
  onBack: () => void;
  onOpenHistory: () => void;
  onOpenSupport: () => void;
  onBalanceUpdated: (
    nextBalance: number,
    deposits: DepositRecord[],
    withdrawals: WithdrawRecord[],
    user?: PublicUser,
  ) => void;
  onSavedAccountsUpdated: (accounts: SavedWithdrawAccount[], user?: PublicUser) => void;
}

export default function WithdrawPage({
  lang,
  balance,
  wagerRequired = 0,
  user,
  authToken,
  withdrawals,
  savedAccounts,
  refreshingWallet,
  onRefreshWallet,
  onBack,
  onOpenHistory,
  onOpenSupport,
  onBalanceUpdated,
  onSavedAccountsUpdated,
}: WithdrawPageProps) {
  const [withdrawChannel, setWithdrawChannel] = useState<WithdrawChannel>('ewallet');
  const [amountInput, setAmountInput] = useState<string>('');
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [siteConfig, setSiteConfig] = useState<SitePublicConfig | null>(null);

  // Add/Manage E-Wallet Payment Method Modal
  const [bindModalOpen, setBindModalOpen] = useState(false);
  const [walletDropdownOpen, setWalletDropdownOpen] = useState(false);
  const [bindMethod, setBindMethod] = useState<DepositMethod>('nagad');
  const [bindHolder, setBindHolder] = useState<string>(user?.nickname || '');
  const [bindNumber, setBindNumber] = useState<string>('');
  const [bindSubmitting, setBindSubmitting] = useState(false);
  const [bindError, setBindError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadMergedSitePublicConfig()
      .then((cfg) => {
        if (!cancelled) setSiteConfig(cfg);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const minWithdrawLimit = siteConfig?.limits?.minWithdraw ?? 100;
  const maxWithdrawLimit = siteConfig?.limits?.maxWithdraw ?? 50000;

  const channelAccounts = useMemo(() => {
    if (withdrawChannel === 'usdt') {
      return savedAccounts.filter((acc) => acc.method === 'usdt');
    }
    return savedAccounts.filter((acc) => acc.method !== 'usdt');
  }, [savedAccounts, withdrawChannel]);

  const activeSavedAccount = useMemo(() => {
    if (channelAccounts.length === 0) return null;
    return (
      channelAccounts.find((acc) => acc.id === selectedAccountId) || channelAccounts[0]
    );
  }, [channelAccounts, selectedAccountId]);

  useEffect(() => {
    if (activeSavedAccount) {
      setSelectedAccountId(activeSavedAccount.id);
    }
  }, [activeSavedAccount]);

  useEffect(() => {
    if (!bindModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBindModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bindModalOpen]);

  const todayStats = useMemo(() => {
    const todayPrefix = formatDateYmd(new Date());
    const todaysWithdrawals = withdrawals.filter((w) => w.createdAt.startsWith(todayPrefix));
    const withdrawnToday = todaysWithdrawals.reduce((acc, w) => acc + w.amount, 0);
    return {
      remainingLimit: Math.max(0, maxWithdrawLimit - withdrawnToday),
      remainingCount: Math.max(0, 3 - todaysWithdrawals.length),
    };
  }, [maxWithdrawLimit, withdrawals]);

  const handleOpenBindModal = () => {
    setBindMethod(withdrawChannel === 'usdt' ? 'usdt' : 'nagad');
    setBindHolder(user?.nickname || '');
    setBindNumber('');
    setBindError(null);
    setWalletDropdownOpen(false);
    setBindModalOpen(true);
  };

  const handleSaveAccount = async (e: FormEvent) => {
    e.preventDefault();
    setBindError(null);

    const cleanHolder = bindHolder.trim();
    if (!/^[a-zA-Z0-9_\-. ]{2,40}$/.test(cleanHolder)) {
      setBindError(
        lang === 'bn'
          ? 'সঠিক অ্যাকাউন্ট হোল্ডার নাম লিখুন (২-৪০ অক্ষর)।'
          : 'Enter a valid account holder name (2-40 characters).',
      );
      return;
    }

    const cleanNumber = cleanWalletNumber(bindMethod, bindNumber);
    if (!/^[a-zA-Z0-9+_]{5,48}$/.test(cleanNumber)) {
      setBindError(
        lang === 'bn'
          ? 'সঠিক ওয়ালেট বা অ্যাকাউন্ট নম্বর লিখুন (হাইফেন ছাড়া)।'
          : 'Please enter a valid continuous wallet or account number.',
      );
      return;
    }

    if (!authToken || !user?.id) {
      setBindError(
        lang === 'bn' ? 'সেশন শেষ হয়েছে। আবার লগইন করুন।' : 'Session expired. Please log in.',
      );
      return;
    }

    setBindSubmitting(true);
    try {
      const result = await addSavedWithdrawAccountUnified(
        user.id,
        authToken,
        bindMethod,
        cleanHolder,
        cleanNumber,
      );

      const nextAccounts = result.savedAccounts;
      onSavedAccountsUpdated(
        nextAccounts,
        user ? { ...user, savedAccounts: nextAccounts } : undefined,
      );
      if (result.savedAccount.method === 'usdt') {
        setWithdrawChannel('usdt');
      } else {
        setWithdrawChannel('ewallet');
      }
      setSelectedAccountId(result.savedAccount.id);
      setBindModalOpen(false);
      setSuccessMsg(
        lang === 'bn'
          ? 'উইথড্র নাম্বার সফলভাবে সেভ হয়েছে!'
          : 'Withdrawal number saved successfully!',
      );
    } catch (err) {
      setBindError(
        getFriendlyFirebaseError(
          err,
          lang === 'bn'
            ? 'নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।'
            : 'Unable to save wallet number.',
        ),
      );
    } finally {
      setBindSubmitting(false);
    }
  };

  const handleDeleteSavedAccount = async (accountId: string) => {
    if (!authToken || !user?.id) return;
    try {
      const nextAccounts = await removeSavedWithdrawAccountUnified(user.id, authToken, accountId);
      onSavedAccountsUpdated(
        nextAccounts,
        user ? { ...user, savedAccounts: nextAccounts } : undefined,
      );
    } catch {
      // Ignore transient error
    }
  };

  const handleWithdrawSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!activeSavedAccount) {
      handleOpenBindModal();
      return;
    }

    if (wagerRequired > 0) {
      setErrorMsg(
        lang === 'bn'
          ? `উইথড্র করতে আরও ৳${wagerRequired.toFixed(2)} টার্নওভার সম্পন্ন করুন।`
          : `Remaining wager required to withdraw: ৳${wagerRequired.toFixed(2)}`,
      );
      return;
    }

    const numericAmount = Number(amountInput);
    if (
      !Number.isFinite(numericAmount) ||
      numericAmount < minWithdrawLimit ||
      numericAmount > maxWithdrawLimit
    ) {
      setErrorMsg(
        lang === 'bn'
          ? `উইথড্র পরিমাণ ৳${minWithdrawLimit.toLocaleString('en-US')} থেকে ৳${maxWithdrawLimit.toLocaleString('en-US')} এর মধ্যে হতে হবে।`
          : `Withdrawal amount must be between ৳${minWithdrawLimit.toLocaleString('en-US')} and ৳${maxWithdrawLimit.toLocaleString('en-US')}.`,
      );
      return;
    }

    if (numericAmount > balance) {
      setErrorMsg(
        lang === 'bn'
          ? 'আপনার অ্যাকাউন্টে পর্যাপ্ত ব্যালেন্স নেই।'
          : 'Insufficient balance for this withdrawal.',
      );
      return;
    }

    if (!authToken || !user?.id) {
      setErrorMsg(
        lang === 'bn' ? 'সেশন পাওয়া যায়নি। পুনরায় লগইন করুন।' : 'Session expired.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const snapshot = await submitWithdrawalOrderUnified(
        user.id,
        authToken,
        activeSavedAccount.method,
        numericAmount,
        cleanWalletNumber(activeSavedAccount.method, activeSavedAccount.accountNumber),
        activeSavedAccount.id,
      );

      onBalanceUpdated(
        snapshot.balance,
        snapshot.deposits,
        snapshot.withdrawals,
        snapshot.user,
      );
      setAmountInput('');
      setSuccessMsg(
        lang === 'bn'
          ? `৳${numericAmount.toLocaleString('en-US')} উইথড্র রিকোয়েস্ট সাবমিট হয়েছে।`
          : `৳${numericAmount.toLocaleString('en-US')} withdrawal request submitted.`,
      );
    } catch (err) {
      setErrorMsg(
        getFriendlyFirebaseError(
          err,
          lang === 'bn' ? 'উইথড্র সম্পন্ন করা যায়নি।' : 'Withdrawal failed.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activeBindOption =
    BIND_WALLET_OPTIONS.find((opt) => opt.id === bindMethod) || BIND_WALLET_OPTIONS[0];

  const withdrawableBalance = wagerRequired > 0 ? 0 : balance;
  const numericAmount = Number(amountInput);
  const canWithdraw =
    Boolean(activeSavedAccount) &&
    wagerRequired <= 0 &&
    Number.isFinite(numericAmount) &&
    numericAmount >= minWithdrawLimit &&
    numericAmount <= maxWithdrawLimit &&
    numericAmount <= withdrawableBalance;

  return (
    <div className="relative min-h-dvh w-full flex flex-col">
      <WalletPageHeader
        title="Withdraw"
        telegramUrl={siteConfig?.telegramUrl}
        onBack={onBack}
        onOpenSupport={onOpenSupport}
        onOpenHistory={onOpenHistory}
      />

      <main className="relative z-10 mx-auto flex w-full max-w-[620px] flex-1 flex-col px-4 pt-4 pb-5">
        <form onSubmit={handleWithdrawSubmit} className="flex-1 flex flex-col" noValidate>
          <div className="flex-1 space-y-4">
            {/* Ultra-4K Payout Protection Header Strip */}
            <div className="flex items-center justify-between rounded-2xl border border-[#D4AF37]/45 bg-[linear-gradient(135deg,#FFFDF7_0%,#FAF2DB_100%)] px-3.5 py-2 text-xs shadow-xs">
              <div className="flex items-center gap-2 font-bold text-[#044E33]">
                <ShieldCheck className="h-4 w-4 text-[#059669]" />
                <span>Fast Payout Express Verification</span>
              </div>
              <span className="font-mono text-[10.5px] font-bold text-[#8C5B04]">24/7 Active</span>
            </div>

            {/* Dual Balance Cards */}
            <DualBalanceCards
              balance={balance}
              wagerRequired={wagerRequired}
              refreshingWallet={refreshingWallet}
              onRefreshWallet={onRefreshWallet}
            />

            {/* Withdrawal Amount Input */}
            <div>
              <p className="text-[13px] font-semibold text-[#1A140B]">
                Withdrawal amount: Min: ৳{minWithdrawLimit.toLocaleString('en-US')} Max: ৳
                {maxWithdrawLimit.toLocaleString('en-US')}
              </p>

              <div className="mt-2.5 flex h-12 items-center rounded-xl border border-[#D4AF37]/55 border-b-[2.5px] border-b-[#B8860B]/45 bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF4E4_100%)] px-3.5 shadow-[0_8px_18px_-4px_rgba(120,88,16,0.12),inset_0_2px_0_rgba(255,255,255,0.98)] focus-within:border-[#B8860B] focus-within:bg-white">
                <span className="font-mono text-base font-bold text-[#1A140B]">৳</span>
                <span className="mx-3 h-4 w-[1px] bg-[#D4AF37]/35" />
                <input
                  type="number"
                  min={minWithdrawLimit}
                  max={maxWithdrawLimit}
                  step="1"
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(e.target.value);
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  placeholder="Enter amount"
                  className="h-full w-full bg-transparent font-mono text-[15px] font-bold text-[#A66E04] placeholder:font-sans placeholder:font-normal placeholder:text-[#8F7D60] focus:outline-none"
                />
                <span className="mx-2.5 h-4 w-[1px] bg-[#D4AF37]/35" />
                <button
                  type="button"
                  onClick={() => {
                    const maxPossible = Math.min(withdrawableBalance, maxWithdrawLimit);
                    setAmountInput(maxPossible > 0 ? String(Math.floor(maxPossible)) : '0');
                    setErrorMsg(null);
                  }}
                  className="shrink-0 px-1 text-[13px] font-bold text-[#A66E04] hover:text-[#7A5103]"
                >
                  All
                </button>
              </div>
            </div>

            {/* Bound / Saved Account Selector Card */}
            <button
              type="button"
              onClick={handleOpenBindModal}
              className="glass-3d-card flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3.5 text-left transition-colors hover:border-[#B8860B]/65"
            >
              {activeSavedAccount ? (
                <>
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex flex-col items-center justify-center shrink-0 w-14">
                      <img
                        src={
                          activeSavedAccount.method === 'usdt'
                            ? PAYMENT_ASSET_URLS.usdt
                            : PAYMENT_ASSET_URLS.ewallet
                        }
                        alt={activeSavedAccount.method}
                        className="h-8 w-8 object-contain"
                      />
                      <span className="mt-1 text-[11px] font-bold tracking-wide text-[#1A140B]">
                        {getMethodLabel(activeSavedAccount.method)}
                      </span>
                    </div>
                    <span className="h-10 w-[1px] bg-[#D4AF37]/25 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-mono text-[15px] font-bold text-[#1A140B] truncate">
                        {maskWalletNumber(activeSavedAccount.accountNumber)}
                      </p>
                      <p className="text-[11px] text-[#64543B] truncate">
                        {activeSavedAccount.accountHolder}
                      </p>
                    </div>
                  </div>
                  <IconChevronForward className="h-4 w-4 shrink-0 text-[#7A6748]" />
                </>
              ) : (
                <>
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="flex flex-col items-center justify-center shrink-0 w-14">
                      <img
                        src={
                          withdrawChannel === 'usdt'
                            ? PAYMENT_ASSET_URLS.usdt
                            : PAYMENT_ASSET_URLS.ewallet
                        }
                        alt="E-Wallet"
                        className="h-8 w-8 object-contain"
                      />
                      <span className="mt-1 text-[11px] font-bold tracking-wide text-[#64543B]">
                        {withdrawChannel === 'usdt' ? 'USDT' : 'WALLET'}
                      </span>
                    </div>
                    <span className="h-10 w-[1px] bg-[#D4AF37]/25 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#A66E04]">
                        {lang === 'bn' ? 'উইথড্র নাম্বার সেভ করুন' : 'Add E-Wallet Account'}
                      </p>
                      <p className="text-[11px] text-[#64543B] truncate">
                        {lang === 'bn'
                          ? 'ট্যাপ করে নাম্বার সেভ করুন'
                          : 'Tap to save withdrawal number'}
                      </p>
                    </div>
                  </div>
                  <IconChevronForward className="h-4 w-4 shrink-0 text-[#A66E04]" />
                </>
              )}
            </button>

            {/* Payment Methods (E-Wallet & USDT) */}
            <div className="pt-1">
              <p className="mb-3 text-[13px] font-semibold text-[#1A140B]">
                Payment methods <span className="text-rose-600">*</span>
              </p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setWithdrawChannel('ewallet');
                    setErrorMsg(null);
                  }}
                  className={`relative flex h-13 items-center justify-center gap-2 rounded-2xl px-3 transition-transform active:translate-y-[1.5px] ${
                    withdrawChannel === 'ewallet'
                      ? 'tab-3d-active text-[#261803]'
                      : 'tab-3d-idle text-[#5C4B32] hover:text-[#1A140B]'
                  }`}
                >
                  <span className="absolute -top-2 -left-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#B91C1C] text-white shadow-sm">
                    <ThumbsUp className="h-3 w-3" strokeWidth={2.3} aria-hidden="true" />
                  </span>
                  <img
                    src={PAYMENT_ASSET_URLS.ewallet}
                    alt="E-Wallet"
                    className="h-7 w-7 object-contain"
                  />
                  <span className="text-[13px] font-bold">E-Wallet</span>
                  {withdrawChannel === 'ewallet' && (
                    <span className="absolute bottom-0 right-0 flex h-4 w-5 items-end justify-end rounded-br-[12px] bg-[linear-gradient(135deg,transparent_50%,#8C5B04_50%)] pr-0.5 pb-0.5 text-white">
                      <IconCheck className="h-2.5 w-2.5" />
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setWithdrawChannel('usdt');
                    setErrorMsg(null);
                  }}
                  className={`relative flex h-13 items-center justify-center gap-2 rounded-2xl px-3 transition-transform active:translate-y-[1.5px] ${
                    withdrawChannel === 'usdt'
                      ? 'tab-3d-active text-[#261803]'
                      : 'tab-3d-idle text-[#5C4B32] hover:text-[#1A140B]'
                  }`}
                >
                  <img
                    src={PAYMENT_ASSET_URLS.usdt}
                    alt="USDT"
                    className="h-7 w-7 object-contain"
                  />
                  <span className="text-[13px] font-bold">USDT</span>
                  {withdrawChannel === 'usdt' && (
                    <span className="absolute bottom-0 right-0 flex h-4 w-5 items-end justify-end rounded-br-[12px] bg-[linear-gradient(135deg,transparent_50%,#8C5B04_50%)] pr-0.5 pb-0.5 text-white">
                      <IconCheck className="h-2.5 w-2.5" />
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Limit Summary Rows */}
            <div className="space-y-2.5 pt-1">
              <div className="glass-3d-card flex items-center justify-between rounded-xl px-4 py-3 text-[13px]">
                <span className="text-[#5C4B32]">Remaining Withdrawal Limit:</span>
                <span className="font-mono font-bold text-[#1A140B]">
                  ৳
                  {todayStats.remainingLimit.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
              <div className="glass-3d-card flex items-center justify-between rounded-xl px-4 py-3 text-[13px]">
                <span className="text-[#5C4B32]">Withdrawal Daily Limit:</span>
                <span className="font-mono font-bold text-[#1A140B]">
                  {todayStats.remainingCount}
                </span>
              </div>
              <div className="glass-3d-card flex items-center justify-between rounded-xl px-4 py-3 text-[13px]">
                <span className="text-[#5C4B32]">Wager Required to Withdraw:</span>
                <span
                  className={`font-mono font-bold ${
                    wagerRequired > 0 ? 'text-[#A66E04]' : 'text-[#1A140B]'
                  }`}
                >
                  ৳
                  {wagerRequired.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 rounded-2xl border border-[#D4AF37]/30 bg-white/75 p-3.5 text-[12px] leading-relaxed text-[#5C4B32]">
              <p className="text-[13px] font-bold text-[#1A140B]">উইথড্র তথ্য:</p>
              <p>
                সাধারণত উইথড্র অনুমোদনের পর সরাসরি আপনার মোবাইল ওয়ালেটে টাকা পৌঁছে যাবে এবং নোটিফিকেশন পাবেন।
              </p>
            </div>

            {errorMsg && (
              <p className="text-center text-xs font-medium text-rose-600">{errorMsg}</p>
            )}

            {successMsg && (
              <p className="rounded-xl border border-emerald-500/35 bg-emerald-500/12 px-3.5 py-2.5 text-center text-xs font-semibold text-emerald-700">
                {successMsg}
              </p>
            )}
          </div>

          <div className="pt-6">
            <button
              type="submit"
              disabled={submitting}
              className={`flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-extrabold tracking-wide transition-all active:scale-[0.98] disabled:opacity-60 ${
                canWithdraw
                  ? 'glass-3d-btn text-[#261803]'
                  : 'border border-[#D4AF37]/25 bg-[#EDE6D6] text-[#8F7D60]'
              }`}
            >
              {submitting ? (
                <>
                  <IconSpinner className="h-4 w-4" />
                  <span>প্রসেসিং হচ্ছে...</span>
                </>
              ) : (
                <span>Withdraw</span>
              )}
            </button>
          </div>
        </form>
      </main>

      {/* Add / Manage E-Wallet Payment Method Modal */}
      <AnimatePresence>
        {bindModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#1A140B]/35 backdrop-blur-sm p-4"
            onClick={() => setBindModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[390px] rounded-[22px] border border-[#D4AF37]/48 bg-[#FFFDF8]/95 backdrop-blur-2xl p-5 shadow-[0_24px_70px_rgba(120,88,16,0.22)]"
            >
              <h2 className="text-center font-display text-[17px] font-bold text-[#1A140B] border-b border-[#D4AF37]/25 pb-3.5">
                Add E-Wallet Payment method
              </h2>

              {savedAccounts.length > 0 && (
                <div className="mt-3 max-h-32 space-y-1.5 overflow-y-auto pr-0.5">
                  {savedAccounts.map((acc) => {
                    const isCurrent = activeSavedAccount?.id === acc.id;
                    return (
                      <div
                        key={acc.id}
                        className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                          isCurrent
                            ? 'border-[#B8860B] bg-[#FEF7E0]'
                            : 'border-[#D4AF37]/28 bg-white/80'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setWithdrawChannel(acc.method === 'usdt' ? 'usdt' : 'ewallet');
                            setSelectedAccountId(acc.id);
                            setBindModalOpen(false);
                          }}
                          className="flex flex-1 items-center gap-2 text-left min-w-0"
                        >
                          <img
                            src={getMethodIcon(acc.method)}
                            alt={acc.method}
                            className="h-5 w-5 shrink-0 object-contain"
                          />
                          <div className="min-w-0">
                            <p className="font-bold text-[#1A140B] truncate">
                              {getMethodLabel(acc.method)} ·{' '}
                              {maskWalletNumber(acc.accountNumber)}
                            </p>
                            <p className="text-[10.5px] text-[#64543B] truncate">
                              {acc.accountHolder}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteSavedAccount(acc.id)}
                          aria-label="Delete saved account"
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#7A6748] hover:bg-rose-500/15 hover:text-rose-600"
                        >
                          <IconClose className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              <form onSubmit={handleSaveAccount} noValidate className="mt-4 space-y-3">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setWalletDropdownOpen((prev) => !prev)}
                    className="flex h-11 w-full items-center justify-between rounded-xl border border-[#D4AF37]/42 bg-white/88 px-3 text-sm text-[#1A140B] hover:border-[#B8860B]"
                  >
                    <div className="flex items-center gap-2.5">
                      <img
                        src={activeBindOption.icon}
                        alt={activeBindOption.label}
                        className="h-5 w-5 rounded object-contain"
                      />
                      <span className="font-semibold">{activeBindOption.label}</span>
                    </div>
                    <IconChevronDown className="h-4 w-4 text-[#7A6748]" />
                  </button>

                  {walletDropdownOpen && (
                    <div className="absolute left-0 right-0 top-12 z-20 rounded-xl border border-[#D4AF37]/45 bg-[#FFFDF8] p-1 shadow-xl">
                      {BIND_WALLET_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setBindMethod(opt.id);
                            setBindNumber((prev) => cleanWalletNumber(opt.id, prev));
                            setWalletDropdownOpen(false);
                          }}
                          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-[#1A140B] hover:bg-[#FEF7E0]"
                        >
                          <img
                            src={opt.icon}
                            alt={opt.label}
                            className="h-5 w-5 object-contain"
                          />
                          <span>{opt.label}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex h-11 items-center gap-2.5 rounded-xl border border-[#D4AF37]/42 bg-white/88 px-3 focus-within:border-[#B8860B] focus-within:bg-white">
                  <IconProfile className="h-4 w-4 shrink-0 text-[#B8860B]" filled />
                  <input
                    type="text"
                    value={bindHolder}
                    onChange={(e) => {
                      setBindHolder(e.target.value);
                      setBindError(null);
                    }}
                    placeholder="Account holder name"
                    className="h-full w-full bg-transparent text-sm font-semibold text-[#1A140B] placeholder:font-normal placeholder:text-[#8F7D60] focus:outline-none"
                  />
                </div>

                <div className="flex h-11 items-center gap-2.5 rounded-xl border border-[#D4AF37]/42 bg-white/88 px-3 focus-within:border-[#B8860B] focus-within:bg-white">
                  <CreditCard className="h-4 w-4 shrink-0 text-[#B8860B]" strokeWidth={2} aria-hidden="true" />
                  <input
                    type="text"
                    value={bindNumber}
                    onChange={(e) => {
                      setBindNumber(cleanWalletNumber(bindMethod, e.target.value));
                      setBindError(null);
                    }}
                    placeholder={
                      bindMethod === 'usdt'
                        ? 'TRC20 wallet address'
                        : '018XXXXXXXX (হাইফেন ছাড়া)'
                    }
                    className="h-full w-full bg-transparent font-mono text-sm text-[#1A140B] placeholder:font-sans placeholder:text-[#8F7D60] focus:outline-none"
                  />
                </div>

                <div className="flex items-start gap-2 pt-0.5 text-[11.5px] leading-snug text-rose-600">
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-rose-500/70 text-[10px] font-bold">
                    !
                  </span>
                  <span>নিরাপদ লেনদেনের জন্য সঠিক ওয়ালেট নাম্বার যোগ করুন।</span>
                </div>

                {bindError && (
                  <p className="text-center text-xs font-medium text-rose-600">{bindError}</p>
                )}

                <button
                  type="submit"
                  disabled={bindSubmitting}
                  className="mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-full glass-3d-btn text-sm font-extrabold text-[#261803] transition-transform active:scale-[0.98] disabled:opacity-60"
                >
                  {bindSubmitting ? (
                    <>
                      <IconSpinner className="h-4 w-4" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Save</span>
                  )}
                </button>
              </form>
            </motion.div>

            <button
              type="button"
              onClick={() => setBindModalOpen(false)}
              aria-label="Close modal"
              className="mt-5 flex h-10 w-10 items-center justify-center rounded-full border border-[#D4AF37]/60 bg-white/92 text-[#1A140B] shadow-md transition-transform hover:scale-105"
            >
              <IconClose className="h-5 w-5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
