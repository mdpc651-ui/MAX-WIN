import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Clock, FileText } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  loadMergedSitePublicConfig,
  submitDepositReceiptUnified,
} from '../services/appApi';
import { cleanWalletNumber, getFriendlyFirebaseError } from '../services/firestoreService';
import type {
  BalanceLedgerRecord,
  DepositRecord,
  PublicUser,
  SitePublicConfig,
  WithdrawRecord,
} from '../types/auth';
import PayServiceCheckout from './PayServiceCheckout';
import { IconCheck, IconClose, IconCopy, IconSpinner } from './PremiumIcons';
import {
  formatDateYmd,
  maskWalletNumber,
  WalletPageHeader,
} from './WalletShared';

type HistoryRange = 1 | 7 | 30;
export type HistoryFilter = 'all' | 'deposit' | 'withdraw';

interface WalletHistoryPageProps {
  initialFilter?: HistoryFilter;
  user?: PublicUser | null;
  authToken?: string | null;
  deposits: DepositRecord[];
  withdrawals: WithdrawRecord[];
  balanceLedger?: BalanceLedgerRecord[];
  onDepositsUpdated?: (
    nextBalance: number,
    nextDeposits: DepositRecord[],
    nextWithdrawals: WithdrawRecord[],
    user?: PublicUser,
  ) => void;
  onBack: () => void;
}

function formatDateTimeFull(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

function maskOrderId(orderId: string): string {
  if (orderId.length <= 12) return orderId;
  return `${orderId.slice(0, 6)}...${orderId.slice(-6)}`;
}

function getMethodDisplay(method: DepositRecord['method']): string {
  if (method === 'nagad') return 'Nagad';
  if (method === 'bkash') return 'bKash';
  if (method === 'rocket') return 'Rocket';
  return 'USDT';
}

export default function WalletHistoryPage({
  initialFilter = 'deposit',
  user = null,
  authToken = null,
  deposits,
  withdrawals,
  balanceLedger = [],
  onDepositsUpdated,
  onBack,
}: WalletHistoryPageProps) {
  const [range, setRange] = useState<HistoryRange>(1);
  const filter: HistoryFilter = initialFilter;
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [siteConfig, setSiteConfig] = useState<SitePublicConfig | null>(null);

  const [receiptTarget, setReceiptTarget] = useState<DepositRecord | null>(null);
  const [senderInput, setSenderInput] = useState('');
  const [txIdInput, setTxIdInput] = useState('');
  const [submittingReceipt, setSubmittingReceipt] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const config = await loadMergedSitePublicConfig();
        if (!cancelled) {
          setSiteConfig(config);
        }
      } catch {
        // Fallback agent numbers handled below
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const historyWindow = useMemo(() => {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - (range === 1 ? 1 : range - 1));
    start.setHours(0, 0, 0, 0);
    return {
      start,
      startStr: formatDateYmd(start),
      endStr: formatDateYmd(end),
    };
  }, [range]);

  const ledgerInRange = useMemo(() => {
    if (filter !== 'all') return [];
    return balanceLedger
      .filter((entry) => {
        const ts = new Date(entry.createdAt).getTime();
        return Number.isFinite(ts) && ts >= historyWindow.start.getTime();
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [balanceLedger, filter, historyWindow.start]);

  const combinedHistory = useMemo(() => {
    const items = [
      ...deposits.map((d) => ({
        ...d,
        kind: 'deposit' as const,
        displayOrderId: d.orderId || `RC${d.id.replace(/-/g, '').slice(0, 12).toUpperCase()}`,
      })),
      ...withdrawals.map((w) => ({
        ...w,
        txId: '',
        bonusAmount: 0,
        kind: 'withdraw' as const,
        displayOrderId: w.orderId || `WD${w.id.replace(/-/g, '').slice(0, 12).toUpperCase()}`,
      })),
    ]
      .filter((item) => {
        if (filter !== 'all' && item.kind !== filter) return false;
        const ts = new Date(item.createdAt).getTime();
        return Number.isFinite(ts) && ts >= historyWindow.start.getTime();
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total =
      filter === 'all' && ledgerInRange.length > 0
        ? ledgerInRange.reduce((sum, entry) => sum + entry.amount, 0)
        : items.reduce((sum, item) => sum + item.amount, 0);
    return { items, total };
  }, [deposits, withdrawals, filter, historyWindow.start, ledgerInRange]);

  const pageTitle =
    filter === 'withdraw'
      ? 'Withdraw history'
      : filter === 'all'
        ? 'Balance Record'
        : 'Deposit history';

  const handleCopyOrder = async (id: string, orderId: string) => {
    try {
      await navigator.clipboard.writeText(orderId);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  const handleSubmitReceipt = async (e: FormEvent) => {
    e.preventDefault();
    if (!receiptTarget) return;
    setReceiptError(null);

    const cleanSender = cleanWalletNumber(receiptTarget.method, senderInput);
    if (cleanSender.length > 0 && !/^[a-zA-Z0-9+_]{4,40}$/.test(cleanSender)) {
      setReceiptError('Please enter a valid sender wallet number.');
      return;
    }

    const cleanTx = txIdInput.trim().toUpperCase();
    if (!/^[A-Z0-9\-_]{4,40}$/.test(cleanTx)) {
      setReceiptError('সঠিক TrxID নাম্বারটি লিখুন (4-40 characters)।');
      return;
    }

    if (!authToken || !user) {
      setReceiptError('Session expired. Please sign in again.');
      return;
    }

    setSubmittingReceipt(true);
    try {
      const snapshot = await submitDepositReceiptUnified(user.id, authToken, user, {
        depositId: receiptTarget.id,
        txId: cleanTx,
        senderAccountNumber: cleanSender || undefined,
        method: receiptTarget.method,
        amount: receiptTarget.amount,
      });

      if (onDepositsUpdated) {
        onDepositsUpdated(
          snapshot.balance,
          snapshot.deposits,
          snapshot.withdrawals,
          snapshot.user,
        );
      }
      setReceiptTarget(null);
      setSenderInput('');
      setTxIdInput('');
    } catch (err) {
      setReceiptError(
        getFriendlyFirebaseError(err, 'Could not submit receipt. Please try again.'),
      );
    } finally {
      setSubmittingReceipt(false);
    }
  };

  return (
    <div className="relative min-h-dvh w-full flex flex-col">
      <WalletPageHeader title={pageTitle} onBack={onBack} showRightActions={false} />

      <main className="relative z-10 mx-auto flex w-full max-w-[620px] flex-1 flex-col">
        {/* 1 Day | 7 Days | 30 Days Tabs */}
        <div className="grid grid-cols-3 border-b-[2px] border-[#D4AF37]/35 bg-[#FFFDF8] shadow-[0_4px_12px_rgba(120,88,16,0.06)]">
          {([1, 7, 30] as HistoryRange[]).map((days) => {
            const active = range === days;
            return (
              <button
                key={days}
                type="button"
                onClick={() => setRange(days)}
                className={`relative py-3 text-[13px] font-bold transition-colors ${
                  active ? 'text-[#A66E04]' : 'text-[#7A6748] hover:text-[#1A140B]'
                }`}
              >
                {days === 1 ? '1 Day' : `${days} Days`}
                {active && (
                  <span className="absolute bottom-0 left-1/2 h-[2.5px] w-14 -translate-x-1/2 rounded-full bg-[#B8860B]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Date Range + Total Amount Bar */}
        <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-3">
          <span className="text-[12.5px] font-medium text-[#5C4B32] tabular-nums">
            {historyWindow.startStr} to {historyWindow.endStr}
          </span>
          <span className="text-[13px] font-semibold text-[#1A140B]">
            Total:
            <span className="ml-0.5 font-mono font-bold text-[#A66E04] tabular-nums">
              ৳
              {combinedHistory.total.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </span>
          </span>
        </div>

        <div className="flex-1 px-4 pb-8">
          {filter === 'all' && ledgerInRange.length > 0 ? (
            <div className="space-y-2.5">
              {ledgerInRange.map((entry) => {
                const isCredit = entry.amount > 0;
                const isDebit = entry.amount < 0;
                return (
                  <div
                    key={entry.id}
                    className="glass-3d-card rounded-[16px] px-4 py-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11.5px] font-medium text-[#7A6748] tabular-nums">
                        {formatDateTimeFull(entry.createdAt)}
                      </span>
                      <span
                        className={`font-mono text-sm font-extrabold tabular-nums ${
                          isCredit
                            ? 'text-emerald-700'
                            : isDebit
                              ? 'text-rose-600'
                              : 'text-[#A66E04]'
                        }`}
                      >
                        {isCredit ? '+' : isDebit ? '-' : ''}৳
                        {Math.abs(entry.amount).toLocaleString('en-US', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#1A140B]">{entry.note}</p>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#64543B] tabular-nums">
                      <span className="font-mono truncate">Ref: {entry.referenceId}</span>
                      <span className="font-mono shrink-0 font-semibold text-[#A66E04]">
                        Bal: ৳{entry.balanceAfter.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                );
              })}
              <p className="pt-2 text-center text-xs font-medium text-[#8F7D60]">no more</p>
            </div>
          ) : combinedHistory.items.length === 0 ? (
            <div className="flex flex-col items-center justify-center pt-16 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-[#D4AF37]/30 bg-[#FAF5E8]/85 text-[#C8B282]">
                <FileText className="h-10 w-10" strokeWidth={1.6} aria-hidden="true" />
              </div>
              <p className="mt-3 text-xs font-medium text-[#7A6748]">No Records</p>
            </div>
          ) : (
            <div className="space-y-3">
              {combinedHistory.items.map((item) => {
                const isPendingState = item.status === 'to_be_paid' || item.status === 'pending';
                const isRejectedState = item.status === 'rejected';
                const statusLabel =
                  item.status === 'to_be_paid'
                    ? 'To be paid'
                    : item.status === 'pending'
                      ? 'Pending'
                      : item.status === 'rejected'
                        ? 'Rejected'
                        : 'Completed';

                return (
                  <div
                    key={item.id}
                    className="glass-3d-card rounded-[18px] p-3.5 sm:p-4"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full shadow-md ${
                          isPendingState
                            ? 'bg-gradient-to-br from-[#FB923C] to-[#EA580C] text-white'
                            : isRejectedState
                              ? 'bg-gradient-to-br from-[#F43F5E] to-[#BE123C] text-white'
                              : 'bg-gradient-to-br from-[#34D399] to-[#059669] text-white'
                        }`}
                      >
                        {isPendingState ? (
                          <Clock className="h-4 w-4" strokeWidth={2.3} aria-hidden="true" />
                        ) : isRejectedState ? (
                          <IconClose className="h-3.5 w-3.5" />
                        ) : (
                          <IconCheck className="h-3.5 w-3.5" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[12px] font-medium text-[#7A6748] tabular-nums">
                            {formatDateTimeFull(item.createdAt)}
                          </span>
                          <span className="font-mono text-[12.5px] font-bold text-[#A66E04] tabular-nums">
                            Balance: {item.kind === 'deposit' ? '+' : '-'}{' '}
                            {item.amount.toLocaleString('en-US')}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span className="truncate font-mono text-[12px] font-medium text-[#1A140B]">
                              Order ID: {maskOrderId(item.displayOrderId)}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyOrder(item.id, item.displayOrderId)}
                              aria-label="Copy Order ID"
                              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-[#B8860B] hover:text-[#7A5103]"
                            >
                              {copiedId === item.id ? (
                                <IconCheck className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <IconCopy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>

                          <span className="font-mono text-[12px] font-medium text-[#7A6748] tabular-nums">
                            {item.kind === 'deposit'
                              ? `Bonus: ${item.bonusAmount ?? 0}`
                              : maskWalletNumber(item.accountNumber)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-medium text-[#5C4B32]">
                            Method: {getMethodDisplay(item.method)}
                          </span>
                          <span
                            className={`text-[12px] font-semibold ${
                              item.status === 'completed'
                                ? 'text-emerald-700'
                                : item.status === 'rejected'
                                  ? 'text-rose-600'
                                  : item.status === 'pending'
                                    ? 'text-amber-700'
                                    : 'text-[#1A140B]'
                            }`}
                          >
                            {statusLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    {item.kind === 'deposit' && item.status === 'to_be_paid' && (
                      <button
                        type="button"
                        onClick={() => {
                          setReceiptError(null);
                          setSenderInput(cleanWalletNumber(item.method, item.accountNumber || ''));
                          setTxIdInput(item.txId || '');
                          setReceiptTarget(item);
                        }}
                        className="mt-3 flex h-10 w-full items-center justify-center rounded-full glass-3d-btn text-[13.5px] font-bold tracking-wide text-[#261803]"
                      >
                        Submit Receipt
                      </button>
                    )}
                  </div>
                );
              })}

              <p className="pt-2 text-center text-xs font-medium text-[#8F7D60]">no more</p>
            </div>
          )}
        </div>
      </main>

      {/* Pay Service Checkout or Fallback Submit Receipt Modal */}
      <AnimatePresence>
        {receiptTarget &&
          (receiptTarget.method === 'nagad' || receiptTarget.method === 'bkash' ? (
            <PayServiceCheckout
              method={receiptTarget.method}
              amount={receiptTarget.amount}
              agentNumber={cleanWalletNumber(
                receiptTarget.method,
                siteConfig?.paymentAccounts?.[receiptTarget.method] ||
                  (receiptTarget.method === 'nagad' ? '01819632045' : '01712489021'),
              )}
              orderId={receiptTarget.orderId}
              txId={txIdInput}
              submitting={submittingReceipt}
              errorMsg={receiptError}
              onTxIdChange={(value) => {
                setTxIdInput(value);
                setReceiptError(null);
              }}
              onSubmit={handleSubmitReceipt}
              onClose={() => {
                setReceiptTarget(null);
                setReceiptError(null);
              }}
            />
          ) : (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A140B]/35 backdrop-blur-sm p-4"
              onClick={() => setReceiptTarget(null)}
            >
              <motion.form
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                onSubmit={handleSubmitReceipt}
                className="w-full max-w-[400px] rounded-[22px] border border-[#D4AF37]/48 bg-[#FFFDF8]/94 backdrop-blur-2xl p-5 space-y-3.5 shadow-[0_24px_70px_rgba(120,88,16,0.22)]"
              >
                <div className="flex items-center justify-between border-b border-[#D4AF37]/25 pb-3">
                  <div>
                    <h2 className="font-display text-base font-bold text-[#1A140B]">
                      Submit Receipt
                    </h2>
                    <p className="font-mono text-[11px] font-semibold text-[#A66E04]">
                      {receiptTarget.orderId} · ৳{receiptTarget.amount.toLocaleString('en-US')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReceiptTarget(null)}
                    aria-label="Close"
                    className="flex h-8 w-8 items-center justify-center rounded-full text-[#7A6748] hover:bg-[#F5C542]/15 hover:text-[#1A140B]"
                  >
                    <IconClose className="h-4 w-4" />
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#5C4B32]">
                    Sender Wallet Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={senderInput}
                    onChange={(e) => setSenderInput(cleanWalletNumber(receiptTarget.method, e.target.value))}
                    placeholder="01XXXXXXXXX"
                    className="h-11 w-full rounded-xl border border-[#D4AF37]/42 bg-white/88 px-3 font-mono text-sm text-[#1A140B] placeholder:font-sans placeholder:text-[#8F7D60] focus:border-[#B8860B] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#5C4B32]">
                    Transaction ID (TrxID)
                  </label>
                  <input
                    type="text"
                    value={txIdInput}
                    onChange={(e) => setTxIdInput(e.target.value.toUpperCase())}
                    placeholder="TRX849201A"
                    className="h-11 w-full rounded-xl border border-[#D4AF37]/42 bg-white/88 px-3 font-mono text-sm uppercase text-[#1A140B] placeholder:text-[#8F7D60] focus:border-[#B8860B] focus:bg-white focus:outline-none"
                  />
                </div>

                {receiptError && (
                  <p className="text-center text-xs font-medium text-rose-600">{receiptError}</p>
                )}

                <button
                  type="submit"
                  disabled={submittingReceipt}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-full glass-3d-btn text-sm font-extrabold text-[#261803] disabled:opacity-60"
                >
                  {submittingReceipt && <IconSpinner className="h-4 w-4" />}
                  <span>Confirm Receipt</span>
                </button>
              </motion.form>
            </motion.div>
          ))}
      </AnimatePresence>
    </div>
  );
}
