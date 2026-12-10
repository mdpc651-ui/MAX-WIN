import { useEffect, useState, type FormEvent } from 'react';
import { Clock, Copy, Lock, ShieldCheck, ZoomIn } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { cleanWalletNumber } from '../services/firestoreService';
import { buildProxiedImageUrl } from '../utils/safeFetch';
import { IconCheck, IconChevronBack, IconClose, IconSpinner } from './PremiumIcons';
import { PAYMENT_ASSET_URLS } from './WalletShared';

export type PayServiceMethod = 'nagad' | 'bkash';

const PAY_GUIDE_IMAGES: Record<
  PayServiceMethod,
  { local: string; remote: string }
> = {
  nagad: {
    local: '/assets/aistudio/ng_send_money.522c21ed_4f8e37da.png',
    remote: buildProxiedImageUrl('https://i.postimg.cc/xXH0s8CG/ng-send-money-522c21ed.png'),
  },
  bkash: {
    local: '/assets/aistudio/bk_cash_out.c4173d20_759ec5b4.png',
    remote: buildProxiedImageUrl('https://i.postimg.cc/yk21XcVT/bk-cash-out-c4173d20.png'),
  },
};

interface PayServiceCheckoutProps {
  method: PayServiceMethod;
  amount: number;
  agentNumber: string;
  orderId?: string | null;
  txId: string;
  submitting: boolean;
  errorMsg: string | null;
  onTxIdChange: (value: string) => void;
  onSubmit: (e: FormEvent) => void;
  onClose: () => void;
}

export default function PayServiceCheckout({
  method,
  amount,
  agentNumber,
  orderId,
  txId,
  submitting,
  errorMsg,
  onTxIdChange,
  onSubmit,
  onClose,
}: PayServiceCheckoutProps) {
  const [copied, setCopied] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [guideSrc, setGuideSrc] = useState<string>(PAY_GUIDE_IMAGES[method].local);
  const [secondsLeft, setSecondsLeft] = useState<number>(15 * 60);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const continuousWalletNumber = cleanWalletNumber(method, agentNumber);
  const isNagad = method === 'nagad';
  const formattedAmount = Number.isFinite(amount)
    ? amount.toLocaleString('en-US', { maximumFractionDigits: 2 })
    : '0';
  const hasValidLength = txId.trim().length >= 4;

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const handleCopyWallet = async () => {
    try {
      await navigator.clipboard.writeText(continuousWalletNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 16 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-50 overflow-y-auto bg-[linear-gradient(180deg,#FAF8F2_0%,#FFFFFF_35%,#F9FAFB_100%)] text-[#111827]"
      role="dialog"
      aria-modal="true"
      aria-label="Pay Service Checkout"
    >
      {/* Ultra-4K Verified Merchant Emerald & Brushed Gold Header */}
      <header className="sticky top-0 z-20 w-full bg-[linear-gradient(135deg,#044E33_0%,#006B3E_55%,#045437_100%)] text-white shadow-[0_8px_24px_rgba(0,107,62,0.28)]">
        <div
          aria-hidden="true"
          className="h-[2.5px] w-full bg-gradient-to-r from-[#D4AF37] via-[#FFF3B5] to-[#D4AF37]"
        />
        <div className="mx-auto flex w-full max-w-[520px] items-start justify-between gap-3 px-4 py-3">
          <div className="flex items-start gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back to Deposit"
              className="-ml-1.5 mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/90 transition-colors hover:bg-white/15"
            >
              <IconChevronBack className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-emerald-100 uppercase">
                <Lock className="h-3 w-3 text-[#F5C542]" />
                <span>MAX WIN Verified Gateway • 256-Bit SSL</span>
              </div>
              <p className="mt-0.5 font-display text-[22px] font-black leading-tight tracking-wide text-white tabular-nums">
                BDT {formattedAmount}
              </p>
              <p className="text-[12.5px] font-semibold leading-snug text-emerald-50">
                {isNagad
                  ? 'ঠিক এই পরিমাণ টাকা সেন্ড মানি করুন'
                  : 'ঠিক এই পরিমাণ টাকা ক্যাশ আউট করুন'}
              </p>
            </div>
          </div>

          <div className="mt-1 flex shrink-0 flex-col items-end gap-1 select-none">
            <div className="flex items-center gap-1.5">
              <span className="rounded-[5px] bg-[linear-gradient(180deg,#FFF3B5_0%,#F5C33B_100%)] px-2 py-0.5 font-display text-[12px] font-black tracking-wider text-[#261803] shadow-xs">
                PAY
              </span>
              <span className="font-display text-[14px] font-semibold tracking-[0.14em] text-white">
                SERVICE
              </span>
            </div>
            <div className="flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#FFF3B5] tabular-nums">
              <Clock className="h-3 w-3" />
              <span>{mins}:{secs}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Checkout Body */}
      <main className="mx-auto w-full max-w-[520px] px-4 pt-3.5 pb-10 space-y-3.5">
        {/* Live Order Metadata Strip */}
        <div className="flex items-center justify-between rounded-xl border border-[#D4AF37]/35 bg-white px-3.5 py-2 text-xs shadow-xs">
          <div className="flex items-center gap-1.5 text-[#044E33]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span className="font-bold">Merchant Verified</span>
          </div>
          {orderId && (
            <span className="font-mono text-[11px] font-bold text-[#64543B]">
              Order: {orderId}
            </span>
          )}
        </div>

        {/* Exact Amount Warning Banner */}
        <div className="rounded-xl border border-rose-500/30 bg-rose-50/90 px-3.5 py-2.5 text-[12.5px] font-bold leading-relaxed text-[#B91C1C]">
          সতর্কতা: টাকার পরিমাণ পরিবর্তন করবেন না। নির্ধারিত BDT {formattedAmount} পাঠালেই অটোমেটিক ব্যালেন্স যোগ হবে।
        </div>

        {/* Ultra-4K Tactile Payment Channel Card */}
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border border-white/25 px-4 py-3 shadow-[0_12px_28px_rgba(0,0,0,0.14)] ${
            isNagad
              ? 'bg-[linear-gradient(135deg,#F05A28_0%,#D9381E_100%)]'
              : 'bg-[linear-gradient(135deg,#E2136E_0%,#AD0854_100%)]'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white p-1.5 shadow-md">
              <img
                src={isNagad ? PAYMENT_ASSET_URLS.nagad : PAYMENT_ASSET_URLS.bkash}
                alt={isNagad ? 'Nagad' : 'bKash'}
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <span className="block font-display text-[18px] font-black tracking-wide text-white">
                {isNagad ? 'NAGAD Official' : 'bKash Official'}
              </span>
              <span className="text-[11px] font-semibold text-white/90">
                {isNagad ? 'Personal • Send Money Only' : 'Agent • Cash Out Only'}
              </span>
            </div>
          </div>
          <span className="rounded-full bg-white/20 px-2.5 py-1 text-[10px] font-extrabold tracking-wider text-white uppercase">
            Active
          </span>
        </div>

        {/* Recessed 4K Copyable Continuous Wallet Number Container (NO Hyphens) */}
        <section className="rounded-2xl border border-[#D4AF37]/45 bg-white p-4 shadow-[0_10px_28px_rgba(120,88,16,0.08),inset_0_1.5px_0_rgba(255,255,255,0.98)]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[15.5px] font-black text-[#111827]">
              অফিসিয়াল ওয়ালেট নাম্বার <span className="text-[#DC2626]">*</span>
            </h2>
            <span className="rounded-md bg-[#FAF3DF] px-2 py-0.5 text-[10.5px] font-extrabold text-[#8C5B04]">
              11-Digit Direct
            </span>
          </div>

          <p className="mt-1 text-[13px] font-medium leading-relaxed text-[#4B5563]">
            {isNagad ? (
              <>
                নিচের <span className="font-bold text-[#111827]">NAGAD</span> নাম্বারে শুধুমাত্র{' '}
                <span className="font-bold text-[#DC2626]">সেন্ড মানি (Send Money)</span> করুন:
              </>
            ) : (
              <>
                নিচের <span className="font-bold text-[#111827]">bKash</span> এজেন্ট নাম্বারে{' '}
                <span className="font-bold text-[#DC2626]">ক্যাশ আউট (Cash Out)</span> করুন:
              </>
            )}
          </p>

          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/40 bg-[linear-gradient(180deg,#FAF8F2_0%,#F3ECDA_100%)] px-4 py-3 shadow-[inset_0_2px_6px_rgba(120,88,16,0.08)]">
            <span className="font-mono text-[20px] font-black tracking-[0.06em] text-[#111827] select-all tabular-nums">
              {continuousWalletNumber}
            </span>
            <button
              type="button"
              onClick={() => void handleCopyWallet()}
              aria-label="Copy wallet number"
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-[#006B3E]/30 bg-white px-3 py-1.5 text-xs font-extrabold text-[#006B3E] shadow-xs transition-all hover:bg-emerald-50 active:scale-95"
            >
              {copied ? (
                <>
                  <IconCheck className="h-4 w-4 text-[#006B3E]" />
                  <span>কপি হয়েছে!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-[#006B3E]" strokeWidth={2} aria-hidden="true" />
                  <span>কপি</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Interactive Visual Guide Image Card */}
        <section>
          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            className="group relative block w-full overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white p-1.5 shadow-sm transition-shadow hover:shadow-md"
            aria-label="ছবিতে ট্যাপ করে বড় করুন"
          >
            <img
              src={guideSrc}
              alt={isNagad ? 'Nagad Send Money Guide' : 'bKash Cash Out Guide'}
              onError={() => {
                if (guideSrc !== PAY_GUIDE_IMAGES[method].remote) {
                  setGuideSrc(PAY_GUIDE_IMAGES[method].remote);
                }
              }}
              className="mx-auto block w-full max-w-[440px] rounded-xl object-contain select-none"
            />
            <span
              aria-hidden="true"
              className="absolute right-3 bottom-3 flex h-8 w-8 items-center justify-center rounded-full bg-[#111827]/80 text-white shadow-sm transition-transform group-hover:scale-105"
            >
              <ZoomIn className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </span>
          </button>
          <p className="mt-1.5 text-right text-[11px] font-medium text-[#6B7280]">
            ছবিতে ট্যাপ করে বড় করে দেখুন
          </p>
        </section>

        {/* TrxID Verification Card */}
        <form
          onSubmit={onSubmit}
          noValidate
          className="rounded-2xl border border-[#D4AF37]/45 bg-white p-4 shadow-[0_12px_30px_rgba(120,88,16,0.08)]"
        >
          <label
            htmlFor="pay-service-trxid"
            className="block text-[14px] font-bold text-[#111827]"
          >
            {isNagad ? 'সেন্ড মানির' : 'ক্যাশআউটের'}{' '}
            <span className="font-mono text-[#006B3E]">TrxID</span> নাম্বার লিখুন{' '}
            <span className="font-bold text-[#DC2626]">*</span>
          </label>

          <input
            id="pay-service-trxid"
            type="text"
            value={txId}
            onChange={(e) => onTxIdChange(e.target.value)}
            placeholder="যেমন: B9K4M2X8Q1"
            autoComplete="off"
            className="mt-2.5 h-12 w-full rounded-xl border-2 border-[#D4AF37]/60 bg-[#FAF8F2] px-4 text-center font-mono text-[16px] font-bold uppercase tracking-wider text-[#111827] placeholder:font-sans placeholder:text-[13.5px] placeholder:font-medium placeholder:normal-case placeholder:text-[#6B7280] focus:border-[#006B3E] focus:bg-white focus:outline-none"
          />

          {errorMsg && (
            <p className="mt-2 text-center text-xs font-semibold text-[#DC2626]">{errorMsg}</p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[15px] font-extrabold tracking-wide transition-all active:scale-[0.98] disabled:opacity-60 ${
              hasValidLength
                ? 'bg-[linear-gradient(135deg,#044E33_0%,#006B3E_100%)] text-white shadow-[0_8px_22px_rgba(0,107,62,0.34)] hover:brightness-105'
                : 'border border-[#D1D5DB] bg-[#F3F4F6] text-[#6B7280]'
            }`}
          >
            {submitting && <IconSpinner className="h-4 w-4" />}
            <span>{submitting ? 'যাচাই চলছে...' : 'পেমেন্ট নিশ্চিত করুন (Submit TrxID)'}</span>
          </button>
        </form>

        {/* Bottom Caution Block */}
        <footer className="rounded-2xl border border-[#E5E7EB] bg-[#F9FAFB] p-3.5 text-[12px] leading-relaxed text-[#6B7280]">
          <p className="font-bold text-[#111827]">গুরুত্বপূর্ণ সতর্কতা:</p>
          <p className="mt-1 font-semibold text-[#DC2626]">
            ভুল বা ভুয়া ট্রানজেকশন আইডি দিলে ডিপোজিট বাতিল হবে। সঠিক TrxID জমা দেওয়ার সাথে সাথেই যাচাই করে ব্যালেন্স যোগ করা হবে।
          </p>
        </footer>
      </main>

      {/* Tap-to-Zoom Lightbox */}
      <AnimatePresence>
        {zoomOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoomOpen(false)}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            role="dialog"
            aria-modal="true"
            aria-label="Enlarged Payment Guide"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[540px] rounded-2xl bg-white p-3 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setZoomOpen(false)}
                aria-label="Close enlarged guide"
                className="absolute -top-3 -right-3 flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#111827] shadow-lg hover:bg-gray-100"
              >
                <IconClose className="h-4.5 w-4.5" />
              </button>
              <img
                src={guideSrc}
                alt={isNagad ? 'Nagad Send Money Guide' : 'bKash Cash Out Guide'}
                className="w-full rounded-xl object-contain"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
