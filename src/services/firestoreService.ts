import type { User as FirebaseUser } from 'firebase/auth';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type {
  AdminAuditRecord,
  AdminDashboardPayload,
  AdminDepositRow,
  AdminUserDetail,
  AdminWithdrawRow,
  BalanceLedgerRecord,
  BalanceLedgerType,
  DepositMethod,
  DepositRecord,
  GameControlsConfig,
  GiftRedemptionRecord,
  NotificationPermissionState,
  PublicUser,
  ReferralMemberSummary,
  ReferralSummary,
  ReferralUidCheckResult,
  SavedWithdrawAccount,
  SiteNoticeItem,
  SitePublicConfig,
  UserLifetimeStats,
  UserNotificationRecord,
  WithdrawRecord,
} from '../types/auth';

export function getFriendlyFirebaseError(err: unknown, fallback: string): string {
  if (!(err instanceof Error)) return fallback;
  try {
    const parsed = JSON.parse(err.message) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      if (parsed.error.toLowerCase().includes('permission')) {
        return 'Permission denied or insufficient account access.';
      }
      return parsed.error;
    }
  } catch {
    // Plain user-facing Error message
  }
  return err.message || fallback;
}

export const PRIMARY_ADMIN_EMAIL = 'mdpc651@gmail.com';

export function cleanWalletNumber(method: DepositMethod | string, value: string): string {
  const trimmed = String(value || '').trim();
  if (method === 'usdt') {
    return trimmed.replace(/\s+/g, '');
  }
  return trimmed.replace(/[\s-]+/g, '');
}

export const DEFAULT_NOTICES: SiteNoticeItem[] = [
  {
    id: 'notice-welcome',
    tag: 'বিশেষ ঘোষণা',
    title: 'MAX WIN এ স্বাগতম',
    body: 'সবচেয়ে দ্রুত এবং নিরাপদ পেমেন্টের জন্য সবসময় অফিসিয়াল ডিপোজিট নাম্বার ব্যবহার করুন।',
    createdAt: new Date(0).toISOString(),
  },
  {
    id: 'notice-support',
    tag: 'সাপোর্ট',
    title: '২৪/৭ লাইভ হেল্পলাইন',
    body: 'ডিপোজিট বা উইথড্র সংক্রান্ত যেকোনো সহায়তার জন্য অফিসিয়াল টেলিগ্রাম চ্যানেলে যোগাযোগ করুন।',
    createdAt: new Date(0).toISOString(),
  },
];

export const DEFAULT_GAME_CONTROLS: GameControlsConfig = {
  comingSoonMessage: 'শীঘ্রই আসছে — এই গেমটি খুব শীঘ্রই চালু হবে!',
  maintenanceMode: false,
  maintenanceMessage: 'সিস্টেম আপগ্রেড চলছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
};

export const DEFAULT_SITE_CONFIG: SitePublicConfig = {
  paymentAccounts: {
    nagad: '01819632045',
    bkash: '01712489021',
    rocket: '01911334455',
    usdt: 'TX9qMAXWIN884122TRC20',
  },
  telegramUrl: 'https://t.me/+1f0qPNTHZAg4Yzll',
  limits: {
    minDeposit: 100,
    maxDeposit: 50000,
    minWithdraw: 100,
    maxWithdraw: 50000,
  },
  notices: DEFAULT_NOTICES,
  gameControls: DEFAULT_GAME_CONTROLS,
};

export const CHEST_BONUS_MAP: Record<number, number> = {
  1: 90,
  2: 100,
  3: 110,
  5: 240,
  10: 650,
  15: 700,
  20: 750,
  30: 1600,
  50: 3400,
  75: 4500,
  100: 4750,
  150: 10000,
  200: 10500,
  300: 22000,
  500: 46000,
  750: 60000,
  1000: 62500,
  1500: 130000,
  2000: 135000,
  3000: 280000,
};

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function tsToIso(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'object' && value !== null && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function generateNumericUid(): string {
  const arr = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    arr[0] = Math.floor(Math.random() * 89999999);
  }
  const num = 10000000 + (arr[0] % 89999999);
  return String(num);
}

function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  const time = Date.now().toString(36).toUpperCase();
  return `${prefix}_${time}${rand}`;
}

function generateOrderCode(prefix: string): string {
  const time = Date.now().toString().slice(-7);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}${time}${rand}`;
}

function sanitizeNickname(displayName: string | null | undefined, memberUid: string): string {
  const raw = (displayName || '')
    .replace(/[^a-zA-Z0-9_\-. ]/g, '')
    .trim()
    .slice(0, 24)
    .trim();
  if (raw.length >= 2) {
    return raw;
  }
  return `Member${memberUid.slice(-4)}`;
}

function normalizeStats(raw: unknown): UserLifetimeStats {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Partial<UserLifetimeStats>;
  return {
    totalDeposited: Number(s.totalDeposited || 0),
    totalWithdrawn: Number(s.totalWithdrawn || 0),
    totalBet: Number(s.totalBet || 0),
    totalWon: Number(s.totalWon || 0),
    totalBonus: Number(s.totalBonus || 0),
    roundsPlayed: Number(s.roundsPlayed || 0),
  };
}

function mapUserDoc(
  docId: string,
  data: Record<string, unknown>,
  savedAccounts: SavedWithdrawAccount[] = [],
): PublicUser {
  const turnover = Number(data.turnover || 0);
  const computedTier = turnover >= 20000 ? 'VIP2' : turnover >= 5000 ? 'VIP1' : 'VIP0';
  return {
    id: docId,
    uid: String(data.uid || '10000000'),
    nickname: String(data.nickname || 'Member'),
    email: typeof data.email === 'string' ? data.email : undefined,
    countryCode: String(data.countryCode || '+880'),
    phoneNumber: String(data.phoneNumber || ''),
    fullPhone: String(data.fullPhone || ''),
    inviteCode: String(data.inviteCode || ''),
    invitedBy: typeof data.invitedBy === 'string' ? data.invitedBy : null,
    invitedByUid: typeof data.invitedByUid === 'string' ? data.invitedByUid : null,
    tier: String(data.tier || computedTier),
    balance: Number(data.balance || 0),
    wagerRequired: Number(data.wagerRequired || 0),
    turnover,
    claimedVipLevelBonuses: Array.isArray(data.claimedVipLevelBonuses)
      ? (data.claimedVipLevelBonuses as number[])
      : [],
    claimedVipMonthlyBonuses: Array.isArray(data.claimedVipMonthlyBonuses)
      ? (data.claimedVipMonthlyBonuses as string[])
      : [],
    claimedReferralTiers: Array.isArray(data.claimedReferralTiers)
      ? (data.claimedReferralTiers as number[])
      : [],
    savedAccounts,
    referralCount: Number(data.referralCount || 0),
    qualifiedReferralCount: Number(data.qualifiedReferralCount || 0),
    notificationsReadAt: data.notificationsReadAt ? tsToIso(data.notificationsReadAt) : null,
    notificationPermission:
      typeof data.notificationPermission === 'string'
        ? (data.notificationPermission as NotificationPermissionState)
        : 'default',
    lastNotificationAt: data.lastNotificationAt ? tsToIso(data.lastNotificationAt) : null,
    stats: normalizeStats(data.stats),
    createdAt: tsToIso(data.createdAt),
    lastLoginAt: tsToIso(data.updatedAt || data.createdAt),
  };
}

function mapDepositDoc(id: string, d: Record<string, unknown>): DepositRecord {
  return {
    id,
    orderId: typeof d.orderId === 'string' ? d.orderId : undefined,
    amount: Number(d.amount || 0),
    bonusAmount: Number(d.bonusAmount || 0),
    method: (d.method as DepositMethod) || 'nagad',
    accountNumber: String(d.accountNumber || ''),
    txId: String(d.txId || ''),
    status: (d.status as DepositRecord['status']) || 'pending',
    createdAt: tsToIso(d.createdAt),
  };
}

function mapWithdrawDoc(id: string, d: Record<string, unknown>): WithdrawRecord {
  return {
    id,
    orderId: typeof d.orderId === 'string' ? d.orderId : undefined,
    amount: Number(d.amount || 0),
    method: (d.method as DepositMethod) || 'nagad',
    accountNumber: String(d.accountNumber || ''),
    status: (d.status as WithdrawRecord['status']) || 'pending',
    createdAt: tsToIso(d.createdAt),
  };
}

function mapLedgerDoc(id: string, d: Record<string, unknown>): BalanceLedgerRecord {
  return {
    id,
    type: d.type as BalanceLedgerType,
    amount: Number(d.amount || 0),
    balanceBefore: Number(d.balanceBefore || 0),
    balanceAfter: Number(d.balanceAfter || 0),
    referenceId: String(d.referenceId || ''),
    note: String(d.note || ''),
    createdAt: tsToIso(d.createdAt),
  };
}

function mapNotificationDoc(id: string, d: Record<string, unknown>): UserNotificationRecord {
  return {
    id,
    userId: String(d.userId || ''),
    uid: typeof d.uid === 'string' ? d.uid : undefined,
    nickname: typeof d.nickname === 'string' ? d.nickname : undefined,
    fullPhone: typeof d.fullPhone === 'string' ? d.fullPhone : undefined,
    title: String(d.title || ''),
    body: String(d.body || ''),
    type: (d.type as UserNotificationRecord['type']) || 'system',
    read: Boolean(d.read),
    deliveredToDevice: Boolean(d.deliveredToDevice),
    permissionState:
      typeof d.permissionState === 'string'
        ? (d.permissionState as NotificationPermissionState)
        : 'default',
    deviceTag: typeof d.deviceTag === 'string' ? d.deviceTag : undefined,
    createdByAdmin: Boolean(d.createdByAdmin),
    authSource: 'firebase',
    createdAt: tsToIso(d.createdAt),
  };
}

function sortByCreatedDesc<T extends { createdAt: string }>(items: T[]): T[] {
  return [...items].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

// -----------------------------------------------------------------------------
// Public Site Configuration (Non-PII)
// -----------------------------------------------------------------------------

export async function loadSitePublicConfig(): Promise<SitePublicConfig> {
  try {
    const snap = await getDoc(doc(db, 'siteConfig', 'public'));
    if (!snap.exists()) {
      return DEFAULT_SITE_CONFIG;
    }
    const data = snap.data() as Record<string, unknown>;
    const pay = (data.paymentAccounts || {}) as Record<string, string>;
    const lim = (data.limits || {}) as Record<string, number>;
    const rawNotices = Array.isArray(data.notices) ? (data.notices as SiteNoticeItem[]) : DEFAULT_NOTICES;
    const notices = rawNotices
      .filter((n) => n && typeof n.title === 'string' && typeof n.body === 'string')
      .slice(0, 10);
    const gc = (data.gameControls || {}) as Partial<GameControlsConfig>;
    return {
      paymentAccounts: {
        nagad: cleanWalletNumber('nagad', String(pay.nagad || DEFAULT_SITE_CONFIG.paymentAccounts.nagad)),
        bkash: cleanWalletNumber('bkash', String(pay.bkash || DEFAULT_SITE_CONFIG.paymentAccounts.bkash)),
        rocket: cleanWalletNumber('rocket', String(pay.rocket || DEFAULT_SITE_CONFIG.paymentAccounts.rocket)),
        usdt: cleanWalletNumber('usdt', String(pay.usdt || DEFAULT_SITE_CONFIG.paymentAccounts.usdt)),
      },
      telegramUrl:
        typeof data.telegramUrl === 'string' && data.telegramUrl.startsWith('https://')
          ? data.telegramUrl
          : DEFAULT_SITE_CONFIG.telegramUrl,
      limits: {
        minDeposit: Number(lim.minDeposit || DEFAULT_SITE_CONFIG.limits.minDeposit),
        maxDeposit: Number(lim.maxDeposit || DEFAULT_SITE_CONFIG.limits.maxDeposit),
        minWithdraw: Number(lim.minWithdraw || DEFAULT_SITE_CONFIG.limits.minWithdraw),
        maxWithdraw: Number(lim.maxWithdraw || DEFAULT_SITE_CONFIG.limits.maxWithdraw),
      },
      notices: notices.length > 0 ? notices : DEFAULT_NOTICES,
      gameControls: {
        comingSoonMessage:
          typeof gc.comingSoonMessage === 'string' && gc.comingSoonMessage.trim()
            ? gc.comingSoonMessage.trim()
            : DEFAULT_GAME_CONTROLS.comingSoonMessage,
        maintenanceMode: Boolean(gc.maintenanceMode),
        maintenanceMessage:
          typeof gc.maintenanceMessage === 'string' && gc.maintenanceMessage.trim()
            ? gc.maintenanceMessage.trim()
            : DEFAULT_GAME_CONTROLS.maintenanceMessage,
      },
    };
  } catch {
    return DEFAULT_SITE_CONFIG;
  }
}

// -----------------------------------------------------------------------------
// Auth Bootstrap & Member Profile / Wallet Loaders
// -----------------------------------------------------------------------------

const inFlightProfileEnsures = new Map<string, Promise<PublicUser>>();

export function ensureUserProfile(
  firebaseUser: FirebaseUser,
  options?: {
    inviteCode?: string;
    countryCode?: string;
    phoneNumber?: string;
  },
): Promise<PublicUser> {
  const uid = firebaseUser.uid;
  const existingTask = inFlightProfileEnsures.get(uid);
  if (existingTask) {
    return existingTask;
  }

  const task = ensureUserProfileInternal(firebaseUser, options).finally(() => {
    inFlightProfileEnsures.delete(uid);
  });
  inFlightProfileEnsures.set(uid, task);
  return task;
}

async function ensureUserProfileInternal(
  firebaseUser: FirebaseUser,
  options?: {
    inviteCode?: string;
    countryCode?: string;
    phoneNumber?: string;
  },
): Promise<PublicUser> {
  const uid = firebaseUser.uid;
  const userRef = doc(db, 'users', uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  if (existingSnap.exists()) {
    const savedAccounts = await loadSavedAccounts(uid);
    return mapUserDoc(uid, existingSnap.data() as Record<string, unknown>, savedAccounts);
  }

  // Create initial user profile + invite code index + optional referral link
  const memberUid = generateNumericUid();
  const myInviteCode = `MW${memberUid}`;
  const nickname = sanitizeNickname(firebaseUser.displayName, memberUid);
  const email =
    firebaseUser.email ||
    firebaseUser.providerData.find((provider) => Boolean(provider.email))?.email ||
    '';
  if (!email) {
    throw new Error('Verified Google email address is required to create your profile.');
  }

  const rawCountry = (options?.countryCode || '+880').trim();
  const countryCode = /^\+[0-9]{1,4}$/.test(rawCountry) ? rawCountry : '+880';
  const rawPhone = (options?.phoneNumber || '').replace(/[^\d]/g, '').replace(/^0+/, '').slice(0, 16);
  const fullPhone = rawPhone ? `${countryCode}${rawPhone}` : '';

  let invitedBy: string | null = null;
  let invitedByUid: string | null = null;

  const cleanInviteInput = (options?.inviteCode || '').trim();
  if (/^[a-zA-Z0-9_\-]{4,24}$/.test(cleanInviteInput)) {
    try {
      const codeSnap = await getDoc(doc(db, 'referralCodes', cleanInviteInput));
      if (codeSnap.exists()) {
        const refData = codeSnap.data() as { ownerUid?: string; inviteCode?: string };
        if (refData.ownerUid && refData.ownerUid !== uid) {
          invitedByUid = refData.ownerUid;
          invitedBy = refData.inviteCode || cleanInviteInput;
        }
      }
    } catch {
      // Proceed without invite link if referral code lookup fails
    }
  }

  const initialStats: UserLifetimeStats = {
    totalDeposited: 0,
    totalWithdrawn: 0,
    totalBet: 0,
    totalWon: 0,
    totalBonus: 0,
    roundsPlayed: 0,
  };

  try {
    const batch = writeBatch(db);
    batch.set(userRef, {
      ownerId: uid,
      uid: memberUid,
      nickname,
      email,
      countryCode,
      phoneNumber: rawPhone,
      fullPhone,
      inviteCode: myInviteCode,
      invitedBy,
      invitedByUid,
      role: 'user',
      tier: 'VIP0',
      balance: 0,
      wagerRequired: 0,
      turnover: 0,
      claimedVipLevelBonuses: [],
      claimedVipMonthlyBonuses: [],
      claimedReferralTiers: [],
      referralCount: 0,
      qualifiedReferralCount: 0,
      stats: initialStats,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'referralCodes', myInviteCode), {
      inviteCode: myInviteCode,
      ownerUid: uid,
      uid: memberUid,
      createdAt: serverTimestamp(),
    });

    if (invitedByUid && invitedBy) {
      batch.set(doc(db, 'referrals', uid), {
        memberUid: uid,
        uid: memberUid,
        nickname,
        referrerUid: invitedByUid,
        referrerCode: invitedBy,
        totalDeposit: 0,
        turnover: 0,
        hasDeposited: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    const createdSnap = await getDoc(userRef);
    if (createdSnap.exists()) {
      return mapUserDoc(uid, createdSnap.data() as Record<string, unknown>, []);
    }
  } catch (err) {
    // Recover gracefully if another tab or listener created the profile milliseconds earlier
    const concurrentSnap = await getDoc(userRef).catch(() => null);
    if (concurrentSnap?.exists()) {
      const savedAccounts = await loadSavedAccounts(uid);
      return mapUserDoc(uid, concurrentSnap.data() as Record<string, unknown>, savedAccounts);
    }
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }

  return {
    id: uid,
    uid: memberUid,
    nickname,
    email,
    countryCode,
    phoneNumber: rawPhone,
    fullPhone,
    inviteCode: myInviteCode,
    invitedBy,
    invitedByUid,
    tier: 'VIP0',
    balance: 0,
    wagerRequired: 0,
    turnover: 0,
    claimedVipLevelBonuses: [],
    claimedVipMonthlyBonuses: [],
    claimedReferralTiers: [],
    savedAccounts: [],
    referralCount: 0,
    qualifiedReferralCount: 0,
    notificationsReadAt: null,
    stats: initialStats,
    createdAt: new Date().toISOString(),
    lastLoginAt: new Date().toISOString(),
  };
}

export async function loadSavedAccounts(uid: string): Promise<SavedWithdrawAccount[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'users', uid, 'savedAccounts'), limit(50)),
    );
    const items = snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        method: (data.method as DepositMethod) || 'nagad',
        accountHolder: String(data.accountHolder || ''),
        accountNumber: String(data.accountNumber || ''),
        createdAt: tsToIso(data.createdAt),
      };
    });
    return sortByCreatedDesc(items);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}/savedAccounts`);
  }
}

export interface WalletSnapshotPayload {
  user: PublicUser;
  balance: number;
  wagerRequired: number;
  deposits: DepositRecord[];
  withdrawals: WithdrawRecord[];
  giftRedemptions: GiftRedemptionRecord[];
  balanceLedger: BalanceLedgerRecord[];
  savedAccounts: SavedWithdrawAccount[];
}

export async function loadMemberWalletSnapshot(uid: string): Promise<WalletSnapshotPayload> {
  try {
    const [
      userSnap,
      savedAccounts,
      depositsSnap,
      withdrawalsSnap,
      redemptionsSnap,
      ledgerSnap,
    ] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      loadSavedAccounts(uid),
      getDocs(query(collection(db, 'deposits'), where('userId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'withdrawals'), where('userId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'giftRedemptions'), where('userId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'balanceLedger'), where('userId', '==', uid), limit(120))),
    ]);

    if (!userSnap.exists()) {
      throw new Error('Member profile not found.');
    }

    const user = mapUserDoc(uid, userSnap.data() as Record<string, unknown>, savedAccounts);
    const deposits = sortByCreatedDesc(
      depositsSnap.docs.map((d) => mapDepositDoc(d.id, d.data() as Record<string, unknown>)),
    );
    const withdrawals = sortByCreatedDesc(
      withdrawalsSnap.docs.map((d) => mapWithdrawDoc(d.id, d.data() as Record<string, unknown>)),
    );
    const giftRedemptions = sortByCreatedDesc(
      redemptionsSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          code: String(data.code || ''),
          bonusAmount: Number(data.bonusAmount || 0),
          createdAt: tsToIso(data.createdAt),
        };
      }),
    );
    const balanceLedger = sortByCreatedDesc(
      ledgerSnap.docs.map((d) => mapLedgerDoc(d.id, d.data() as Record<string, unknown>)),
    );

    return {
      user,
      balance: user.balance,
      wagerRequired: user.wagerRequired ?? 0,
      deposits,
      withdrawals,
      giftRedemptions,
      balanceLedger,
      savedAccounts,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

// -----------------------------------------------------------------------------
// Profile Updates & Notifications
// -----------------------------------------------------------------------------

export async function updateMemberNickname(
  uid: string,
  nickname: string,
): Promise<PublicUser> {
  const cleaned = nickname.trim();
  if (!/^[a-zA-Z0-9_\-. ]{2,24}$/.test(cleaned)) {
    throw new Error('Nickname must be 2 to 24 valid characters.');
  }
  try {
    const userRef = doc(db, 'users', uid);
    const referralRef = doc(db, 'referrals', uid);
    const refSnap = await getDoc(referralRef).catch(() => null);

    const batch = writeBatch(db);
    batch.update(userRef, {
      nickname: cleaned,
      updatedAt: serverTimestamp(),
    });
    if (refSnap?.exists()) {
      batch.update(referralRef, {
        nickname: cleaned,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    const [updatedSnap, savedAccounts] = await Promise.all([
      getDoc(userRef),
      loadSavedAccounts(uid),
    ]);
    return mapUserDoc(uid, updatedSnap.data() as Record<string, unknown>, savedAccounts);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateMemberPhone(
  uid: string,
  countryCode: string,
  phoneNumber: string,
): Promise<PublicUser> {
  const cleanCountry = /^\+[0-9]{1,4}$/.test(countryCode.trim()) ? countryCode.trim() : '+880';
  const cleanDigits = phoneNumber.replace(/[^\d]/g, '').replace(/^0+/, '').slice(0, 16);
  const fullPhone = cleanDigits ? `${cleanCountry}${cleanDigits}` : '';

  try {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      countryCode: cleanCountry,
      phoneNumber: cleanDigits,
      fullPhone,
      updatedAt: serverTimestamp(),
    });
    const [updatedSnap, savedAccounts] = await Promise.all([
      getDoc(userRef),
      loadSavedAccounts(uid),
    ]);
    return mapUserDoc(uid, updatedSnap.data() as Record<string, unknown>, savedAccounts);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function loadUserNotifications(uid: string): Promise<UserNotificationRecord[]> {
  try {
    const [directSnap, allSnap] = await Promise.all([
      getDocs(query(collection(db, 'notifications'), where('userId', '==', uid), limit(60))),
      getDocs(query(collection(db, 'notifications'), where('userId', '==', 'ALL'), limit(20))),
    ]);
    const combined = [
      ...directSnap.docs.map((d) => mapNotificationDoc(d.id, d.data() as Record<string, unknown>)),
      ...allSnap.docs.map((d) => mapNotificationDoc(d.id, d.data() as Record<string, unknown>)),
    ];
    return sortByCreatedDesc(combined);
  } catch {
    return [];
  }
}

export async function syncUserDeviceNotificationState(
  uid: string,
  permissionState: NotificationPermissionState,
  deliveredIds: string[] = [],
): Promise<void> {
  try {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      notificationPermission: permissionState,
      ...(deliveredIds.length > 0 ? { lastNotificationAt: serverTimestamp() } : {}),
      updatedAt: serverTimestamp(),
    });
    for (const notifId of deliveredIds.slice(0, 15)) {
      await updateDoc(doc(db, 'notifications', notifId), {
        deliveredToDevice: true,
        permissionState,
      }).catch(() => {});
    }
  } catch {
    // Non-fatal sync
  }
}

export async function markMemberNotificationsRead(uid: string): Promise<PublicUser> {
  try {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      notificationsReadAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const directSnap = await getDocs(
      query(collection(db, 'notifications'), where('userId', '==', uid), limit(40)),
    ).catch(() => null);
    if (directSnap && !directSnap.empty) {
      const batch = writeBatch(db);
      let count = 0;
      directSnap.docs.forEach((d) => {
        if (!d.data().read) {
          batch.update(d.ref, { read: true });
          count += 1;
        }
      });
      if (count > 0) {
        await batch.commit().catch(() => {});
      }
    }
    const [updatedSnap, savedAccounts] = await Promise.all([
      getDoc(userRef),
      loadSavedAccounts(uid),
    ]);
    return mapUserDoc(uid, updatedSnap.data() as Record<string, unknown>, savedAccounts);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

// -----------------------------------------------------------------------------
// Deposits & Receipts
// -----------------------------------------------------------------------------

export async function createDepositOrder(
  uid: string,
  user: PublicUser,
  method: DepositMethod,
  amount: number,
  siteConfig: SitePublicConfig,
): Promise<{ deposit: DepositRecord; snapshot: WalletSnapshotPayload }> {
  const depositId = generateId('dep');
  const orderId = generateOrderCode('RC');
  const ledgerId = generateId('led');
  const agentNumber = siteConfig.paymentAccounts[method] || DEFAULT_SITE_CONFIG.paymentAccounts.nagad;

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'deposits', depositId), {
      userId: uid,
      uid: user.uid,
      nickname: user.nickname,
      orderId,
      amount,
      bonusAmount: 0,
      method,
      accountNumber: agentNumber,
      txId: '',
      status: 'to_be_paid',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'balanceLedger', ledgerId), {
      userId: uid,
      type: 'deposit_order',
      amount: 0,
      balanceBefore: user.balance,
      balanceAfter: user.balance,
      referenceId: orderId,
      note: `Created ${method.toUpperCase()} deposit order (${orderId})`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    const snapshot = await loadMemberWalletSnapshot(uid);
    const deposit =
      snapshot.deposits.find((d) => d.id === depositId) || {
        id: depositId,
        orderId,
        amount,
        bonusAmount: 0,
        method,
        accountNumber: agentNumber,
        txId: '',
        status: 'to_be_paid',
        createdAt: new Date().toISOString(),
      };
    return { deposit, snapshot };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `deposits/${depositId}`);
  }
}

export async function submitDepositReceipt(
  uid: string,
  user: PublicUser,
  options: {
    depositId?: string;
    txId: string;
    senderAccountNumber?: string;
    method: DepositMethod;
    amount: number;
  },
): Promise<WalletSnapshotPayload> {
  const cleanTx = options.txId.trim().toUpperCase();
  if (!/^[A-Z0-9\-_]{4,40}$/.test(cleanTx)) {
    throw new Error('Please enter a valid TrxID (4-40 characters).');
  }

  const cleanSender = (options.senderAccountNumber || '').trim();
  const ledgerId = generateId('led');

  try {
    const batch = writeBatch(db);
    let referenceId = cleanTx;

    if (options.depositId) {
      const depRef = doc(db, 'deposits', options.depositId);
      const existingDep = await getDoc(depRef);
      if (existingDep.exists() && existingDep.data().status === 'to_be_paid') {
        const depData = existingDep.data() as Record<string, unknown>;
        referenceId = String(depData.orderId || cleanTx);
        batch.update(depRef, {
          txId: cleanTx,
          accountNumber: cleanSender || String(depData.accountNumber || ''),
          status: 'pending',
          updatedAt: serverTimestamp(),
        });
      } else {
        throw new Error('Deposit order is no longer awaiting payment.');
      }
    } else {
      const depositId = generateId('dep');
      const orderId = generateOrderCode('RC');
      referenceId = orderId;
      batch.set(doc(db, 'deposits', depositId), {
        userId: uid,
        uid: user.uid,
        nickname: user.nickname,
        orderId,
        amount: options.amount,
        bonusAmount: 0,
        method: options.method,
        accountNumber: cleanSender || 'Wallet',
        txId: cleanTx,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'balanceLedger', ledgerId), {
      userId: uid,
      type: 'deposit_receipt',
      amount: 0,
      balanceBefore: user.balance,
      balanceAfter: user.balance,
      referenceId,
      note: `Submitted TrxID ${cleanTx} for verification`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    return await loadMemberWalletSnapshot(uid);
  } catch (err) {
    if (err instanceof Error && err.message.includes('awaiting payment')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `deposits/${options.depositId || 'new'}`);
  }
}

// -----------------------------------------------------------------------------
// Saved Withdrawal Accounts & Withdrawals
// -----------------------------------------------------------------------------

export async function addSavedWithdrawAccount(
  uid: string,
  method: DepositMethod,
  accountHolder: string,
  accountNumber: string,
): Promise<{ savedAccount: SavedWithdrawAccount; savedAccounts: SavedWithdrawAccount[] }> {
  const accountId = generateId('acc');
  try {
    await setDoc(doc(db, 'users', uid, 'savedAccounts', accountId), {
      userId: uid,
      method,
      accountHolder: accountHolder.trim(),
      accountNumber: accountNumber.trim(),
      createdAt: serverTimestamp(),
    });
    const savedAccounts = await loadSavedAccounts(uid);
    const savedAccount = savedAccounts.find((a) => a.id === accountId) || {
      id: accountId,
      method,
      accountHolder: accountHolder.trim(),
      accountNumber: accountNumber.trim(),
      createdAt: new Date().toISOString(),
    };
    return { savedAccount, savedAccounts };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${uid}/savedAccounts/${accountId}`);
  }
}

export async function removeSavedWithdrawAccount(
  uid: string,
  accountId: string,
): Promise<SavedWithdrawAccount[]> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedAccounts', accountId));
    return await loadSavedAccounts(uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/savedAccounts/${accountId}`);
  }
}

export async function submitWithdrawalOrder(
  uid: string,
  method: DepositMethod,
  amount: number,
  accountNumber: string,
): Promise<WalletSnapshotPayload> {
  const userRef = doc(db, 'users', uid);
  let freshSnap;
  try {
    freshSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
  if (!freshSnap.exists()) {
    throw new Error('Account not found.');
  }

  const data = freshSnap.data() as Record<string, unknown>;
  const currentBalance = Number(data.balance || 0);
  const currentWager = Number(data.wagerRequired || 0);
  if (currentWager > 0) {
    throw new Error(`Remaining wager required to withdraw: ৳${currentWager.toFixed(2)}`);
  }
  if (amount > currentBalance) {
    throw new Error('Insufficient balance for this withdrawal.');
  }

  const withdrawId = generateId('wd');
  const orderId = generateOrderCode('WD');
  const ledgerId = generateId('led');
  const nextBalance = roundMoney(currentBalance - amount);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'withdrawals', withdrawId), {
      userId: uid,
      uid: String(data.uid || ''),
      nickname: String(data.nickname || 'Member'),
      orderId,
      amount,
      method,
      accountNumber: accountNumber.trim(),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(userRef, {
      balance: nextBalance,
      lastWithdrawId: withdrawId,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'balanceLedger', ledgerId), {
      userId: uid,
      type: 'withdraw_hold',
      amount: -amount,
      balanceBefore: currentBalance,
      balanceAfter: nextBalance,
      referenceId: orderId,
      note: `Withdrawal request (${method.toUpperCase()} ${accountNumber.trim()}) held`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return await loadMemberWalletSnapshot(uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `withdrawals/${withdrawId}`);
  }
}

// -----------------------------------------------------------------------------
// Gift Code Redemption (Single-Use Per Member)
// -----------------------------------------------------------------------------

export async function redeemGiftCode(
  uid: string,
  rawCode: string,
): Promise<{
  bonusAmount: number;
  snapshot: WalletSnapshotPayload;
}> {
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{4,24}$/.test(code)) {
    throw new Error('Please enter a valid gift code.');
  }

  let giftSnap;
  let redemptionSnap;
  let userSnap;
  const redemptionId = `${uid}_${code}`;
  try {
    [giftSnap, redemptionSnap, userSnap] = await Promise.all([
      getDoc(doc(db, 'giftCodes', code)),
      getDoc(doc(db, 'giftRedemptions', redemptionId)),
      getDoc(doc(db, 'users', uid)),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `giftCodes/${code}`);
  }

  if (!giftSnap.exists() || giftSnap.data().active !== true) {
    throw new Error('Invalid or inactive gift code.');
  }
  if (redemptionSnap.exists()) {
    throw new Error('You have already redeemed this gift code.');
  }
  if (!userSnap.exists()) {
    throw new Error('Account profile not found.');
  }

  const bonusAmount = Number(giftSnap.data().bonusAmount || 0);
  const userData = userSnap.data() as Record<string, unknown>;
  const currentBalance = Number(userData.balance || 0);
  const currentWager = Number(userData.wagerRequired || 0);
  const currentStats = normalizeStats(userData.stats);

  const nextBalance = roundMoney(currentBalance + bonusAmount);
  const nextWager = roundMoney(currentWager + bonusAmount);
  const nextStats: UserLifetimeStats = {
    ...currentStats,
    totalBonus: roundMoney(currentStats.totalBonus + bonusAmount),
  };
  const ledgerId = generateId('led');

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'giftRedemptions', redemptionId), {
      userId: uid,
      code,
      bonusAmount,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'users', uid), {
      balance: nextBalance,
      wagerRequired: nextWager,
      lastGiftCode: code,
      stats: nextStats,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'balanceLedger', ledgerId), {
      userId: uid,
      type: 'gift_redeem',
      amount: bonusAmount,
      balanceBefore: currentBalance,
      balanceAfter: nextBalance,
      referenceId: code,
      note: `Redeemed gift code ${code} (+৳${bonusAmount})`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    const snapshot = await loadMemberWalletSnapshot(uid);
    return { bonusAmount, snapshot };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `giftRedemptions/${redemptionId}`);
  }
}

// -----------------------------------------------------------------------------
// VIP Level & Monthly Bonuses
// -----------------------------------------------------------------------------

export async function claimVipBonus(
  uid: string,
  level: 1 | 2,
  kind: 'level' | 'monthly',
): Promise<{ bonusAmount: number; user: PublicUser }> {
  const userRef = doc(db, 'users', uid);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
  if (!snap.exists()) {
    throw new Error('Account not found.');
  }

  const data = snap.data() as Record<string, unknown>;
  const turnover = Number(data.turnover || 0);
  const requiredTurnover = level === 1 ? 5000 : 20000;
  if (turnover < requiredTurnover) {
    throw new Error(`Requires ৳${requiredTurnover.toLocaleString('en-US')} turnover to unlock VIP${level}.`);
  }

  const existingLevelBonuses = Array.isArray(data.claimedVipLevelBonuses)
    ? [...(data.claimedVipLevelBonuses as number[])]
    : [];
  const existingMonthlyBonuses = Array.isArray(data.claimedVipMonthlyBonuses)
    ? [...(data.claimedVipMonthlyBonuses as string[])]
    : [];

  const now = new Date();
  const monthSuffix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthlyKey = `VIP${level}-${monthSuffix}`;
  const legacyColonKey = `${level}:${monthSuffix}`;

  let bonusAmount = 0;
  const updatePayload: Record<string, unknown> = {};

  if (kind === 'level') {
    if (existingLevelBonuses.includes(level)) {
      throw new Error(`VIP${level} level bonus already claimed.`);
    }
    bonusAmount = level === 1 ? 30 : 100;
    updatePayload.claimedVipLevelBonuses = [...existingLevelBonuses, level];
    updatePayload.claimedVipMonthlyBonuses = existingMonthlyBonuses;
  } else {
    if (
      existingMonthlyBonuses.includes(monthlyKey) ||
      existingMonthlyBonuses.includes(legacyColonKey)
    ) {
      throw new Error(`VIP${level} monthly bonus for ${monthSuffix} already claimed.`);
    }
    bonusAmount = level === 1 ? 80 : 150;
    updatePayload.claimedVipLevelBonuses = existingLevelBonuses;
    updatePayload.claimedVipMonthlyBonuses = [...existingMonthlyBonuses, monthlyKey];
    updatePayload.lastVipClaimKey = monthlyKey;
  }

  const currentBalance = Number(data.balance || 0);
  const currentWager = Number(data.wagerRequired || 0);
  const currentStats = normalizeStats(data.stats);
  const nextBalance = roundMoney(currentBalance + bonusAmount);
  const nextWager = roundMoney(currentWager + bonusAmount);
  const nextStats: UserLifetimeStats = {
    ...currentStats,
    totalBonus: roundMoney(currentStats.totalBonus + bonusAmount),
  };

  const ledgerId = generateId('led');
  try {
    const batch = writeBatch(db);
    batch.update(userRef, {
      ...updatePayload,
      balance: nextBalance,
      wagerRequired: nextWager,
      stats: nextStats,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'balanceLedger', ledgerId), {
      userId: uid,
      type: kind === 'level' ? 'vip_level_bonus' : 'vip_monthly_bonus',
      amount: bonusAmount,
      balanceBefore: currentBalance,
      balanceAfter: nextBalance,
      referenceId: kind === 'level' ? `VIP${level}-LEVEL` : monthlyKey,
      note:
        kind === 'level'
          ? `VIP${level} Level Completion Bonus (+৳${bonusAmount})`
          : `VIP${level} Monthly Bonus (${monthSuffix}) (+৳${bonusAmount})`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    const [updatedSnap, savedAccounts] = await Promise.all([
      getDoc(userRef),
      loadSavedAccounts(uid),
    ]);
    const user = mapUserDoc(uid, updatedSnap.data() as Record<string, unknown>, savedAccounts);
    return { bonusAmount, user };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

// -----------------------------------------------------------------------------
// Referral Summary, UID Check & Treasure Chest Claims
// -----------------------------------------------------------------------------

export async function loadReferralSummary(uid: string): Promise<ReferralSummary> {
  try {
    const [userSnap, referralsSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDocs(query(collection(db, 'referrals'), where('referrerUid', '==', uid), limit(200))),
    ]);

    const userData = (userSnap.exists() ? userSnap.data() : {}) as Record<string, unknown>;
    const referrals: ReferralMemberSummary[] = referralsSnap.docs.map((d) => {
      const m = d.data() as Record<string, unknown>;
      return {
        uid: String(m.uid || ''),
        nickname: String(m.nickname || 'Member'),
        totalDeposit: Number(m.totalDeposit || 0),
        turnover: Number(m.turnover || 0),
        hasDeposited: Boolean(m.hasDeposited),
        createdAt: tsToIso(m.createdAt),
      };
    });

    const sortedReferrals = sortByCreatedDesc(referrals);
    const qualifiedFromDocs = sortedReferrals.filter((r) => r.hasDeposited).length;
    const qualifiedDepositors = Math.max(
      Number(userData.qualifiedReferralCount || 0),
      qualifiedFromDocs,
    );

    return {
      totalInvited: Math.max(Number(userData.referralCount || 0), sortedReferrals.length),
      qualifiedDepositors,
      totalDeposit: roundMoney(sortedReferrals.reduce((s, r) => s + r.totalDeposit, 0)),
      totalTurnover: roundMoney(sortedReferrals.reduce((s, r) => s + r.turnover, 0)),
      claimedTiers: Array.isArray(userData.claimedReferralTiers)
        ? (userData.claimedReferralTiers as number[])
        : [],
      referrals: sortedReferrals,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'referrals');
  }
}

export async function checkReferralUid(
  uid: string,
  targetUidInput: string,
): Promise<ReferralUidCheckResult> {
  const cleanUid = targetUidInput.trim();
  try {
    const referralsSnap = await getDocs(
      query(collection(db, 'referrals'), where('referrerUid', '==', uid), limit(200)),
    );
    const foundDoc = referralsSnap.docs.find((d) => String(d.data().uid || '') === cleanUid);
    if (!foundDoc) {
      return { found: false, isMyReferral: false };
    }
    const m = foundDoc.data() as Record<string, unknown>;
    return {
      found: true,
      isMyReferral: true,
      member: {
        uid: String(m.uid || cleanUid),
        nickname: String(m.nickname || 'Member'),
        totalDeposit: Number(m.totalDeposit || 0),
        turnover: Number(m.turnover || 0),
        hasDeposited: Boolean(m.hasDeposited),
        createdAt: tsToIso(m.createdAt),
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'referrals');
  }
}

export async function claimReferralChest(
  uid: string,
  targetCount: number,
): Promise<{
  bonusAmount: number;
  claimedTiers: number[];
  balance: number;
  user: PublicUser;
}> {
  const bonusAmount = CHEST_BONUS_MAP[targetCount];
  if (!bonusAmount) {
    throw new Error('Invalid referral chest tier.');
  }

  const userRef = doc(db, 'users', uid);
  const claimId = `${uid}_${targetCount}`;
  const claimRef = doc(db, 'referralChestClaims', claimId);

  let userSnap;
  let claimSnap;
  try {
    [userSnap, claimSnap] = await Promise.all([getDoc(userRef), getDoc(claimRef)]);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `referralChestClaims/${claimId}`);
  }

  if (!userSnap.exists()) {
    throw new Error('Account profile not found.');
  }
  if (claimSnap.exists()) {
    throw new Error('This chest reward has already been claimed.');
  }

  const data = userSnap.data() as Record<string, unknown>;
  const qualifiedCount = Number(data.qualifiedReferralCount || 0);
  if (qualifiedCount < targetCount) {
    throw new Error(`Requires ${targetCount} qualified referral depositors.`);
  }

  const existingTiers = Array.isArray(data.claimedReferralTiers)
    ? [...(data.claimedReferralTiers as number[])]
    : [];
  if (existingTiers.includes(targetCount)) {
    throw new Error('This chest reward has already been claimed.');
  }

  const currentBalance = Number(data.balance || 0);
  const currentWager = Number(data.wagerRequired || 0);
  const currentStats = normalizeStats(data.stats);
  const nextBalance = roundMoney(currentBalance + bonusAmount);
  const nextWager = roundMoney(currentWager + bonusAmount);
  const nextStats: UserLifetimeStats = {
    ...currentStats,
    totalBonus: roundMoney(currentStats.totalBonus + bonusAmount),
  };
  const nextClaimedTiers = [...existingTiers, targetCount];
  const ledgerId = generateId('led');

  try {
    const batch = writeBatch(db);
    batch.set(claimRef, {
      userId: uid,
      targetCount,
      bonusAmount,
      createdAt: serverTimestamp(),
    });
    batch.update(userRef, {
      balance: nextBalance,
      wagerRequired: nextWager,
      claimedReferralTiers: nextClaimedTiers,
      lastChestTarget: targetCount,
      stats: nextStats,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'balanceLedger', ledgerId), {
      userId: uid,
      type: 'referral_chest',
      amount: bonusAmount,
      balanceBefore: currentBalance,
      balanceAfter: nextBalance,
      referenceId: `CHEST-${targetCount}`,
      note: `Referral Chest +${targetCount} claimed (+৳${bonusAmount})`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();

    const [updatedSnap, savedAccounts] = await Promise.all([
      getDoc(userRef),
      loadSavedAccounts(uid),
    ]);
    const user = mapUserDoc(uid, updatedSnap.data() as Record<string, unknown>, savedAccounts);
    return {
      bonusAmount,
      claimedTiers: nextClaimedTiers,
      balance: nextBalance,
      user,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `referralChestClaims/${claimId}`);
  }
}

// -----------------------------------------------------------------------------
// Admin Access Check & Operations
// -----------------------------------------------------------------------------

export async function verifyIsAdmin(firebaseUser: FirebaseUser | null): Promise<boolean> {
  if (!firebaseUser || !firebaseUser.emailVerified) return false;
  if (firebaseUser.email?.toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  try {
    const adminSnap = await getDoc(doc(db, 'admins', firebaseUser.uid));
    return adminSnap.exists();
  } catch {
    return false;
  }
}

export async function loadAdminDashboard(): Promise<AdminDashboardPayload> {
  try {
    const [
      usersSnap,
      depositsSnap,
      withdrawalsSnap,
      ledgerSnap,
      giftCodesSnap,
      siteConfig,
      auditLogsSnap,
      notificationsSnap,
    ] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(200))),
      getDocs(query(collection(db, 'deposits'), limit(200))),
      getDocs(query(collection(db, 'withdrawals'), limit(200))),
      getDocs(query(collection(db, 'balanceLedger'), limit(300))),
      getDocs(query(collection(db, 'giftCodes'), limit(100))),
      loadSitePublicConfig(),
      getDocs(query(collection(db, 'adminAuditLogs'), limit(100))),
      getDocs(query(collection(db, 'notifications'), limit(200))).catch(() => null),
    ]);

    const userLookup = new Map<string, PublicUser>();
    const ledgerByUser = new Map<string, BalanceLedgerRecord[]>();
    const depCountByUser = new Map<string, number>();
    const wdCountByUser = new Map<string, number>();

    ledgerSnap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const userId = String(data.userId || '');
      const entry = mapLedgerDoc(d.id, data);
      const existing = ledgerByUser.get(userId) || [];
      existing.push(entry);
      ledgerByUser.set(userId, existing);
    });

    const rawUsers = usersSnap.docs.map((d) => {
      const user = mapUserDoc(d.id, d.data() as Record<string, unknown>, []);
      userLookup.set(d.id, user);
      return user;
    });

    const deposits: AdminDepositRow[] = sortByCreatedDesc(
      depositsSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const userId = String(data.userId || '');
        depCountByUser.set(userId, (depCountByUser.get(userId) || 0) + 1);
        const u = userLookup.get(userId);
        return {
          ...mapDepositDoc(d.id, data),
          userId,
          uid: String(data.uid || u?.uid || ''),
          nickname: String(data.nickname || u?.nickname || 'Member'),
          fullPhone: u?.fullPhone || u?.email || '',
          authSource: 'firebase',
        };
      }),
    );

    const withdrawals: AdminWithdrawRow[] = sortByCreatedDesc(
      withdrawalsSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        const userId = String(data.userId || '');
        wdCountByUser.set(userId, (wdCountByUser.get(userId) || 0) + 1);
        const u = userLookup.get(userId);
        return {
          ...mapWithdrawDoc(d.id, data),
          userId,
          uid: String(data.uid || u?.uid || ''),
          nickname: String(data.nickname || u?.nickname || 'Member'),
          fullPhone: u?.fullPhone || u?.email || '',
          authSource: 'firebase',
        };
      }),
    );

    const users: AdminUserDetail[] = sortByCreatedDesc(rawUsers).map((u) => ({
      ...u,
      depositsCount: depCountByUser.get(u.id) || 0,
      withdrawalsCount: wdCountByUser.get(u.id) || 0,
      gameHistoryCount: u.stats?.roundsPlayed || 0,
      recentLedger: sortByCreatedDesc(ledgerByUser.get(u.id) || []).slice(0, 20),
      authSource: 'firebase',
    }));

    const giftCodes: Record<string, number> = {};
    giftCodesSnap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      if (data.active !== false) {
        giftCodes[String(data.code || d.id)] = Number(data.bonusAmount || 0);
      }
    });

    const auditLogs: AdminAuditRecord[] = sortByCreatedDesc(
      auditLogsSnap.docs.map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          action: String(data.action || 'action'),
          targetUid: typeof data.targetUid === 'string' ? data.targetUid : undefined,
          targetId: typeof data.targetId === 'string' ? data.targetId : undefined,
          amount: typeof data.amount === 'number' ? data.amount : undefined,
          note: String(data.note || ''),
          createdAt: tsToIso(data.createdAt),
        };
      }),
    );

    const notifications: UserNotificationRecord[] = notificationsSnap
      ? sortByCreatedDesc(
          notificationsSnap.docs.map((d) =>
            mapNotificationDoc(d.id, d.data() as Record<string, unknown>),
          ),
        )
      : [];

    const pendingDeposits = deposits.filter((d) => d.status === 'pending');
    const toBePaidDeposits = deposits.filter((d) => d.status === 'to_be_paid');
    const completedDeposits = deposits.filter((d) => d.status === 'completed');
    const pendingWithdrawals = withdrawals.filter((w) => w.status === 'pending');
    const completedWithdrawals = withdrawals.filter((w) => w.status === 'completed');

    return {
      envManaged: true,
      summary: {
        totalUsers: users.length,
        totalUserBalances: roundMoney(users.reduce((s, u) => s + u.balance, 0)),
        totalTurnover: roundMoney(users.reduce((s, u) => s + (u.turnover || 0), 0)),
        totalWagerRequired: roundMoney(users.reduce((s, u) => s + (u.wagerRequired || 0), 0)),
        pendingDepositsCount: pendingDeposits.length,
        pendingDepositsAmount: roundMoney(pendingDeposits.reduce((s, d) => s + d.amount, 0)),
        toBePaidDepositsCount: toBePaidDeposits.length,
        completedDepositsCount: completedDeposits.length,
        completedDepositsAmount: roundMoney(completedDeposits.reduce((s, d) => s + d.amount, 0)),
        pendingWithdrawalsCount: pendingWithdrawals.length,
        pendingWithdrawalsAmount: roundMoney(pendingWithdrawals.reduce((s, w) => s + w.amount, 0)),
        completedWithdrawalsCount: completedWithdrawals.length,
        completedWithdrawalsAmount: roundMoney(
          completedWithdrawals.reduce((s, w) => s + w.amount, 0),
        ),
      },
      deposits,
      withdrawals,
      users,
      settings: {
        ...siteConfig,
        giftCodes,
        updatedAt: new Date().toISOString(),
      },
      auditLogs,
      notifications,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'adminDashboard');
  }
}

export async function adminApproveDeposit(
  actorUid: string,
  dep: AdminDepositRow,
): Promise<void> {
  const depRef = doc(db, 'deposits', dep.id);
  const userRef = doc(db, 'users', dep.userId);
  let depSnap;
  let userSnap;
  try {
    [depSnap, userSnap] = await Promise.all([getDoc(depRef), getDoc(userRef)]);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `deposits/${dep.id}`);
  }
  if (!depSnap.exists() || !userSnap.exists()) {
    throw new Error('Deposit or user account not found.');
  }

  const depData = depSnap.data() as Record<string, unknown>;
  if (depData.status === 'completed' || depData.status === 'rejected') {
    throw new Error(`Deposit is already ${String(depData.status)}.`);
  }

  const userData = userSnap.data() as Record<string, unknown>;
  const amount = Number(depData.amount || 0);
  const currentBalance = Number(userData.balance || 0);
  const currentWager = Number(userData.wagerRequired || 0);
  const currentStats = normalizeStats(userData.stats);
  const nextBalance = roundMoney(currentBalance + amount);
  const nextWager = roundMoney(currentWager + amount);
  const nextStats: UserLifetimeStats = {
    ...currentStats,
    totalDeposited: roundMoney(currentStats.totalDeposited + amount),
  };

  try {
    const batch = writeBatch(db);
    batch.update(depRef, {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });
    batch.update(userRef, {
      balance: nextBalance,
      wagerRequired: nextWager,
      stats: nextStats,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'balanceLedger', generateId('led')), {
      userId: dep.userId,
      type: 'deposit_credit',
      amount,
      balanceBefore: currentBalance,
      balanceAfter: nextBalance,
      referenceId: String(depData.orderId || dep.id),
      note: `Admin approved ${dep.method.toUpperCase()} deposit (+৳${amount})`,
      createdAt: serverTimestamp(),
    });

    // Update referral member deposit stats & referrer qualified count if applicable
    const referralRef = doc(db, 'referrals', dep.userId);
    const referralSnap = await getDoc(referralRef).catch(() => null);
    if (referralSnap?.exists()) {
      const refData = referralSnap.data() as Record<string, unknown>;
      const wasDeposited = Boolean(refData.hasDeposited);
      const prevDeposit = Number(refData.totalDeposit || 0);
      batch.update(referralRef, {
        totalDeposit: roundMoney(prevDeposit + amount),
        hasDeposited: true,
        updatedAt: serverTimestamp(),
      });
      const referrerUid = typeof refData.referrerUid === 'string' ? refData.referrerUid : '';
      if (!wasDeposited && referrerUid) {
        const referrerSnap = await getDoc(doc(db, 'users', referrerUid)).catch(() => null);
        if (referrerSnap?.exists()) {
          const referrerData = referrerSnap.data() as Record<string, unknown>;
          batch.update(doc(db, 'users', referrerUid), {
            qualifiedReferralCount: Number(referrerData.qualifiedReferralCount || 0) + 1,
            referralCount: Math.max(
              Number(referrerData.referralCount || 0),
              Number(referrerData.qualifiedReferralCount || 0) + 1,
            ),
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    batch.set(doc(db, 'notifications', generateId('notif')), {
      userId: dep.userId,
      uid: dep.uid,
      nickname: dep.nickname,
      fullPhone: dep.fullPhone || '',
      title: 'ডিপোজিট সফল হয়েছে!',
      body: `আপনার ${dep.method.toUpperCase()} ৳${amount.toLocaleString('en-US')} ডিপোজিট অনুমোদিত হয়েছে।`,
      type: 'deposit',
      read: false,
      deliveredToDevice: false,
      permissionState:
        typeof userData.notificationPermission === 'string'
          ? userData.notificationPermission
          : 'default',
      createdByAdmin: true,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'adminAuditLogs', generateId('alog')), {
      actorUid,
      action: 'approve_deposit',
      targetUid: dep.uid,
      targetId: dep.orderId || dep.id,
      amount,
      note: `Approved ${dep.method.toUpperCase()} deposit ৳${amount} for UID ${dep.uid}`,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `deposits/${dep.id}`);
  }
}

export async function adminRejectDeposit(
  actorUid: string,
  dep: AdminDepositRow,
  reason?: string,
): Promise<void> {
  const depRef = doc(db, 'deposits', dep.id);
  const cleanReason = (reason || 'Rejected by administrator').trim().slice(0, 200);
  try {
    const depSnap = await getDoc(depRef);
    if (!depSnap.exists()) {
      throw new Error('Deposit not found.');
    }
    const depData = depSnap.data() as Record<string, unknown>;
    if (depData.status === 'completed' || depData.status === 'rejected') {
      throw new Error(`Deposit is already ${String(depData.status)}.`);
    }
    const batch = writeBatch(db);
    batch.update(depRef, {
      status: 'rejected',
      rejectReason: cleanReason,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'balanceLedger', generateId('led')), {
      userId: dep.userId,
      type: 'deposit_rejected',
      amount: 0,
      balanceBefore: 0,
      balanceAfter: 0,
      referenceId: String(depData.orderId || dep.id),
      note: `Deposit rejected: ${cleanReason}`,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', generateId('notif')), {
      userId: dep.userId,
      uid: dep.uid,
      nickname: dep.nickname,
      fullPhone: dep.fullPhone || '',
      title: 'ডিপোজিট বাতিল হয়েছে',
      body: `আপনার ${dep.method.toUpperCase()} ৳${dep.amount.toLocaleString('en-US')} ডিপোজিট বাতিল করা হয়েছে (${cleanReason})।`,
      type: 'deposit',
      read: false,
      deliveredToDevice: false,
      permissionState: 'default',
      createdByAdmin: true,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'adminAuditLogs', generateId('alog')), {
      actorUid,
      action: 'reject_deposit',
      targetUid: dep.uid,
      targetId: dep.orderId || dep.id,
      amount: dep.amount,
      note: `Rejected deposit ৳${dep.amount} for UID ${dep.uid}: ${cleanReason}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `deposits/${dep.id}`);
  }
}

export async function adminApproveWithdrawal(
  actorUid: string,
  wd: AdminWithdrawRow,
): Promise<void> {
  const wdRef = doc(db, 'withdrawals', wd.id);
  const userRef = doc(db, 'users', wd.userId);
  try {
    const [wdSnap, userSnap] = await Promise.all([getDoc(wdRef), getDoc(userRef)]);
    if (!wdSnap.exists() || !userSnap.exists()) {
      throw new Error('Withdrawal or user account not found.');
    }
    const wdData = wdSnap.data() as Record<string, unknown>;
    if (wdData.status !== 'pending') {
      throw new Error(`Withdrawal is already ${String(wdData.status)}.`);
    }
    const userData = userSnap.data() as Record<string, unknown>;
    const currentStats = normalizeStats(userData.stats);
    const amount = Number(wdData.amount || 0);
    const currentBalance = Number(userData.balance || 0);

    const batch = writeBatch(db);
    batch.update(wdRef, {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });
    batch.update(userRef, {
      stats: {
        ...currentStats,
        totalWithdrawn: roundMoney(currentStats.totalWithdrawn + amount),
      },
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'balanceLedger', generateId('led')), {
      userId: wd.userId,
      type: 'withdraw_completed',
      amount: 0,
      balanceBefore: currentBalance,
      balanceAfter: currentBalance,
      referenceId: String(wdData.orderId || wd.id),
      note: `Withdrawal paid via ${wd.method.toUpperCase()} (${wd.accountNumber})`,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', generateId('notif')), {
      userId: wd.userId,
      uid: wd.uid,
      nickname: wd.nickname,
      fullPhone: wd.fullPhone || '',
      title: 'উইথড্র সম্পন্ন হয়েছে!',
      body: `আপনার ${wd.method.toUpperCase()} ৳${amount.toLocaleString('en-US')} উইথড্র সফলভাবে পাঠানো হয়েছে।`,
      type: 'withdraw',
      read: false,
      deliveredToDevice: false,
      permissionState:
        typeof userData.notificationPermission === 'string'
          ? userData.notificationPermission
          : 'default',
      createdByAdmin: true,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'adminAuditLogs', generateId('alog')), {
      actorUid,
      action: 'approve_withdraw',
      targetUid: wd.uid,
      targetId: wd.orderId || wd.id,
      amount,
      note: `Marked withdrawal ৳${amount} for UID ${wd.uid} as Paid`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `withdrawals/${wd.id}`);
  }
}

export async function adminRejectWithdrawal(
  actorUid: string,
  wd: AdminWithdrawRow,
  reason?: string,
): Promise<void> {
  const wdRef = doc(db, 'withdrawals', wd.id);
  const userRef = doc(db, 'users', wd.userId);
  const cleanReason = (reason || 'Rejected & refunded by administrator').trim().slice(0, 200);
  try {
    const [wdSnap, userSnap] = await Promise.all([getDoc(wdRef), getDoc(userRef)]);
    if (!wdSnap.exists() || !userSnap.exists()) {
      throw new Error('Withdrawal or user account not found.');
    }
    const wdData = wdSnap.data() as Record<string, unknown>;
    if (wdData.status !== 'pending') {
      throw new Error(`Withdrawal is already ${String(wdData.status)}.`);
    }
    const userData = userSnap.data() as Record<string, unknown>;
    const amount = Number(wdData.amount || 0);
    const currentBalance = Number(userData.balance || 0);
    const nextBalance = roundMoney(currentBalance + amount);

    const batch = writeBatch(db);
    batch.update(wdRef, {
      status: 'rejected',
      rejectReason: cleanReason,
      updatedAt: serverTimestamp(),
    });
    batch.update(userRef, {
      balance: nextBalance,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'balanceLedger', generateId('led')), {
      userId: wd.userId,
      type: 'withdraw_refund',
      amount,
      balanceBefore: currentBalance,
      balanceAfter: nextBalance,
      referenceId: String(wdData.orderId || wd.id),
      note: `Withdrawal refunded (${cleanReason})`,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', generateId('notif')), {
      userId: wd.userId,
      uid: wd.uid,
      nickname: wd.nickname,
      fullPhone: wd.fullPhone || '',
      title: 'উইথড্র বাতিল ও রিফান্ড হয়েছে',
      body: `৳${amount.toLocaleString('en-US')} আপনার ওয়ালেটে রিফান্ড করা হয়েছে (${cleanReason})।`,
      type: 'withdraw',
      read: false,
      deliveredToDevice: false,
      permissionState:
        typeof userData.notificationPermission === 'string'
          ? userData.notificationPermission
          : 'default',
      createdByAdmin: true,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'adminAuditLogs', generateId('alog')), {
      actorUid,
      action: 'reject_withdraw',
      targetUid: wd.uid,
      targetId: wd.orderId || wd.id,
      amount,
      note: `Rejected & refunded withdrawal ৳${amount} for UID ${wd.uid}: ${cleanReason}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `withdrawals/${wd.id}`);
  }
}

export async function adminAdjustUserBalance(
  actorUid: string,
  targetUser: AdminUserDetail,
  mode: 'credit' | 'debit',
  amount: number,
  note: string,
  addWager: boolean,
): Promise<void> {
  const userRef = doc(db, 'users', targetUser.id);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      throw new Error('Target user not found.');
    }
    const data = snap.data() as Record<string, unknown>;
    const currentBalance = Number(data.balance || 0);
    const currentWager = Number(data.wagerRequired || 0);
    const currentStats = normalizeStats(data.stats);

    const nextBalance =
      mode === 'credit'
        ? roundMoney(currentBalance + amount)
        : Math.max(0, roundMoney(currentBalance - amount));
    const nextWager =
      mode === 'credit' && addWager ? roundMoney(currentWager + amount) : currentWager;
    const nextStats: UserLifetimeStats =
      mode === 'credit'
        ? { ...currentStats, totalBonus: roundMoney(currentStats.totalBonus + amount) }
        : currentStats;

    const cleanNote = (note || `Admin ${mode} adjustment`).trim().slice(0, 180);
    const batch = writeBatch(db);
    batch.update(userRef, {
      balance: nextBalance,
      wagerRequired: nextWager,
      stats: nextStats,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'balanceLedger', generateId('led')), {
      userId: targetUser.id,
      type: mode === 'credit' ? 'admin_credit' : 'admin_debit',
      amount: mode === 'credit' ? amount : -amount,
      balanceBefore: currentBalance,
      balanceAfter: nextBalance,
      referenceId: generateOrderCode('ADJ'),
      note: cleanNote,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'notifications', generateId('notif')), {
      userId: targetUser.id,
      uid: targetUser.uid,
      nickname: targetUser.nickname,
      fullPhone: targetUser.fullPhone || targetUser.email || '',
      title: mode === 'credit' ? 'ব্যালেন্স ক্রেডিট হয়েছে!' : 'ব্যালেন্স সমন্বয় করা হয়েছে',
      body: `${mode === 'credit' ? '+' : '-'}৳${amount.toLocaleString('en-US')} (${cleanNote})`,
      type: mode === 'credit' ? 'bonus' : 'admin_message',
      read: false,
      deliveredToDevice: false,
      permissionState:
        typeof data.notificationPermission === 'string'
          ? data.notificationPermission
          : 'default',
      createdByAdmin: true,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'adminAuditLogs', generateId('alog')), {
      actorUid,
      action: mode === 'credit' ? 'admin_credit' : 'admin_debit',
      targetUid: targetUser.uid,
      amount,
      note: `${mode === 'credit' ? 'Credited' : 'Debited'} ৳${amount} on UID ${targetUser.uid}: ${cleanNote}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${targetUser.id}`);
  }
}

export async function adminUpdateUserProfileFields(
  actorUid: string,
  targetUser: AdminUserDetail,
  fields: {
    nickname?: string;
    tier?: 'VIP0' | 'VIP1' | 'VIP2';
    turnover?: number;
    wagerRequired?: number;
    qualifiedReferralCount?: number;
  },
): Promise<void> {
  const userRef = doc(db, 'users', targetUser.id);
  try {
    const updatePayload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (fields.nickname && /^[a-zA-Z0-9_\-. ]{2,24}$/.test(fields.nickname.trim())) {
      updatePayload.nickname = fields.nickname.trim();
    }
    if (fields.tier && ['VIP0', 'VIP1', 'VIP2'].includes(fields.tier)) {
      updatePayload.tier = fields.tier;
    }
    if (typeof fields.turnover === 'number' && Number.isFinite(fields.turnover) && fields.turnover >= 0) {
      updatePayload.turnover = roundMoney(fields.turnover);
    }
    if (
      typeof fields.wagerRequired === 'number' &&
      Number.isFinite(fields.wagerRequired) &&
      fields.wagerRequired >= 0
    ) {
      updatePayload.wagerRequired = roundMoney(fields.wagerRequired);
    }
    if (
      typeof fields.qualifiedReferralCount === 'number' &&
      Number.isFinite(fields.qualifiedReferralCount) &&
      fields.qualifiedReferralCount >= 0
    ) {
      updatePayload.qualifiedReferralCount = Math.floor(fields.qualifiedReferralCount);
    }

    const batch = writeBatch(db);
    batch.update(userRef, updatePayload);
    batch.set(doc(db, 'adminAuditLogs', generateId('alog')), {
      actorUid,
      action: 'update_user_profile',
      targetUid: targetUser.uid,
      note: `Updated profile/VIP/wager controls for UID ${targetUser.uid}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.id}`);
  }
}

export async function adminSendNotification(
  actorUid: string,
  payload: {
    targetUserId: string;
    uid?: string;
    nickname?: string;
    fullPhone?: string;
    permissionState?: NotificationPermissionState;
    title: string;
    body: string;
    type: UserNotificationRecord['type'];
  },
): Promise<void> {
  const cleanTitle = payload.title.trim().slice(0, 100);
  const cleanBody = payload.body.trim().slice(0, 320);
  if (!cleanTitle || !cleanBody) {
    throw new Error('Title and message are required.');
  }
  const notifId = generateId('notif');
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'notifications', notifId), {
      userId: payload.targetUserId,
      uid: payload.uid || (payload.targetUserId === 'ALL' ? 'ALL' : ''),
      nickname: payload.nickname || (payload.targetUserId === 'ALL' ? 'All Members' : 'Member'),
      fullPhone: payload.fullPhone || '',
      title: cleanTitle,
      body: cleanBody,
      type: payload.type,
      read: false,
      deliveredToDevice: false,
      permissionState: payload.permissionState || 'default',
      createdByAdmin: true,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'adminAuditLogs', generateId('alog')), {
      actorUid,
      action: 'send_notification',
      targetUid: payload.uid || 'ALL',
      note: `Sent notification "${cleanTitle}" to ${payload.uid || 'ALL Google Users'}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `notifications/${notifId}`);
  }
}

export async function adminSaveSiteSettings(
  actorUid: string,
  config: SitePublicConfig,
): Promise<void> {
  if (!config.telegramUrl.startsWith('https://')) {
    throw new Error('Telegram URL must start with https://');
  }
  try {
    const cleanNotices = Array.isArray(config.notices)
      ? config.notices
          .filter((n) => n && typeof n.title === 'string' && typeof n.body === 'string')
          .slice(0, 10)
          .map((n) => ({
            id: n.id || generateId('ntc'),
            tag: (n.tag || 'বিজ্ঞপ্তি').trim().slice(0, 32),
            title: n.title.trim().slice(0, 80),
            body: n.body.trim().slice(0, 280),
            createdAt: n.createdAt || new Date().toISOString(),
          }))
      : DEFAULT_NOTICES;

    const cleanGc: GameControlsConfig = {
      comingSoonMessage: (
        config.gameControls?.comingSoonMessage || DEFAULT_GAME_CONTROLS.comingSoonMessage
      )
        .trim()
        .slice(0, 160),
      maintenanceMode: Boolean(config.gameControls?.maintenanceMode),
      maintenanceMessage: (
        config.gameControls?.maintenanceMessage || DEFAULT_GAME_CONTROLS.maintenanceMessage
      )
        .trim()
        .slice(0, 200),
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'siteConfig', 'public'), {
      paymentAccounts: {
        nagad: cleanWalletNumber('nagad', config.paymentAccounts.nagad).slice(0, 64),
        bkash: cleanWalletNumber('bkash', config.paymentAccounts.bkash).slice(0, 64),
        rocket: cleanWalletNumber('rocket', config.paymentAccounts.rocket).slice(0, 64),
        usdt: cleanWalletNumber('usdt', config.paymentAccounts.usdt).slice(0, 80),
      },
      telegramUrl: config.telegramUrl.trim().slice(0, 240),
      limits: {
        minDeposit: Math.max(10, Number(config.limits.minDeposit || 100)),
        maxDeposit: Math.max(100, Number(config.limits.maxDeposit || 50000)),
        minWithdraw: Math.max(10, Number(config.limits.minWithdraw || 100)),
        maxWithdraw: Math.max(100, Number(config.limits.maxWithdraw || 50000)),
      },
      notices: cleanNotices,
      gameControls: cleanGc,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'adminAuditLogs', generateId('alog')), {
      actorUid,
      action: 'update_site_settings',
      note: 'Updated payment numbers, Telegram link, notices, game controls, and limits',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'siteConfig/public');
  }
}

export async function adminUpsertGiftCode(
  actorUid: string,
  code: string,
  bonusAmount: number,
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{4,24}$/.test(cleanCode) || bonusAmount <= 0 || bonusAmount > 100000) {
    throw new Error('Gift code must be 4-24 uppercase characters with a valid bonus.');
  }
  const ref = doc(db, 'giftCodes', cleanCode);
  try {
    const existing = await getDoc(ref);
    const batch = writeBatch(db);
    if (existing.exists()) {
      batch.update(ref, {
        bonusAmount,
        active: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(ref, {
        code: cleanCode,
        bonusAmount,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'adminAuditLogs', generateId('alog')), {
      actorUid,
      action: 'upsert_gift_code',
      targetId: cleanCode,
      amount: bonusAmount,
      note: `Saved gift code ${cleanCode} worth ৳${bonusAmount}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `giftCodes/${cleanCode}`);
  }
}

export async function adminDeleteGiftCode(actorUid: string, code: string): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'giftCodes', cleanCode));
    batch.set(doc(db, 'adminAuditLogs', generateId('alog')), {
      actorUid,
      action: 'delete_gift_code',
      targetId: cleanCode,
      note: `Deleted gift code ${cleanCode}`,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `giftCodes/${cleanCode}`);
  }
}

export async function adminSeedStarterGiftCodes(actorUid: string): Promise<void> {
  const starterCodes = [
    { code: 'MAXWIN100', bonusAmount: 100 },
    { code: 'VIPFREE50', bonusAmount: 50 },
  ];
  try {
    const batch = writeBatch(db);
    for (const item of starterCodes) {
      batch.set(doc(db, 'giftCodes', item.code), {
        code: item.code,
        bonusAmount: item.bonusAmount,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'adminAuditLogs', generateId('alog')), {
      actorUid,
      action: 'seed_gift_codes',
      note: 'Initialized starter promo gift codes (MAXWIN100, VIPFREE50)',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'giftCodes');
  }
}
