import { useEffect, useState, type FormEvent } from 'react';
import { Lock, ShieldCheck, ThumbsUp } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Language } from '../i18n/translations';
import {
  createDepositOrderUnified,
  loadMergedSitePublicConfig,
  submitDepositReceiptUnified,
} from '../services/appApi';
import {
  DEFAULT_SITE_CONFIG,
  cleanWalletNumber,
  getFriendlyFirebaseError,
} from '../services/firestoreService';
import type {
  DepositRecord,
  PublicUser,
  SitePublicConfig,
  WithdrawRecord,
} from '../types/auth';
import PayServiceCheckout, { type PayServiceMethod } from './PayServiceCheckout';
import { IconCheck, IconClose, IconSpinner } from './PremiumIcons';
import {
  DualBalanceCards,
  PAYMENT_ASSET_URLS,
  WalletPageHeader,
} from './WalletShared';

const DEPOSIT_AMOUNTS: number[] = [100, 500, 1000, 2000, 5000, 10000, 20000, 50000];

interface DepositMethodOption {
  id: PayServiceMethod;
  label: string;
  minLimit: number;
  icon: string;
  agentNumber: string;
  recommended?: boolean;
}

const DEPOSIT_METHODS: DepositMethodOption[] = [
  {
    id: 'nagad',
    label: 'Nagad',
    minLimit: 100,
    icon: PAYMENT_ASSET_URLS.nagad,
    agentNumber: '01819632045',
    recommended: true,
  },
  {
    id: 'bkash',
    label: 'bKash',
    minLimit: 500,
    icon: PAYMENT_ASSET_URLS.bkash,
    agentNumber: '01712489021',
  },
];

interface DepositPageProps {
  lang: Language;
  balance: number;
  wagerRequired?: number;
  user: PublicUser | null;
  authToken: string | null;
  withdrawals: WithdrawRecord[];
  refreshingWallet: boolean;
  onRefreshWallet: () => void;
  onBack: () => void;
  onGoWithdraw: () => void;
  onOpenHistory: () => void;
  onOpenSupport: () => void;
  onBalanceUpdated: (
    nextBalance: number,
    deposits: DepositRecord[],
    withdrawals: WithdrawRecord[],
    user?: PublicUser,
  ) => void;
}

export default function DepositPage({
  lang,
  balance,
  wagerRequired = 0,
  user,
  authToken,
  refreshingWallet,
  onRefreshWallet,
  onBack,
  onGoWithdraw,
  onOpenHistory,
  onOpenSupport,
  onBalanceUpdated,
}: DepositPageProps) {
  const [depositMethod, setDepositMethod] = useState<PayServiceMethod>('nagad');
  const [amountInput, setAmountInput] = useState<string>('100');
  const [siteConfig, setSiteConfig] = useState<SitePublicConfig | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [activeOrder, setActiveOrder] = useState<DepositRecord | null>(null);
  const [payServiceOpen, setPayServiceOpen] = useState(false);
  const [txId, setTxId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const config = await loadMergedSitePublicConfig();
        if (!cancelled) {
          setSiteConfig(config);
        }
      } catch {
        // Keep fallback numbers if offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const methodsWithLiveNumbers: DepositMethodOption[] = DEPOSIT_METHODS.map((m) => ({
    ...m,
    minLimit:
      m.id === 'bkash'
        ? Math.max(500, siteConfig?.limits?.minDeposit ?? 100)
        : Math.max(100, siteConfig?.limits?.minDeposit ?? 100),
    agentNumber: cleanWalletNumber(m.id, siteConfig?.paymentAccounts?.[m.id] || m.agentNumber),
  }));

  const selectedMethodMeta =
    methodsWithLiveNumbers.find((m) => m.id === depositMethod) || methodsWithLiveNumbers[0];

  const minDepositLimit = selectedMethodMeta.minLimit;
  const maxDepositLimit = siteConfig?.limits?.maxDeposit ?? 50000;

  const numericAmount = Number(amountInput);
  const validAmount =
    Number.isFinite(numericAmount) &&
    numericAmount >= minDepositLimit &&
    numericAmount <= maxDepositLimit;

  const handleMethodSelect = (nextMethod: PayServiceMethod) => {
    setDepositMethod(nextMethod);
    setErrorMsg(null);
    setSuccessMsg(null);
    const nextMin =
      nextMethod === 'bkash'
        ? Math.max(500, siteConfig?.limits?.minDeposit ?? 100)
        : Math.max(100, siteConfig?.limits?.minDeposit ?? 100);
    if (!Number.isFinite(Number(amountInput)) || Number(amountInput) < nextMin) {
      setAmountInput(String(nextMin));
    }
  };

  const handlePayNowClick = async () => {
    setErrorMsg(null);
    setCheckoutError(null);
    setSuccessMsg(null);

    if (!validAmount) {
      setErrorMsg(
        depositMethod === 'bkash'
          ? lang === 'bn'
            ? `বিকাশে মিনিমাম ডিপোজিট ৳${minDepositLimit.toLocaleString('en-US')} এবং সর্বোচ্চ ৳${maxDepositLimit.toLocaleString('en-US')}।`
            : `bKash minimum deposit is ৳${minDepositLimit.toLocaleString('en-US')} (Max ৳${maxDepositLimit.toLocaleString('en-US')}).`
          : lang === 'bn'
            ? `নগদে ডিপোজিট পরিমাণ ৳${minDepositLimit.toLocaleString('en-US')} থেকে ৳${maxDepositLimit.toLocaleString('en-US')} এর মধ্যে দিন।`
            : `Nagad deposit amount must be between ৳${minDepositLimit.toLocaleString('en-US')} and ৳${maxDepositLimit.toLocaleString('en-US')}.`,
      );
      return;
    }

    if (!authToken || !user) {
      setErrorMsg(
        lang === 'bn'
          ? 'সেশন পাওয়া যায়নি। পুনরায় লগইন করুন।'
          : 'Session expired. Please log in again.',
      );
      return;
    }

    setCreatingOrder(true);
    try {
      const minDelayPromise = new Promise<void>((resolve) => {
        window.setTimeout(resolve, 900);
      });

      const activeConfig = siteConfig || DEFAULT_SITE_CONFIG;
      const [result] = await Promise.all([
        createDepositOrderUnified(user.id, authToken, user, depositMethod, numericAmount, activeConfig),
        minDelayPromise,
      ]);

      setActiveOrder(result.deposit);
      setTxId('');
      onBalanceUpdated(
        result.snapshot.balance,
        result.snapshot.deposits,
        result.snapshot.withdrawals,
        result.snapshot.user,
      );
      setPayServiceOpen(true);
    } catch (err) {
      setErrorMsg(
        getFriendlyFirebaseError(
          err,
          lang === 'bn'
            ? 'সার্ভারের সাথে সংযোগ ব্যর্থ হয়েছে।'
            : 'Unable to initiate deposit order. Please try again.',
        ),
      );
    } finally {
      setCreatingOrder(false);
    }
  };

  const handlePayServiceSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    setSuccessMsg(null);

    const cleanTx = txId.trim().toUpperCase();
    if (!/^[A-Z0-9\-_]{4,40}$/.test(cleanTx)) {
      setCheckoutError('সঠিক TrxID নাম্বারটি লিখুন (কমপক্ষে ৪ অক্ষরের সঠিক আইডি)।');
      return;
    }

    if (!authToken || !user) {
      setCheckoutError(
        lang === 'bn'
          ? 'সেশন পাওয়া যায়নি। পুনরায় লগইন করুন।'
          : 'Session expired. Please log in again.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const snapshot = await submitDepositReceiptUnified(user.id, authToken, user, {
        depositId: activeOrder?.id,
        txId: cleanTx,
        method: depositMethod,
        amount: activeOrder?.amount ?? numericAmount,
      });

      onBalanceUpdated(
        snapshot.balance,
        snapshot.deposits,
        snapshot.withdrawals,
        snapshot.user,
      );
      setSuccessMsg(
        lang === 'bn'
          ? `৳${(activeOrder?.amount ?? numericAmount).toLocaleString('en-US')} রিসিপ্ট (TrxID: ${cleanTx}) সফলভাবে জমা হয়েছে। যাচাই শেষে ব্যালেন্স যোগ হবে।`
          : `৳${(activeOrder?.amount ?? numericAmount).toLocaleString('en-US')} receipt (TrxID: ${cleanTx}) submitted for verification.`,
      );
      setPayServiceOpen(false);
      setActiveOrder(null);
      setTxId('');
    } catch (err) {
      setCheckoutError(
        getFriendlyFirebaseError(
          err,
          lang === 'bn' ? 'ডিপোজিট সাবমিট করা যায়নি।' : 'Deposit submission failed.',
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-dvh w-full flex flex-col">
      <WalletPageHeader
        title="Deposit"
        telegramUrl={siteConfig?.telegramUrl}
        onBack={onBack}
        onOpenSupport={onOpenSupport}
        onOpenHistory={onOpenHistory}
      />

      <main className="relative z-10 mx-auto flex w-full max-w-[620px] flex-1 flex-col px-4 pt-4 pb-5">
        <div className="flex-1 space-y-4">
          {/* Ultra-4K Verified Merchant Strip */}
          <div className="flex items-center justify-between rounded-2xl border border-[#D4AF37]/45 bg-[linear-gradient(135deg,#FFFDF7_0%,#FAF2DB_100%)] px-3.5 py-2 text-xs shadow-xs">
            <div className="flex items-center gap-2 font-bold text-[#044E33]">
              <ShieldCheck className="h-4 w-4 text-[#059669]" />
              <span>MAX WIN Verified Payment Gateway</span>
            </div>
            <span className="flex items-center gap-1 font-mono text-[10.5px] font-bold text-[#8C5B04]">
              <Lock className="h-3 w-3" />
              256-Bit SSL
            </span>
          </div>

          {/* Dual Balance Cards */}
          <DualBalanceCards
            balance={balance}
            wagerRequired={wagerRequired}
            refreshingWallet={refreshingWallet}
            onRefreshWallet={onRefreshWallet}
            onWithdrawableClick={onGoWithdraw}
            showWithdrawableArrow
          />

          {/* Deposit Amount Input */}
          <div>
            <p className="text-[13px] font-semibold text-[#1A140B]">
              Deposit amount ({selectedMethodMeta.label}): Min: ৳
              {minDepositLimit.toLocaleString('en-US')} Max: ৳
              {maxDepositLimit.toLocaleString('en-US')}
            </p>

            <div className="mt-2.5 flex h-12 items-center rounded-xl border border-[#D4AF37]/55 border-b-[2.5px] border-b-[#B8860B]/45 bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF4E4_100%)] px-3.5 shadow-[0_8px_18px_-4px_rgba(120,88,16,0.12),inset_0_2px_0_rgba(255,255,255,0.98)] focus-within:border-[#B8860B] focus-within:bg-white">
              <span className="font-mono text-base font-bold text-[#1A140B]">৳</span>
              <span className="mx-3 h-4 w-[1px] bg-[#D4AF37]/35" />
              <input
                type="number"
                min={minDepositLimit}
                max={maxDepositLimit}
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
              {amountInput && (
                <button
                  type="button"
                  onClick={() => setAmountInput('')}
                  aria-label="Clear amount"
                  className="ml-2 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#D4AF37]/45 text-[#7A6748] hover:border-[#B8860B] hover:text-[#1A140B]"
                >
                  <IconClose className="h-3 w-3" />
                </button>
              )}
            </div>

            <p className="mt-2.5 text-[12.5px] text-[#5C4B32]">
              {lang === 'bn' ? 'প্রাপ্ত পরিমাণ ' : 'Receive '}
              <span className="font-mono font-bold text-[#A66E04]">
                ৳
                {Number.isFinite(numericAmount) && numericAmount > 0
                  ? numericAmount.toLocaleString('en-US')
                  : 0}
              </span>
            </p>
          </div>

          {/* 8-Button Quick Amount Grid */}
          <div className="grid grid-cols-4 gap-2.5 pt-1">
            {DEPOSIT_AMOUNTS.map((tierAmount) => {
              const isSelected = Number(amountInput) === tierAmount;
              const belowMethodMin = tierAmount < minDepositLimit;
              return (
                <button
                  key={tierAmount}
                  type="button"
                  disabled={belowMethodMin}
                  onClick={() => {
                    setAmountInput(String(tierAmount));
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`relative flex h-11 items-center justify-center rounded-xl font-mono text-[13.5px] font-bold tabular-nums transition-transform active:translate-y-[1.5px] ${
                    belowMethodMin
                      ? 'cursor-not-allowed border border-[#D4AF37]/18 bg-[#F4EFE4]/60 text-[#B4A488] opacity-55'
                      : isSelected
                        ? 'tab-3d-active text-[#261803]'
                        : 'tab-3d-idle text-[#5C4B32] hover:text-[#1A140B]'
                  }`}
                >
                  ৳{tierAmount.toLocaleString('en-US')}
                </button>
              );
            })}
          </div>

          {/* Payment Methods */}
          <div className="pt-1">
            <p className="mb-3 text-[13px] font-semibold text-[#1A140B]">
              Payment methods <span className="text-rose-600">*</span>
            </p>
            <div className="grid grid-cols-2 gap-3">
              {methodsWithLiveNumbers.map((item) => {
                const selected = item.id === depositMethod;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleMethodSelect(item.id)}
                    className={`relative flex h-15 items-center justify-center gap-2.5 rounded-2xl px-3 transition-transform active:translate-y-[1.5px] ${
                      selected
                        ? 'tab-3d-active text-[#261803]'
                        : 'tab-3d-idle text-[#5C4B32] hover:text-[#1A140B]'
                    }`}
                  >
                    {item.recommended && (
                      <span className="absolute -top-2 -left-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#B91C1C] text-white shadow-sm">
                        <ThumbsUp className="h-3 w-3" strokeWidth={2.3} aria-hidden="true" />
                      </span>
                    )}

                    <img
                      src={item.icon}
                      alt={item.label}
                      className="h-8 w-8 shrink-0 rounded-lg object-contain drop-shadow-xs"
                    />
                    <div className="text-left leading-tight">
                      <span className="block text-[14.5px] font-extrabold tracking-tight">
                        {item.label}
                      </span>
                      <span
                        className={`block font-mono text-[10.5px] font-semibold ${
                          selected ? 'text-[#5C3D02]' : 'text-[#8F7D60]'
                        }`}
                      >
                        Min ৳{item.minLimit}
                      </span>
                    </div>

                    {selected && (
                      <span className="absolute bottom-0 right-0 flex h-4 w-5 items-end justify-end rounded-br-[12px] bg-[linear-gradient(135deg,transparent_50%,#8C5B04_50%)] pr-0.5 pb-0.5 text-white">
                        <IconCheck className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Deposit Tips */}
          <div className="space-y-2 rounded-2xl border border-[#D4AF37]/30 bg-white/75 p-3.5 text-[12px] leading-relaxed text-[#5C4B32]">
            <p className="text-[13px] font-bold text-[#1A140B]">ডিপোজিট নির্দেশনা:</p>
            <p>১. নগদে সর্বনিম্ন ডিপোজিট ৳{minDepositLimit.toLocaleString('en-US')} এবং বিকাশে সর্বনিম্ন ৳৫০০।</p>
            <p>২. ডিপোজিট নিশ্চিত হওয়ার সাথে সাথেই ব্যালেন্স এবং মোবাইল নোটিফিকেশন পাবেন।</p>
            <p>৩. ৩০ মিনিটের মধ্যে ব্যালেন্স না পৌঁছালে অফিসিয়াল টেলিগ্রাম সাপোর্টে যোগাযোগ করুন।</p>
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

        {/* Bottom CTA Button */}
        <div className="pt-6">
          <button
            type="button"
            disabled={creatingOrder}
            onClick={() => void handlePayNowClick()}
            className={`flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-extrabold tracking-wide transition-all active:scale-[0.98] disabled:opacity-60 ${
              validAmount
                ? 'glass-3d-btn text-[#261803]'
                : 'border border-[#D4AF37]/25 bg-[#EDE6D6] text-[#8F7D60]'
            }`}
          >
            {creatingOrder && <IconSpinner className="h-4 w-4" />}
            <span>{creatingOrder ? 'কানেক্ট হচ্ছে...' : 'Deposit Now'}</span>
          </button>
        </div>
      </main>

      {/* Gateway Loading Overlay */}
      <AnimatePresence>
        {creatingOrder && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A140B]/35 backdrop-blur-sm p-4"
          >
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#D4AF37]/45 bg-[#FFFDF8]/96 px-8 py-6 text-center shadow-[0_24px_60px_rgba(120,88,16,0.24)]">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#006B3E]/12 text-[#006B3E]">
                <IconSpinner className="h-7 w-7" />
              </div>
              <div>
                <p className="font-display text-sm font-extrabold tracking-wide text-[#1A140B]">
                  Connecting to PAY SERVICE
                </p>
                <p className="mt-0.5 text-xs font-medium text-[#64543B]">
                  {lang === 'bn'
                    ? 'সুরক্ষিত পেমেন্ট গেটওয়ে তৈরি হচ্ছে...'
                    : 'Preparing secure checkout...'}
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Ultra-4K PAY SERVICE Checkout */}
      <AnimatePresence>
        {payServiceOpen && (
          <PayServiceCheckout
            method={depositMethod}
            amount={activeOrder?.amount ?? numericAmount}
            agentNumber={selectedMethodMeta.agentNumber}
            orderId={activeOrder?.orderId}
            txId={txId}
            submitting={submitting}
            errorMsg={checkoutError}
            onTxIdChange={(value) => {
              setTxId(value);
              setCheckoutError(null);
            }}
            onSubmit={handlePayServiceSubmit}
            onClose={() => {
              setPayServiceOpen(false);
              setCheckoutError(null);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
