import { ArrowUpRight, ReceiptText, ShieldCheck, Wallet } from 'lucide-react';
import { cleanWalletNumber } from '../services/firestoreService';
import type { DepositMethod } from '../types/auth';
import { TELEGRAM_SUPPORT_URL } from './FloatingSupportWidget';
import {
  IconChevronBack,
  IconChevronForward,
  IconHeadset,
  IconRefresh,
} from './PremiumIcons';

export const PAYMENT_ASSET_URLS = {
  nagad: '/assets/aistudio/082659418-309321-file_20261122082659417_f3c209ff.webp',
  bkash: '/assets/aistudio/082809632-309323-file_20261122082809632_577da262.webp',
  usdt: '/assets/aistudio/123753329-43114-file_20260522123753329_eabea5b5.webp',
  ewallet: '/assets/aistudio/084624830-309389-file_20261122084624829_a67ac001.webp',
} as const;

export function maskWalletNumber(value: string): string {
  const clean = value.replace(/[\s-]+/g, '').trim();
  if (clean.length <= 6) return clean;
  if (clean.length <= 9) {
    return `${clean.slice(0, 3)}****${clean.slice(-2)}`;
  }
  return `${clean.slice(0, 3)}****${clean.slice(-3)}`;
}

export function formatContinuousWallet(method: DepositMethod | string, value: string): string {
  return cleanWalletNumber(method, value);
}

export function formatDateYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMethodLabel(method: DepositMethod): string {
  if (method === 'nagad') return 'NAGAD';
  if (method === 'bkash') return 'BKASH';
  if (method === 'rocket') return 'ROCKET';
  return 'USDT';
}

export function getMethodIcon(method: DepositMethod): string {
  if (method === 'nagad') return PAYMENT_ASSET_URLS.nagad;
  if (method === 'bkash') return PAYMENT_ASSET_URLS.bkash;
  if (method === 'usdt') return PAYMENT_ASSET_URLS.usdt;
  return PAYMENT_ASSET_URLS.ewallet;
}

interface WalletPageHeaderProps {
  title: string;
  telegramUrl?: string;
  onBack: () => void;
  onOpenSupport?: () => void;
  onOpenHistory?: () => void;
  showRightActions?: boolean;
}

export function WalletPageHeader({
  title,
  telegramUrl = TELEGRAM_SUPPORT_URL,
  onBack,
  onOpenHistory,
  showRightActions = true,
}: WalletPageHeaderProps) {
  return (
    <header className="glass-3d-bar sticky top-0 z-30 w-full border-b border-[#D4AF37]/40 gpu-layer shadow-[0_6px_22px_rgba(120,88,16,0.08)]">
      <div
        aria-hidden="true"
        className="h-[2.5px] w-full bg-gradient-to-r from-[#D4AF37]/30 via-[#F5C542] to-[#D4AF37]/30"
      />
      <div className="mx-auto flex h-13 sm:h-14 w-full max-w-[620px] items-center justify-between px-2.5 sm:px-5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="flex h-10 w-10 items-center justify-center rounded-full text-[#1A140B] transition-colors hover:bg-[#F5C542]/15"
        >
          <IconChevronBack className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[#059669]" aria-hidden="true" />
          <h1 className="font-display text-[17px] sm:text-lg font-extrabold tracking-wide text-[#1A140B]">
            {title}
          </h1>
        </div>

        {showRightActions ? (
          <div className="flex items-center gap-0.5">
            <a
              href={telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Telegram Support Channel"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#A66E04] transition-colors hover:bg-[#F5C542]/15 hover:text-[#7A5103]"
            >
              <IconHeadset className="h-[20px] w-[20px]" />
            </a>
            <button
              type="button"
              onClick={onOpenHistory}
              aria-label="Transaction History"
              className="flex h-9 w-9 items-center justify-center rounded-full text-[#A66E04] transition-colors hover:bg-[#F5C542]/15 hover:text-[#7A5103]"
            >
              <ReceiptText className="h-[20px] w-[20px]" strokeWidth={1.9} aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div className="w-10" />
        )}
      </div>
    </header>
  );
}

interface DualBalanceCardsProps {
  balance: number;
  wagerRequired?: number;
  refreshingWallet: boolean;
  onRefreshWallet: () => void;
  onWithdrawableClick?: () => void;
  showWithdrawableArrow?: boolean;
}

export function DualBalanceCards({
  balance,
  wagerRequired = 0,
  refreshingWallet,
  onRefreshWallet,
  onWithdrawableClick,
  showWithdrawableArrow = false,
}: DualBalanceCardsProps) {
  const withdrawableAmount = wagerRequired > 0 ? 0 : balance;
  const formattedBalance = balance.toLocaleString('en-US', {
    maximumFractionDigits: 2,
  });
  const formattedWithdrawable = withdrawableAmount.toLocaleString('en-US', {
    maximumFractionDigits: 2,
  });

  return (
    <div className="grid grid-cols-2 gap-3">
      {/* Ultra-4K Pearl-Gold Cash Balance Card */}
      <div className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/55 border-b-[3px] border-b-[#B8860B]/48 bg-[linear-gradient(160deg,#FFFFFF_0%,#FAF3DF_100%)] px-3 py-3.5 shadow-[0_12px_26px_-8px_rgba(120,88,16,0.18),inset_0_2px_0_rgba(255,255,255,0.98)]">
        <Wallet
          aria-hidden="true"
          strokeWidth={1.5}
          className="pointer-events-none absolute -bottom-2 -left-1 h-14 w-14 text-[#D4AF37]/20"
        />

        <div className="relative z-10 flex items-center justify-center gap-1.5">
          <span className="text-[13px] font-bold text-[#1A140B]">Cash Balance</span>
          <button
            type="button"
            onClick={onRefreshWallet}
            aria-label="Refresh Cash Balance"
            className="text-[#7A6748] transition-colors hover:text-[#A66E04]"
          >
            <IconRefresh className={`h-3.5 w-3.5 ${refreshingWallet ? 'animate-spin' : ''}`} />
          </button>
        </div>
        <p className="relative z-10 mt-2 text-center font-mono text-[19px] font-black text-[#A66E04] tabular-nums">
          ৳{formattedBalance}
        </p>
      </div>

      {/* Ultra-4K Pearl-Gold Withdrawable Card */}
      <button
        type="button"
        onClick={onWithdrawableClick}
        disabled={!onWithdrawableClick}
        className={`relative overflow-hidden rounded-2xl border border-[#D4AF37]/55 border-b-[3px] border-b-[#B8860B]/48 bg-[linear-gradient(160deg,#FFFFFF_0%,#FAF3DF_100%)] px-3 py-3.5 text-center shadow-[0_12px_26px_-8px_rgba(120,88,16,0.18),inset_0_2px_0_rgba(255,255,255,0.98)] transition-colors ${
          onWithdrawableClick ? 'hover:border-[#B8860B]/75 cursor-pointer' : 'cursor-default'
        }`}
      >
        <ArrowUpRight
          aria-hidden="true"
          strokeWidth={1.7}
          className="pointer-events-none absolute -bottom-2 -left-1 h-14 w-14 text-[#D4AF37]/20"
        />

        <div className="relative z-10 flex items-center justify-center">
          <span className="text-[13px] font-bold text-[#1A140B]">Withdrawable</span>
          {showWithdrawableArrow && (
            <IconChevronForward className="absolute right-0 h-4 w-4 text-[#7A6748]" />
          )}
        </div>
        <p className="relative z-10 mt-2 text-center font-mono text-[19px] font-black text-[#A66E04] tabular-nums">
          ৳{formattedWithdrawable}
        </p>
      </button>
    </div>
  );
}
