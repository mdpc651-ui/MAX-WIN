export interface CountryOption {
  code: string;
  country: string;
  iso: string;
  placeholder: string;
}

export const COUNTRY_OPTIONS: CountryOption[] = [
  { code: '+880', country: 'Bangladesh', iso: 'BD', placeholder: '1712 345 678' },
  { code: '+91', country: 'India', iso: 'IN', placeholder: '98765 43210' },
  { code: '+92', country: 'Pakistan', iso: 'PK', placeholder: '300 1234567' },
  { code: '+60', country: 'Malaysia', iso: 'MY', placeholder: '12 345 6789' },
  { code: '+65', country: 'Singapore', iso: 'SG', placeholder: '8123 4567' },
  { code: '+971', country: 'United Arab Emirates', iso: 'AE', placeholder: '50 123 4567' },
  { code: '+44', country: 'United Kingdom', iso: 'UK', placeholder: '7911 123456' },
  { code: '+1', country: 'United States', iso: 'US', placeholder: '555 019 2834' },
];

export type DepositMethod = 'bkash' | 'nagad' | 'rocket' | 'usdt';
export type WalletPageRoute = 'deposit' | 'withdraw' | 'history' | 'refer' | 'gift' | 'coupons';

export interface DepositRecord {
  id: string;
  orderId?: string;
  amount: number;
  bonusAmount?: number;
  method: DepositMethod;
  accountNumber: string;
  txId: string;
  status: 'to_be_paid' | 'pending' | 'completed' | 'rejected';
  createdAt: string;
}

export interface SavedWithdrawAccount {
  id: string;
  method: DepositMethod;
  accountHolder: string;
  accountNumber: string;
  createdAt: string;
}

export interface WithdrawRecord {
  id: string;
  orderId?: string;
  amount: number;
  method: DepositMethod;
  accountNumber: string;
  status: 'pending' | 'completed' | 'rejected';
  createdAt: string;
}

export interface ReferralMemberSummary {
  uid: string;
  nickname: string;
  totalDeposit: number;
  turnover: number;
  hasDeposited: boolean;
  createdAt: string;
}

export interface ReferralSummary {
  totalInvited: number;
  qualifiedDepositors: number;
  totalDeposit: number;
  totalTurnover: number;
  claimedTiers: number[];
  referrals: ReferralMemberSummary[];
}

export interface ReferralUidCheckResult {
  found: boolean;
  isMyReferral: boolean;
  member?: ReferralMemberSummary;
}

export interface GameRoundRecord {
  id: string;
  gameId: number;
  gameName: string;
  betAmount: number;
  multiplier: number;
  payout: number;
  profit: number;
  createdAt: string;
}

export interface GiftRedemptionRecord {
  id: string;
  code: string;
  bonusAmount: number;
  createdAt: string;
}

export type BalanceLedgerType =
  | 'deposit_order'
  | 'deposit_receipt'
  | 'deposit_credit'
  | 'deposit_rejected'
  | 'withdraw_hold'
  | 'withdraw_completed'
  | 'withdraw_refund'
  | 'game_bet'
  | 'game_win'
  | 'referral_chest'
  | 'vip_level_bonus'
  | 'vip_monthly_bonus'
  | 'gift_redeem'
  | 'admin_credit'
  | 'admin_debit';

export interface BalanceLedgerRecord {
  id: string;
  type: BalanceLedgerType;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceId: string;
  note: string;
  createdAt: string;
}

export interface UserLifetimeStats {
  totalDeposited: number;
  totalWithdrawn: number;
  totalBet: number;
  totalWon: number;
  totalBonus: number;
  roundsPlayed: number;
}

export interface PublicUser {
  id: string;
  uid: string;
  nickname: string;
  email?: string;
  countryCode: string;
  phoneNumber: string;
  fullPhone: string;
  inviteCode: string;
  invitedBy: string | null;
  invitedByUid?: string | null;
  tier: string;
  balance: number;
  wagerRequired?: number;
  turnover?: number;
  claimedVipLevelBonuses?: number[];
  claimedVipMonthlyBonuses?: string[];
  savedAccounts?: SavedWithdrawAccount[];
  claimedReferralTiers?: number[];
  referralCount: number;
  qualifiedReferralCount?: number;
  notificationsReadAt?: string | null;
  notificationPermission?: NotificationPermissionState;
  lastNotificationAt?: string | null;
  stats?: UserLifetimeStats;
  createdAt: string;
  lastLoginAt: string;
}

export interface AuthResponse {
  token: string;
  user: PublicUser;
}

export interface PaymentAccountsConfig {
  nagad: string;
  bkash: string;
  rocket: string;
  usdt: string;
}

export interface SiteLimitsConfig {
  minDeposit: number;
  maxDeposit: number;
  minWithdraw: number;
  maxWithdraw: number;
}

export interface SiteNoticeItem {
  id: string;
  tag: string;
  title: string;
  body: string;
  createdAt: string;
}

export interface GameControlsConfig {
  comingSoonMessage: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export interface UserNotificationRecord {
  id: string;
  userId: string;
  uid?: string;
  nickname?: string;
  fullPhone?: string;
  title: string;
  body: string;
  type: 'deposit' | 'withdraw' | 'bonus' | 'admin_message' | 'system';
  read: boolean;
  deliveredToDevice: boolean;
  permissionState: NotificationPermissionState;
  deviceTag?: string;
  createdByAdmin: boolean;
  authSource?: 'firebase' | 'phone';
  createdAt: string;
}

export interface SitePublicConfig {
  paymentAccounts: PaymentAccountsConfig;
  telegramUrl: string;
  limits: SiteLimitsConfig;
  notices?: SiteNoticeItem[];
  gameControls?: GameControlsConfig;
}

export interface AdminSiteSettings extends SitePublicConfig {
  giftCodes: Record<string, number>;
  updatedAt: string;
}

export interface AdminDepositRow extends DepositRecord {
  userId: string;
  uid: string;
  nickname: string;
  fullPhone: string;
  authSource?: 'firebase' | 'phone';
}

export interface AdminWithdrawRow extends WithdrawRecord {
  userId: string;
  uid: string;
  nickname: string;
  fullPhone: string;
  authSource?: 'firebase' | 'phone';
}

export interface AdminUserDetail extends PublicUser {
  depositsCount: number;
  withdrawalsCount: number;
  gameHistoryCount: number;
  recentLedger: BalanceLedgerRecord[];
  authSource?: 'firebase' | 'phone';
}

export interface AdminAuditRecord {
  id: string;
  action: string;
  targetUid?: string;
  targetId?: string;
  amount?: number;
  note: string;
  createdAt: string;
}

export interface AdminDashboardSummary {
  totalUsers: number;
  totalUserBalances: number;
  totalTurnover: number;
  totalWagerRequired: number;
  pendingDepositsCount: number;
  pendingDepositsAmount: number;
  toBePaidDepositsCount: number;
  completedDepositsCount: number;
  completedDepositsAmount: number;
  pendingWithdrawalsCount: number;
  pendingWithdrawalsAmount: number;
  completedWithdrawalsCount: number;
  completedWithdrawalsAmount: number;
}

export interface AdminDashboardPayload {
  envManaged: boolean;
  summary: AdminDashboardSummary;
  deposits: AdminDepositRow[];
  withdrawals: AdminWithdrawRow[];
  users: AdminUserDetail[];
  settings: AdminSiteSettings;
  auditLogs: AdminAuditRecord[];
  notifications?: UserNotificationRecord[];
}
