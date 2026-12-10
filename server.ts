import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';

type DepositMethod = 'bkash' | 'nagad' | 'rocket' | 'usdt';

type BalanceLedgerType =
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

interface BalanceLedgerRecord {
  id: string;
  type: BalanceLedgerType;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  referenceId: string;
  note: string;
  createdAt: string;
}

interface UserLifetimeStats {
  totalDeposited: number;
  totalWithdrawn: number;
  totalBet: number;
  totalWon: number;
  totalBonus: number;
  roundsPlayed: number;
}

interface SavedWithdrawAccount {
  id: string;
  method: DepositMethod;
  accountHolder: string;
  accountNumber: string;
  createdAt: string;
}

interface DepositRecord {
  id: string;
  orderId: string;
  amount: number;
  bonusAmount?: number;
  method: DepositMethod;
  accountNumber: string;
  txId: string;
  status: 'to_be_paid' | 'pending' | 'completed' | 'rejected';
  createdAt: string;
}

interface WithdrawRecord {
  id: string;
  orderId: string;
  amount: number;
  method: DepositMethod;
  accountNumber: string;
  status: 'pending' | 'completed' | 'rejected';
  createdAt: string;
}

interface GameRoundRecord {
  id: string;
  gameId: number;
  gameName: string;
  betAmount: number;
  multiplier: number;
  payout: number;
  profit: number;
  createdAt: string;
}

interface GiftRedemptionRecord {
  id: string;
  code: string;
  bonusAmount: number;
  createdAt: string;
}

type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

interface SiteNoticeItem {
  id: string;
  tag: string;
  title: string;
  body: string;
  createdAt: string;
}

interface GameControlsConfig {
  comingSoonMessage: string;
  maintenanceMode: boolean;
  maintenanceMessage: string;
}

interface UserNotificationRecord {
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
  authSource: 'phone';
  createdAt: string;
}

interface StoredUser {
  id: string;
  uid: string;
  nickname?: string;
  countryCode: string;
  phoneNumber: string;
  fullPhone: string;
  passwordHash: string;
  salt: string;
  inviteCode: string;
  invitedBy: string | null;
  tier: string;
  balance?: number;
  wagerRequired?: number;
  turnover?: number;
  qualifiedReferralCount?: number;
  lifetimeDeposited?: number;
  lifetimeWithdrawn?: number;
  lifetimeBet?: number;
  lifetimeWon?: number;
  lifetimeBonus?: number;
  lifetimeRounds?: number;
  notificationsReadAt?: string | null;
  notificationPermission?: NotificationPermissionState;
  lastNotificationAt?: string | null;
  claimedVipLevelBonuses?: number[];
  claimedVipMonthlyBonuses?: string[];
  deposits?: DepositRecord[];
  withdrawals?: WithdrawRecord[];
  savedAccounts?: SavedWithdrawAccount[];
  claimedReferralTiers?: number[];
  gameHistory?: GameRoundRecord[];
  giftRedemptions?: GiftRedemptionRecord[];
  balanceLedger?: BalanceLedgerRecord[];
  createdAt: string;
  lastLoginAt: string;
}

interface PublicUser {
  id: string;
  uid: string;
  nickname: string;
  countryCode: string;
  phoneNumber: string;
  fullPhone: string;
  inviteCode: string;
  invitedBy: string | null;
  tier: string;
  balance: number;
  wagerRequired: number;
  turnover: number;
  claimedVipLevelBonuses: number[];
  claimedVipMonthlyBonuses: string[];
  savedAccounts: SavedWithdrawAccount[];
  claimedReferralTiers: number[];
  referralCount: number;
  qualifiedReferralCount: number;
  notificationsReadAt: string | null;
  notificationPermission: NotificationPermissionState;
  lastNotificationAt: string | null;
  stats: UserLifetimeStats;
  createdAt: string;
  lastLoginAt: string;
}

interface SessionRecord {
  tokenHash: string;
  userId: string;
  role?: 'user' | 'admin';
  expiresAt: number;
  createdAt: string;
}

interface AdminConfigRecord {
  passcodeHash: string | null;
  salt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface SiteSettingsRecord {
  paymentAccounts: {
    nagad: string;
    bkash: string;
    rocket: string;
    usdt: string;
  };
  giftCodes: Record<string, number>;
  telegramUrl: string;
  limits: {
    minDeposit: number;
    maxDeposit: number;
    minWithdraw: number;
    maxWithdraw: number;
  };
  notices: SiteNoticeItem[];
  gameControls: GameControlsConfig;
  updatedAt: string;
}

interface AdminAuditRecord {
  id: string;
  action: string;
  targetUid?: string;
  targetId?: string;
  amount?: number;
  note: string;
  createdAt: string;
}

interface ChallengeConsumptionRecord {
  id: string;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
  authToken?: string;
  adminEmail?: string;
}

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const USERS_FILE = path.resolve(DATA_DIR, 'users.json');
const USERS_BACKUP_FILE = path.resolve(DATA_DIR, 'users.backup.json');
const SESSIONS_FILE = path.resolve(DATA_DIR, 'sessions.json');
const CHALLENGES_FILE = path.resolve(DATA_DIR, 'challenges.json');
const ADMIN_FILE = path.resolve(DATA_DIR, 'admin.json');
const SETTINGS_FILE = path.resolve(DATA_DIR, 'settings.json');
const SETTINGS_BACKUP_FILE = path.resolve(DATA_DIR, 'settings.backup.json');
const ADMIN_AUDIT_FILE = path.resolve(DATA_DIR, 'admin-audit.json');
const NOTIFICATIONS_FILE = path.resolve(DATA_DIR, 'notifications.json');

const PHONE_COOKIE_NAME = 'maxwin_phone_session';
const FIREBASE_PROJECT_ID = 'singular-truck-8klwk';
const ADMIN_ALLOWED_EMAIL = 'mdpc651@gmail.com';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

function cleanWalletAccountNumber(method: DepositMethod | string, value: string): string {
  const trimmed = value.trim();
  if (method === 'usdt') {
    return trimmed.replace(/\s+/g, '');
  }
  return trimmed.replace(/[\s-]+/g, '');
}

const DEFAULT_NOTICES: SiteNoticeItem[] = [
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

const DEFAULT_SETTINGS: SiteSettingsRecord = {
  paymentAccounts: {
    nagad: '01819632045',
    bkash: '01712489021',
    rocket: '01911334455',
    usdt: 'TX9kM4pQ2vR8sW1zB6nL',
  },
  giftCodes: {
    MAXWIN100: 100,
    WELCOME50: 50,
    COMMUNITY77: 77,
    VIPBONUS: 250,
    MAXWIN500: 500,
  },
  telegramUrl: 'https://t.me/+1f0qPNTHZAg4Yzll',
  limits: {
    minDeposit: 100,
    maxDeposit: 50000,
    minWithdraw: 100,
    maxWithdraw: 50000,
  },
  notices: DEFAULT_NOTICES,
  gameControls: {
    comingSoonMessage: 'শীঘ্রই আসছে — এই গেমটি খুব শীঘ্রই চালু হবে!',
    maintenanceMode: false,
    maintenanceMessage: 'সিস্টেম আপগ্রেড চলছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।',
  },
  updatedAt: new Date(0).toISOString(),
};

// Challenge signing key persisted locally so server restarts do not drop active sessions
const SESSION_SECRET_FILE = path.resolve(DATA_DIR, '.session-secret');

function resolveSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const existing = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
      if (existing.length >= 32) {
        return existing;
      }
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { encoding: 'utf8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = resolveSessionSecret();

const MEDIA_CACHE_DIR = path.resolve(DATA_DIR, 'media-cache');
const ALLOWED_MEDIA_HOSTS = new Set(['i.postimg.cc']);

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days persistent login
const ADMIN_TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours admin session

// Strict sequential promise mutex to prevent read-modify-write race conditions
let storeLockPromise: Promise<unknown> = Promise.resolve();

function runLocked<T>(fn: () => T | Promise<T>): Promise<T> {
  const next = storeLockPromise.then(
    () => fn(),
    () => fn(),
  );
  storeLockPromise = next.catch(() => {});
  return next;
}

function writeJsonAtomic(targetPath: string, data: unknown): void {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tempFile = path.join(dir, `.${path.basename(targetPath)}.${crypto.randomUUID()}.tmp`);
  const json = JSON.stringify(data, null, 2);
  const fd = fs.openSync(tempFile, 'w', 0o600);
  try {
    fs.writeFileSync(fd, json, 'utf8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tempFile, targetPath);
}

function ensureDataStore(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(USERS_FILE)) {
    if (fs.existsSync(USERS_BACKUP_FILE)) {
      try {
        const backupRaw = fs.readFileSync(USERS_BACKUP_FILE, 'utf8');
        const backupParsed = JSON.parse(backupRaw);
        if (Array.isArray(backupParsed)) {
          writeJsonAtomic(USERS_FILE, backupParsed);
        }
      } catch {
        writeJsonAtomic(USERS_FILE, []);
      }
    } else {
      writeJsonAtomic(USERS_FILE, []);
    }
  }
  if (!fs.existsSync(SESSIONS_FILE)) {
    writeJsonAtomic(SESSIONS_FILE, []);
  }
  if (!fs.existsSync(CHALLENGES_FILE)) {
    writeJsonAtomic(CHALLENGES_FILE, []);
  }
  if (!fs.existsSync(ADMIN_FILE)) {
    writeJsonAtomic(ADMIN_FILE, {
      passcodeHash: null,
      salt: null,
      createdAt: null,
      updatedAt: null,
    });
  }
  if (!fs.existsSync(SETTINGS_FILE)) {
    writeJsonAtomic(SETTINGS_FILE, {
      ...DEFAULT_SETTINGS,
      updatedAt: new Date().toISOString(),
    });
  }
  if (!fs.existsSync(ADMIN_AUDIT_FILE)) {
    writeJsonAtomic(ADMIN_AUDIT_FILE, []);
  }
  if (!fs.existsSync(NOTIFICATIONS_FILE)) {
    writeJsonAtomic(NOTIFICATIONS_FILE, []);
  }
}

function readNotifications(): UserNotificationRecord[] {
  ensureDataStore();
  try {
    const raw = fs.readFileSync(NOTIFICATIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UserNotificationRecord[]) : [];
  } catch {
    return [];
  }
}

function writeNotifications(records: UserNotificationRecord[]): void {
  ensureDataStore();
  writeJsonAtomic(NOTIFICATIONS_FILE, records.slice(0, 500));
}

function appendServerNotification(entry: {
  userId: string;
  uid?: string;
  nickname?: string;
  fullPhone?: string;
  title: string;
  body: string;
  type: UserNotificationRecord['type'];
  permissionState?: NotificationPermissionState;
  createdByAdmin: boolean;
}): UserNotificationRecord {
  const current = readNotifications();
  const record: UserNotificationRecord = {
    id: crypto.randomUUID(),
    userId: entry.userId,
    ...(entry.uid ? { uid: entry.uid } : {}),
    ...(entry.nickname ? { nickname: entry.nickname } : {}),
    ...(entry.fullPhone ? { fullPhone: entry.fullPhone } : {}),
    title: entry.title.trim().slice(0, 100),
    body: entry.body.trim().slice(0, 320),
    type: entry.type,
    read: false,
    deliveredToDevice: false,
    permissionState: entry.permissionState || 'default',
    createdByAdmin: entry.createdByAdmin,
    authSource: 'phone',
    createdAt: new Date().toISOString(),
  };
  writeNotifications([record, ...current]);
  return record;
}

function readUsers(): StoredUser[] {
  ensureDataStore();
  try {
    const raw = fs.readFileSync(USERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed;
    }
    throw new Error('Primary users store is not an array');
  } catch (primaryErr) {
    if (fs.existsSync(USERS_BACKUP_FILE)) {
      try {
        const backupRaw = fs.readFileSync(USERS_BACKUP_FILE, 'utf8');
        const backupParsed = JSON.parse(backupRaw);
        if (Array.isArray(backupParsed)) {
          console.warn('Recovered users store from backup snapshot.');
          writeJsonAtomic(USERS_FILE, backupParsed);
          return backupParsed;
        }
      } catch {
        // Fall through
      }
    }
    throw new Error(
      `Failed to safely read user data store: ${
        primaryErr instanceof Error ? primaryErr.message : 'unknown error'
      }`,
    );
  }
}

function writeUsers(users: StoredUser[]): void {
  ensureDataStore();
  if (fs.existsSync(USERS_FILE)) {
    try {
      const prevRaw = fs.readFileSync(USERS_FILE, 'utf8');
      const prevParsed = JSON.parse(prevRaw);
      if (Array.isArray(prevParsed) && prevParsed.length > 0) {
        writeJsonAtomic(USERS_BACKUP_FILE, prevParsed);
      }
    } catch {
      // Do not overwrite good backup if primary is malformed
    }
  }
  writeJsonAtomic(USERS_FILE, users);
}

function normalizeSettings(raw: Partial<SiteSettingsRecord> | null | undefined): SiteSettingsRecord {
  const pa = raw?.paymentAccounts ?? ({} as Partial<SiteSettingsRecord['paymentAccounts']>);
  const lim = raw?.limits ?? ({} as Partial<SiteSettingsRecord['limits']>);
  const giftCodesRaw =
    raw?.giftCodes && typeof raw.giftCodes === 'object' ? raw.giftCodes : DEFAULT_SETTINGS.giftCodes;
  const giftCodes: Record<string, number> = {};
  for (const [k, v] of Object.entries(giftCodesRaw)) {
    const cleanKey = k.trim().toUpperCase();
    const numericVal = Number(v);
    if (/^[A-Z0-9_-]{4,24}$/.test(cleanKey) && Number.isFinite(numericVal) && numericVal > 0) {
      giftCodes[cleanKey] = Number(numericVal.toFixed(2));
    }
  }

  const minDeposit =
    typeof lim.minDeposit === 'number' && Number.isFinite(lim.minDeposit) && lim.minDeposit >= 10
      ? Number(lim.minDeposit.toFixed(0))
      : DEFAULT_SETTINGS.limits.minDeposit;
  const maxDeposit =
    typeof lim.maxDeposit === 'number' &&
    Number.isFinite(lim.maxDeposit) &&
    lim.maxDeposit >= minDeposit
      ? Number(lim.maxDeposit.toFixed(0))
      : DEFAULT_SETTINGS.limits.maxDeposit;
  const minWithdraw =
    typeof lim.minWithdraw === 'number' && Number.isFinite(lim.minWithdraw) && lim.minWithdraw >= 10
      ? Number(lim.minWithdraw.toFixed(0))
      : DEFAULT_SETTINGS.limits.minWithdraw;
  const maxWithdraw =
    typeof lim.maxWithdraw === 'number' &&
    Number.isFinite(lim.maxWithdraw) &&
    lim.maxWithdraw >= minWithdraw
      ? Number(lim.maxWithdraw.toFixed(0))
      : DEFAULT_SETTINGS.limits.maxWithdraw;

  const noticesRaw = Array.isArray(raw?.notices) ? raw.notices : DEFAULT_SETTINGS.notices;
  const notices: SiteNoticeItem[] = noticesRaw
    .filter((item): item is SiteNoticeItem => Boolean(item && typeof item.title === 'string' && typeof item.body === 'string'))
    .slice(0, 10)
    .map((item) => ({
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : crypto.randomUUID(),
      tag: typeof item.tag === 'string' && item.tag.trim() ? item.tag.trim().slice(0, 32) : 'বিজ্ঞপ্তি',
      title: item.title.trim().slice(0, 80),
      body: item.body.trim().slice(0, 280),
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
    }));

  const gcRaw = raw?.gameControls;
  const gameControls: GameControlsConfig = {
    comingSoonMessage:
      typeof gcRaw?.comingSoonMessage === 'string' && gcRaw.comingSoonMessage.trim()
        ? gcRaw.comingSoonMessage.trim().slice(0, 160)
        : DEFAULT_SETTINGS.gameControls.comingSoonMessage,
    maintenanceMode: Boolean(gcRaw?.maintenanceMode),
    maintenanceMessage:
      typeof gcRaw?.maintenanceMessage === 'string' && gcRaw.maintenanceMessage.trim()
        ? gcRaw.maintenanceMessage.trim().slice(0, 200)
        : DEFAULT_SETTINGS.gameControls.maintenanceMessage,
  };

  return {
    paymentAccounts: {
      nagad:
        typeof pa.nagad === 'string' && cleanWalletAccountNumber('nagad', pa.nagad)
          ? cleanWalletAccountNumber('nagad', pa.nagad).slice(0, 64)
          : DEFAULT_SETTINGS.paymentAccounts.nagad,
      bkash:
        typeof pa.bkash === 'string' && cleanWalletAccountNumber('bkash', pa.bkash)
          ? cleanWalletAccountNumber('bkash', pa.bkash).slice(0, 64)
          : DEFAULT_SETTINGS.paymentAccounts.bkash,
      rocket:
        typeof pa.rocket === 'string' && cleanWalletAccountNumber('rocket', pa.rocket)
          ? cleanWalletAccountNumber('rocket', pa.rocket).slice(0, 64)
          : DEFAULT_SETTINGS.paymentAccounts.rocket,
      usdt:
        typeof pa.usdt === 'string' && cleanWalletAccountNumber('usdt', pa.usdt)
          ? cleanWalletAccountNumber('usdt', pa.usdt).slice(0, 80)
          : DEFAULT_SETTINGS.paymentAccounts.usdt,
    },
    giftCodes,
    telegramUrl:
      typeof raw?.telegramUrl === 'string' && /^https?:\/\//i.test(raw.telegramUrl.trim())
        ? raw.telegramUrl.trim().slice(0, 240)
        : DEFAULT_SETTINGS.telegramUrl,
    limits: {
      minDeposit,
      maxDeposit,
      minWithdraw,
      maxWithdraw,
    },
    notices,
    gameControls,
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
}

function readSettings(): SiteSettingsRecord {
  ensureDataStore();
  try {
    const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<SiteSettingsRecord>;
    return normalizeSettings(parsed);
  } catch {
    if (fs.existsSync(SETTINGS_BACKUP_FILE)) {
      try {
        const backupRaw = fs.readFileSync(SETTINGS_BACKUP_FILE, 'utf8');
        const parsed = JSON.parse(backupRaw) as Partial<SiteSettingsRecord>;
        const restored = normalizeSettings(parsed);
        writeJsonAtomic(SETTINGS_FILE, restored);
        return restored;
      } catch {
        // Fall through
      }
    }
    return normalizeSettings(DEFAULT_SETTINGS);
  }
}

function writeSettings(nextSettings: SiteSettingsRecord): SiteSettingsRecord {
  ensureDataStore();
  const normalized = normalizeSettings({
    ...nextSettings,
    updatedAt: new Date().toISOString(),
  });
  if (fs.existsSync(SETTINGS_FILE)) {
    try {
      const prevRaw = fs.readFileSync(SETTINGS_FILE, 'utf8');
      const prevParsed = JSON.parse(prevRaw);
      if (prevParsed && typeof prevParsed === 'object') {
        writeJsonAtomic(SETTINGS_BACKUP_FILE, prevParsed);
      }
    } catch {
      // Ignore malformed backup source
    }
  }
  writeJsonAtomic(SETTINGS_FILE, normalized);
  return normalized;
}

function readAdminConfig(): AdminConfigRecord {
  ensureDataStore();
  try {
    const raw = fs.readFileSync(ADMIN_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AdminConfigRecord>;
    return {
      passcodeHash: typeof parsed.passcodeHash === 'string' ? parsed.passcodeHash : null,
      salt: typeof parsed.salt === 'string' ? parsed.salt : null,
      createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : null,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : null,
    };
  } catch {
    return { passcodeHash: null, salt: null, createdAt: null, updatedAt: null };
  }
}

function writeAdminConfig(config: AdminConfigRecord): void {
  ensureDataStore();
  writeJsonAtomic(ADMIN_FILE, config);
}

function getEnvAdminPasscode(): string | null {
  const raw = process.env.ADMIN_PASSCODE;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length >= 6 ? trimmed : null;
}

function isAdminConfigured(): boolean {
  if (getEnvAdminPasscode() !== null) return true;
  const cfg = readAdminConfig();
  return Boolean(cfg.passcodeHash && cfg.salt);
}

function readAdminAudit(): AdminAuditRecord[] {
  ensureDataStore();
  try {
    const raw = fs.readFileSync(ADMIN_AUDIT_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AdminAuditRecord[]) : [];
  } catch {
    return [];
  }
}

function appendAdminAudit(entry: Omit<AdminAuditRecord, 'id' | 'createdAt'>): void {
  const existing = readAdminAudit();
  const record: AdminAuditRecord = {
    id: crypto.randomUUID(),
    action: entry.action,
    ...(entry.targetUid ? { targetUid: entry.targetUid } : {}),
    ...(entry.targetId ? { targetId: entry.targetId } : {}),
    ...(typeof entry.amount === 'number' ? { amount: Number(entry.amount.toFixed(2)) } : {}),
    note: entry.note,
    createdAt: new Date().toISOString(),
  };
  writeJsonAtomic(ADMIN_AUDIT_FILE, [record, ...existing].slice(0, 500));
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function readSessions(): SessionRecord[] {
  ensureDataStore();
  try {
    const raw = fs.readFileSync(SESSIONS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter(
      (item): item is SessionRecord =>
        Boolean(item) &&
        typeof item.tokenHash === 'string' &&
        typeof item.userId === 'string' &&
        typeof item.expiresAt === 'number' &&
        item.expiresAt > now,
    );
  } catch {
    return [];
  }
}

function writeSessions(sessions: SessionRecord[]): void {
  const now = Date.now();
  const active = sessions.filter((s) => s.expiresAt > now);
  writeJsonAtomic(SESSIONS_FILE, active);
}

function createPersistedSession(userId: string): string {
  const rawToken = `mw_${crypto.randomBytes(32).toString('hex')}`;
  const tokenHash = sha256Hex(rawToken);
  const sessions = readSessions();
  sessions.push({
    tokenHash,
    userId,
    role: 'user',
    expiresAt: Date.now() + TOKEN_TTL_MS,
    createdAt: new Date().toISOString(),
  });
  writeSessions(sessions);
  return rawToken;
}

function createAdminSession(): string {
  const rawToken = `mwadm_${crypto.randomBytes(32).toString('hex')}`;
  const tokenHash = sha256Hex(rawToken);
  const sessions = readSessions();
  sessions.push({
    tokenHash,
    userId: 'admin',
    role: 'admin',
    expiresAt: Date.now() + ADMIN_TOKEN_TTL_MS,
    createdAt: new Date().toISOString(),
  });
  writeSessions(sessions);
  return rawToken;
}

function findSessionUserId(rawToken: string): string | null {
  if (!rawToken || rawToken.length < 16) return null;
  const tokenHash = sha256Hex(rawToken);
  const sessions = readSessions();
  const match = sessions.find(
    (s) => s.tokenHash === tokenHash && s.role !== 'admin' && s.userId !== 'admin',
  );
  return match ? match.userId : null;
}

function isValidAdminSession(rawToken: string): boolean {
  if (!rawToken || rawToken.length < 16) return false;
  const tokenHash = sha256Hex(rawToken);
  const sessions = readSessions();
  return sessions.some(
    (s) => s.tokenHash === tokenHash && s.role === 'admin' && s.userId === 'admin',
  );
}

function revokePersistedSession(rawToken: string): void {
  if (!rawToken) return;
  const tokenHash = sha256Hex(rawToken);
  const sessions = readSessions();
  writeSessions(sessions.filter((s) => s.tokenHash !== tokenHash));
}

function revokeOtherUserSessions(userId: string, keepToken?: string): void {
  const keepHash = keepToken ? sha256Hex(keepToken) : null;
  const sessions = readSessions();
  writeSessions(
    sessions.filter((s) => s.userId !== userId || (keepHash !== null && s.tokenHash === keepHash)),
  );
}

function readConsumedChallenges(): ChallengeConsumptionRecord[] {
  ensureDataStore();
  try {
    const raw = fs.readFileSync(CHALLENGES_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter(
      (c): c is ChallengeConsumptionRecord =>
        Boolean(c) && typeof c.id === 'string' && typeof c.exp === 'number' && c.exp > now,
    );
  } catch {
    return [];
  }
}

function isChallengeConsumed(challengeId: string): boolean {
  return readConsumedChallenges().some((c) => c.id === challengeId);
}

function markChallengeConsumed(challengeId: string, exp: number): void {
  const list = readConsumedChallenges();
  if (!list.some((c) => c.id === challengeId)) {
    list.push({ id: challengeId, exp });
  }
  writeJsonAtomic(CHALLENGES_FILE, list);
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function sanitizePhone(countryCodeRaw: unknown, phoneRaw: unknown): {
  countryCode: string;
  phoneNumber: string;
  fullPhone: string;
} | null {
  if (typeof countryCodeRaw !== 'string' || typeof phoneRaw !== 'string') return null;
  const countryCode = countryCodeRaw.trim();
  if (!/^\+\d{1,4}$/.test(countryCode)) return null;

  const digits = phoneRaw.replace(/[\s\-()]/g, '').replace(/^0+/, '');
  if (!/^\d{6,14}$/.test(digits)) return null;

  return {
    countryCode,
    phoneNumber: digits,
    fullPhone: `${countryCode}${digits}`,
  };
}

function generateUid(existingUsers: StoredUser[]): string {
  const used = new Set(existingUsers.map((u) => u.uid));
  for (let i = 0; i < 20; i++) {
    const candidate = String(crypto.randomInt(10000000, 99999999));
    if (!used.has(candidate)) return candidate;
  }
  return String(Date.now()).slice(-8);
}

function generateInviteCode(existingUsers: StoredUser[]): string {
  const used = new Set(existingUsers.map((u) => u.inviteCode));
  for (let i = 0; i < 20; i++) {
    const candidate = String(crypto.randomInt(10000000000, 99999999999));
    if (!used.has(candidate)) return candidate;
  }
  return crypto.randomBytes(5).toString('hex').toUpperCase();
}

function generateOrderId(prefix: 'RC' | 'WD'): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[crypto.randomInt(0, chars.length)];
  }
  return `${prefix}${yy}${mm}${dd}${crypto.randomInt(10, 99)}${suffix}`;
}

function computeVipTier(turnover: number): string {
  if (turnover >= 20000) return 'VIP2';
  if (turnover >= 5000) return 'VIP1';
  return 'VIP0';
}

function computeLifetimeStats(user: StoredUser): UserLifetimeStats {
  const deposits = Array.isArray(user.deposits) ? user.deposits : [];
  const withdrawals = Array.isArray(user.withdrawals) ? user.withdrawals : [];
  const gameHistory = Array.isArray(user.gameHistory) ? user.gameHistory : [];
  const gifts = Array.isArray(user.giftRedemptions) ? user.giftRedemptions : [];

  const completedDepositSum = deposits
    .filter((d) => d.status === 'completed')
    .reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
  const withdrawnSum = withdrawals.reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
  const giftBonusSum = gifts.reduce((sum, g) => sum + (Number(g.bonusAmount) || 0), 0);

  return {
    totalDeposited: Number(
      (typeof user.lifetimeDeposited === 'number' && Number.isFinite(user.lifetimeDeposited)
        ? user.lifetimeDeposited
        : completedDepositSum
      ).toFixed(2),
    ),
    totalWithdrawn: Number(
      (typeof user.lifetimeWithdrawn === 'number' && Number.isFinite(user.lifetimeWithdrawn)
        ? user.lifetimeWithdrawn
        : withdrawnSum
      ).toFixed(2),
    ),
    totalBet: Number(
      (typeof user.lifetimeBet === 'number' && Number.isFinite(user.lifetimeBet)
        ? user.lifetimeBet
        : gameHistory.reduce((sum, r) => sum + (Number(r.betAmount) || 0), 0)
      ).toFixed(2),
    ),
    totalWon: Number(
      (typeof user.lifetimeWon === 'number' && Number.isFinite(user.lifetimeWon)
        ? user.lifetimeWon
        : gameHistory.reduce((sum, r) => sum + (Number(r.payout) || 0), 0)
      ).toFixed(2),
    ),
    totalBonus: Number(
      (typeof user.lifetimeBonus === 'number' && Number.isFinite(user.lifetimeBonus)
        ? user.lifetimeBonus
        : giftBonusSum
      ).toFixed(2),
    ),
    roundsPlayed:
      typeof user.lifetimeRounds === 'number' && Number.isFinite(user.lifetimeRounds)
        ? user.lifetimeRounds
        : gameHistory.length,
  };
}

function appendBalanceLedger(
  user: StoredUser,
  entry: Omit<BalanceLedgerRecord, 'id' | 'createdAt'> & { createdAt?: string },
): void {
  const existing = Array.isArray(user.balanceLedger) ? user.balanceLedger : [];
  const record: BalanceLedgerRecord = {
    id: crypto.randomUUID(),
    type: entry.type,
    amount: Number(entry.amount.toFixed(2)),
    balanceBefore: Number(entry.balanceBefore.toFixed(2)),
    balanceAfter: Number(entry.balanceAfter.toFixed(2)),
    referenceId: entry.referenceId,
    note: entry.note,
    createdAt: entry.createdAt || new Date().toISOString(),
  };
  user.balanceLedger = [record, ...existing];
}

function toPublicUser(user: StoredUser, allUsers: StoredUser[]): PublicUser {
  const referralCount = allUsers.filter(
    (other) => other.invitedBy && other.invitedBy.toLowerCase() === user.inviteCode.toLowerCase(),
  ).length;
  const qualifiedReferralCount =
    typeof user.qualifiedReferralCount === 'number' && Number.isFinite(user.qualifiedReferralCount)
      ? user.qualifiedReferralCount
      : allUsers.filter(
          (other) =>
            other.invitedBy &&
            other.invitedBy.toLowerCase() === user.inviteCode.toLowerCase() &&
            Array.isArray(other.deposits) &&
            other.deposits.some((d) => d.status === 'completed'),
        ).length;
  const defaultNickname = `Member${user.uid.slice(-6)}`;
  const turnover =
    typeof user.turnover === 'number' && Number.isFinite(user.turnover) ? user.turnover : 0;
  return {
    id: user.id,
    uid: user.uid,
    nickname:
      typeof user.nickname === 'string' && user.nickname.trim()
        ? user.nickname.trim()
        : defaultNickname,
    countryCode: user.countryCode,
    phoneNumber: user.phoneNumber,
    fullPhone: user.fullPhone,
    inviteCode: user.inviteCode,
    invitedBy: user.invitedBy,
    tier:
      typeof user.tier === 'string' && ['VIP0', 'VIP1', 'VIP2'].includes(user.tier)
        ? user.tier
        : computeVipTier(turnover),
    balance: typeof user.balance === 'number' && Number.isFinite(user.balance) ? user.balance : 0,
    wagerRequired:
      typeof user.wagerRequired === 'number' && Number.isFinite(user.wagerRequired)
        ? Math.max(0, Number(user.wagerRequired.toFixed(2)))
        : 0,
    turnover,
    claimedVipLevelBonuses: Array.isArray(user.claimedVipLevelBonuses)
      ? user.claimedVipLevelBonuses
      : [],
    claimedVipMonthlyBonuses: Array.isArray(user.claimedVipMonthlyBonuses)
      ? user.claimedVipMonthlyBonuses
      : [],
    savedAccounts: Array.isArray(user.savedAccounts) ? user.savedAccounts : [],
    claimedReferralTiers: Array.isArray(user.claimedReferralTiers)
      ? user.claimedReferralTiers
      : [],
    referralCount,
    qualifiedReferralCount,
    notificationsReadAt:
      typeof user.notificationsReadAt === 'string' ? user.notificationsReadAt : null,
    notificationPermission: user.notificationPermission || 'default',
    lastNotificationAt:
      typeof user.lastNotificationAt === 'string' ? user.lastNotificationAt : null,
    stats: computeLifetimeStats(user),
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

function parseCookieValue(req: Request, name: string): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader || typeof cookieHeader !== 'string') return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      try {
        return decodeURIComponent(part.slice(eqIdx + 1).trim());
      } catch {
        return part.slice(eqIdx + 1).trim();
      }
    }
  }
  return null;
}

function setPhoneSessionCookie(res: Response, token: string): void {
  res.append(
    'Set-Cookie',
    `${PHONE_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=2592000; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

function clearPhoneSessionCookie(res: Response): void {
  res.append(
    'Set-Cookie',
    `${PHONE_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`,
  );
}

function isCookieCsrfSafe(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD') {
    return true;
  }
  if (req.get('x-maxwin-client') === '1') {
    return true;
  }
  const hostHeader = req.get('x-forwarded-host') || req.get('host') || '';
  const originHeader = req.get('origin') || req.get('referer') || '';
  if (!hostHeader || !originHeader) return false;
  try {
    const parsedOrigin = new URL(originHeader);
    return parsedOrigin.host === hostHeader;
  } catch {
    return false;
  }
}

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedGoogleCerts && cachedGoogleCerts.expiresAt > now) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(5000) });
  if (!resp.ok) {
    throw new Error('Failed to fetch Google public certificates');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedGoogleCerts = {
    certs,
    expiresAt: now + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

async function verifyFirebaseAdminIdToken(
  idToken: string,
): Promise<{ uid: string; email: string } | null> {
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getGooglePublicCerts();
    const cert = certs[header.kid];
    if (!cert) return null;

    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signatureValid = verifier.verify(cert, Buffer.from(sigB64, 'base64url'));
    if (!signatureValid) return null;

    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      typeof payload.sub !== 'string' ||
      !payload.sub ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300 ||
      payload.email_verified !== true ||
      typeof payload.email !== 'string' ||
      payload.email.toLowerCase() !== ADMIN_ALLOWED_EMAIL
    ) {
      return null;
    }

    return { uid: payload.sub, email: payload.email.toLowerCase() };
  } catch {
    return null;
  }
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let usedCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else {
    const cookieToken = parseCookieValue(req, PHONE_COOKIE_NAME);
    if (cookieToken) {
      token = cookieToken;
      usedCookie = true;
    }
  }

  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  if (usedCookie && !isCookieCsrfSafe(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }

  const userId = findSessionUserId(token);
  if (!userId) {
    res.status(401).json({ error: 'Invalid or expired session.' });
    return;
  }
  try {
    const users = readUsers();
    const user = users.find((u) => u.id === userId);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    req.authUser = user;
    req.authToken = token;
    next();
  } catch {
    res.status(500).json({ error: 'Data store unavailable. Please try again.' });
  }
}

async function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }

  if (authHeader.startsWith('Firebase ')) {
    const idToken = authHeader.slice(9).trim();
    const verified = await verifyFirebaseAdminIdToken(idToken);
    if (!verified) {
      res.status(401).json({ error: 'Admin Gmail verification required (mdpc651@gmail.com).' });
      return;
    }
    req.adminEmail = verified.email;
    next();
    return;
  }

  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!isValidAdminSession(token)) {
    res.status(401).json({ error: 'Admin session expired or invalid.' });
    return;
  }
  req.authToken = token;
  next();
}

async function startServer(): Promise<void> {
  ensureDataStore();

  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));

  const CHALLENGE_TTL_MS = 1000 * 60 * 10; // 10 minutes

  function signChallengePayload(parts: string[]): string {
    return base64UrlEncode(
      crypto.createHmac('sha256', SESSION_SECRET).update(parts.join(':')).digest(),
    );
  }

  function verifyHumanToken(token: unknown): { id: string; exp: number } | null {
    if (typeof token !== 'string' || !token.includes('.')) return null;
    const segments = token.split('.');
    if (segments.length !== 3) return null;
    const [challengeId, expStr, sig] = segments;
    const exp = Number(expStr);
    if (!challengeId || !Number.isFinite(exp) || exp < Date.now()) return null;
    if (isChallengeConsumed(challengeId)) return null;

    const expectedSig = signChallengePayload(['verified', challengeId, expStr]);
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    return { id: challengeId, exp };
  }

  // Health check
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // Disk-cached whitelisted media proxy for reliable image loading on restricted networks
  app.get('/api/media', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: 'Invalid URL' });
      return;
    }

    if (parsed.protocol !== 'https:' || !ALLOWED_MEDIA_HOSTS.has(parsed.hostname)) {
      res.status(403).json({ error: 'Host not allowed' });
      return;
    }

    const hashKey = crypto.createHash('sha256').update(parsed.toString()).digest('hex');
    const extMatch = path.extname(parsed.pathname).toLowerCase();
    const safeExt = ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(extMatch)
      ? extMatch
      : '.webp';
    const cacheFile = path.resolve(MEDIA_CACHE_DIR, `${hashKey}${safeExt}`);
    const contentTypeMap: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.webp': 'image/webp',
      '.gif': 'image/gif',
    };

    try {
      if (fs.existsSync(cacheFile) && fs.statSync(cacheFile).size > 100) {
        res.setHeader('Content-Type', contentTypeMap[safeExt] || 'image/webp');
        res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
        res.sendFile(cacheFile);
        return;
      }
    } catch {
      // Proceed to upstream fetch
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const upstream = await fetch(parsed.toString(), {
          headers: {
            Referer: 'https://postimg.cc/',
            'User-Agent': 'Mozilla/5.0',
          },
          signal: AbortSignal.timeout(8000),
        });
        if (!upstream.ok) {
          continue;
        }
        const buf = Buffer.from(await upstream.arrayBuffer());
        if (buf.length < 100) {
          continue;
        }
        try {
          if (!fs.existsSync(MEDIA_CACHE_DIR)) {
            fs.mkdirSync(MEDIA_CACHE_DIR, { recursive: true });
          }
          fs.writeFileSync(cacheFile, buf);
        } catch {
          // Non-fatal cache write failure
        }
        const upstreamType = upstream.headers.get('content-type') || contentTypeMap[safeExt] || 'image/webp';
        res.setHeader('Content-Type', upstreamType);
        res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
        res.send(buf);
        return;
      } catch {
        // Retry once
      }
    }

    res.status(502).json({ error: 'Image temporarily unavailable' });
  });

  // Public site configuration (payment numbers, telegram link, deposit/withdraw limits, notices, game controls)
  app.get('/api/site/config', (_req: Request, res: Response) => {
    const settings = readSettings();
    res.json({
      paymentAccounts: settings.paymentAccounts,
      telegramUrl: settings.telegramUrl,
      limits: settings.limits,
      notices: settings.notices,
      gameControls: settings.gameControls,
    });
  });

  // Issue cryptographic Proof-of-Work challenge for human verification
  app.get('/api/auth/challenge', (_req: Request, res: Response) => {
    const challengeId = crypto.randomUUID();
    const nonce = crypto.randomBytes(12).toString('hex');
    const expiresAt = Date.now() + CHALLENGE_TTL_MS;
    const signature = signChallengePayload(['challenge', challengeId, nonce, String(expiresAt)]);
    res.json({
      challengeId,
      nonce,
      prefix: '00',
      expiresAt,
      signature,
    });
  });

  // Verify solved Proof-of-Work challenge and issue signed verificationToken
  app.post('/api/auth/verify-challenge', (req: Request, res: Response) => {
    const { challengeId, nonce, expiresAt, signature, solution } = req.body ?? {};
    if (
      typeof challengeId !== 'string' ||
      typeof nonce !== 'string' ||
      typeof expiresAt !== 'number' ||
      typeof signature !== 'string' ||
      (typeof solution !== 'string' && typeof solution !== 'number')
    ) {
      res.status(400).json({ error: 'Invalid verification payload.' });
      return;
    }

    if (expiresAt < Date.now() || isChallengeConsumed(challengeId)) {
      res.status(400).json({ error: 'Verification challenge expired. Please retry.' });
      return;
    }

    const expectedSig = signChallengePayload(['challenge', challengeId, nonce, String(expiresAt)]);
    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(400).json({ error: 'Invalid challenge signature.' });
      return;
    }

    const digest = crypto
      .createHash('sha256')
      .update(`${nonce}:${String(solution)}`)
      .digest('hex');

    if (!digest.startsWith('00')) {
      res.status(400).json({ error: 'Challenge verification failed.' });
      return;
    }

    const tokenExp = Date.now() + CHALLENGE_TTL_MS;
    const tokenSig = signChallengePayload(['verified', challengeId, String(tokenExp)]);
    const verificationToken = `${challengeId}.${tokenExp}.${tokenSig}`;
    res.json({ verified: true, verificationToken });
  });

  // Register new account
  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const {
      countryCode,
      phoneNumber,
      password,
      confirmPassword,
      inviteCode,
      agreeTerms,
      verificationToken,
    } = req.body ?? {};

    const verifiedChallenge = verifyHumanToken(verificationToken);
    if (!verifiedChallenge) {
      res.status(400).json({
        error: 'Security verification expired or invalid. Please verify again.',
      });
      return;
    }

    const normalized = sanitizePhone(countryCode, phoneNumber);
    if (!normalized) {
      res.status(400).json({
        error: 'Please enter a valid phone number (6-14 digits) and country code.',
      });
      return;
    }

    if (typeof password !== 'string' || password.length < 6 || password.length > 72) {
      res.status(400).json({
        error: 'Password must be between 6 and 72 characters.',
      });
      return;
    }

    if (password !== confirmPassword) {
      res.status(400).json({
        error: 'Passwords do not match.',
      });
      return;
    }

    if (agreeTerms !== true) {
      res.status(400).json({
        error: 'Please accept the Privacy Agreement to continue.',
      });
      return;
    }

    let cleanedInviteCode: string | null = null;
    if (typeof inviteCode === 'string' && inviteCode.trim().length > 0) {
      const trimmed = inviteCode.trim();
      if (!/^[a-zA-Z0-9_-]{4,24}$/.test(trimmed)) {
        res.status(400).json({
          error: 'Invitation code must be 4-24 alphanumeric characters.',
        });
        return;
      }
      cleanedInviteCode = trimmed;
    }

    await runLocked(() => {
      const users = readUsers();
      const existing = users.find((u) => u.fullPhone === normalized.fullPhone);
      if (existing) {
        res.status(409).json({
          error: 'This phone number is already registered. Please log in.',
        });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = hashPassword(password, salt);
      const now = new Date().toISOString();

      const newUid = generateUid(users);
      const newUser: StoredUser = {
        id: crypto.randomUUID(),
        uid: newUid,
        nickname: `Member${newUid.slice(-6)}`,
        countryCode: normalized.countryCode,
        phoneNumber: normalized.phoneNumber,
        fullPhone: normalized.fullPhone,
        passwordHash,
        salt,
        inviteCode: generateInviteCode(users),
        invitedBy: cleanedInviteCode,
        tier: 'VIP0',
        balance: 0,
        wagerRequired: 0,
        turnover: 0,
        lifetimeDeposited: 0,
        lifetimeWithdrawn: 0,
        lifetimeBet: 0,
        lifetimeWon: 0,
        lifetimeBonus: 0,
        lifetimeRounds: 0,
        notificationsReadAt: null,
        deposits: [],
        withdrawals: [],
        savedAccounts: [],
        claimedReferralTiers: [],
        gameHistory: [],
        giftRedemptions: [],
        balanceLedger: [],
        createdAt: now,
        lastLoginAt: now,
      };

      users.push(newUser);
      writeUsers(users);
      markChallengeConsumed(verifiedChallenge.id, verifiedChallenge.exp);

      const token = createPersistedSession(newUser.id);
      setPhoneSessionCookie(res, token);
      res.status(201).json({
        token,
        user: toPublicUser(newUser, users),
      });
    });
  });

  // Login with phone number and password
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const { countryCode, phoneNumber, password, verificationToken } = req.body ?? {};

    const verifiedChallenge = verifyHumanToken(verificationToken);
    if (!verifiedChallenge) {
      res.status(400).json({
        error: 'Security verification expired or invalid. Please verify again.',
      });
      return;
    }

    const normalized = sanitizePhone(countryCode, phoneNumber);
    if (!normalized) {
      res.status(400).json({
        error: 'Please enter a valid phone number and country code.',
      });
      return;
    }

    if (typeof password !== 'string' || password.length === 0 || password.length > 72) {
      res.status(400).json({
        error: 'Please enter your password.',
      });
      return;
    }

    await runLocked(() => {
      const users = readUsers();
      const userIndex = users.findIndex((u) => u.fullPhone === normalized.fullPhone);
      if (userIndex === -1) {
        res.status(401).json({
          error: 'Incorrect phone number or password.',
        });
        return;
      }

      const user = users[userIndex];
      if (!verifyPassword(password, user.salt, user.passwordHash)) {
        res.status(401).json({
          error: 'Incorrect phone number or password.',
        });
        return;
      }

      user.lastLoginAt = new Date().toISOString();
      users[userIndex] = user;
      writeUsers(users);
      markChallengeConsumed(verifiedChallenge.id, verifiedChallenge.exp);

      const token = createPersistedSession(user.id);
      setPhoneSessionCookie(res, token);
      res.json({
        token,
        user: toPublicUser(user, users),
      });
    });
  });

  // Silent session probe via HttpOnly cookie (returns 200 even when logged out)
  app.get('/api/auth/session', (req: Request, res: Response) => {
    const cookieToken = parseCookieValue(req, PHONE_COOKIE_NAME);
    const authHeader = req.headers.authorization;
    const rawToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : cookieToken;

    if (!rawToken) {
      res.json({ authenticated: false, user: null });
      return;
    }

    const userId = findSessionUserId(rawToken);
    if (!userId) {
      clearPhoneSessionCookie(res);
      res.json({ authenticated: false, user: null });
      return;
    }

    try {
      const users = readUsers();
      const freshUser = users.find((u) => u.id === userId);
      if (!freshUser) {
        clearPhoneSessionCookie(res);
        res.json({ authenticated: false, user: null });
        return;
      }
      res.json({
        authenticated: true,
        authMode: 'phone',
        user: toPublicUser(freshUser, users),
      });
    } catch {
      res.json({ authenticated: false, user: null });
    }
  });

  // Get authenticated user profile
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const users = readUsers();
    const freshUser = users.find((u) => u.id === req.authUser!.id) || req.authUser!;
    res.json({
      authMode: 'phone',
      user: toPublicUser(freshUser, users),
    });
  });

  // Update authenticated user nickname
  app.patch('/api/auth/profile', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { nickname } = req.body ?? {};
    const cleanNickname = typeof nickname === 'string' ? nickname.trim() : '';
    if (!/^[a-zA-Z0-9_\-. ]{2,24}$/.test(cleanNickname)) {
      res.status(400).json({ error: 'Nickname must be 2-24 valid characters.' });
      return;
    }

    await runLocked(() => {
      const users = readUsers();
      const idx = users.findIndex((u) => u.id === req.authUser!.id);
      if (idx === -1) {
        res.status(401).json({ error: 'Account not found.' });
        return;
      }
      users[idx].nickname = cleanNickname;
      writeUsers(users);
      res.json({ user: toPublicUser(users[idx], users) });
    });
  });

  // Get notifications for authenticated phone user
  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const all = readNotifications();
    const mine = all.filter(
      (n) => n.userId === req.authUser!.id || n.userId === 'ALL',
    );
    res.json({ notifications: mine.slice(0, 80) });
  });

  // Sync device OS notification permission & delivery confirmation
  app.post(
    '/api/notifications/sync-device',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const allowedStates = new Set<NotificationPermissionState>([
        'granted',
        'denied',
        'default',
        'unsupported',
      ]);
      const permRaw = req.body?.permissionState;
      const permissionState: NotificationPermissionState = allowedStates.has(permRaw)
        ? permRaw
        : 'default';
      const deliveredIds = Array.isArray(req.body?.deliveredIds)
        ? req.body.deliveredIds.filter((id: unknown): id is string => typeof id === 'string')
        : [];
      const deliveredSet = new Set(deliveredIds);

      await runLocked(() => {
        const users = readUsers();
        const idx = users.findIndex((u) => u.id === req.authUser!.id);
        if (idx === -1) {
          res.status(401).json({ error: 'Account not found.' });
          return;
        }
        const now = new Date().toISOString();
        users[idx].notificationPermission = permissionState;
        if (deliveredSet.size > 0) {
          users[idx].lastNotificationAt = now;
        }
        writeUsers(users);

        if (deliveredSet.size > 0) {
          const allNotifs = readNotifications();
          let changed = false;
          const updated = allNotifs.map((n) => {
            if (
              deliveredSet.has(n.id) &&
              (n.userId === req.authUser!.id || n.userId === 'ALL')
            ) {
              changed = true;
              return {
                ...n,
                deliveredToDevice: true,
                permissionState,
              };
            }
            return n;
          });
          if (changed) {
            writeNotifications(updated);
          }
        }

        res.json({
          ok: true,
          permissionState,
          user: toPublicUser(users[idx], users),
        });
      });
    },
  );

  // Mark notifications as read and persist timestamp
  app.patch(
    '/api/notifications/read',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      await runLocked(() => {
        const users = readUsers();
        const idx = users.findIndex((u) => u.id === req.authUser!.id);
        if (idx === -1) {
          res.status(401).json({ error: 'Account not found.' });
          return;
        }
        users[idx].notificationsReadAt = new Date().toISOString();
        writeUsers(users);

        const allNotifs = readNotifications();
        const updatedNotifs = allNotifs.map((n) =>
          n.userId === users[idx].id ? { ...n, read: true } : n,
        );
        writeNotifications(updatedNotifs);

        res.json({ ok: true, user: toPublicUser(users[idx], users) });
      });
    },
  );

  // Update authenticated user password and revoke other sessions
  app.patch('/api/auth/password', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { currentPassword, newPassword, confirmNewPassword } = req.body ?? {};
    if (typeof currentPassword !== 'string' || currentPassword.length === 0) {
      res.status(400).json({ error: 'Please enter your current password.' });
      return;
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6 || newPassword.length > 72) {
      res.status(400).json({ error: 'New password must be between 6 and 72 characters.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      res.status(400).json({ error: 'New passwords do not match.' });
      return;
    }

    await runLocked(() => {
      const users = readUsers();
      const idx = users.findIndex((u) => u.id === req.authUser!.id);
      if (idx === -1) {
        res.status(401).json({ error: 'Account not found.' });
        return;
      }

      if (!verifyPassword(currentPassword, users[idx].salt, users[idx].passwordHash)) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }

      const nextSalt = crypto.randomBytes(16).toString('hex');
      users[idx].salt = nextSalt;
      users[idx].passwordHash = hashPassword(newPassword, nextSalt);
      writeUsers(users);
      revokeOtherUserSessions(users[idx].id, req.authToken);

      res.json({ ok: true, user: toPublicUser(users[idx], users) });
    });
  });

  // Get authenticated user wallet balance, saved withdrawal numbers, & full history + ledger
  app.get('/api/wallet', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const user = req.authUser!;
    const balance =
      typeof user.balance === 'number' && Number.isFinite(user.balance) ? user.balance : 0;
    const wagerRequired =
      typeof user.wagerRequired === 'number' && Number.isFinite(user.wagerRequired)
        ? Math.max(0, Number(user.wagerRequired.toFixed(2)))
        : 0;
    const deposits = Array.isArray(user.deposits) ? user.deposits : [];
    const withdrawals = Array.isArray(user.withdrawals) ? user.withdrawals : [];
    const savedAccounts = Array.isArray(user.savedAccounts) ? user.savedAccounts : [];
    const gameHistory = Array.isArray(user.gameHistory) ? user.gameHistory : [];
    const giftRedemptions = Array.isArray(user.giftRedemptions) ? user.giftRedemptions : [];
    const balanceLedger = Array.isArray(user.balanceLedger) ? user.balanceLedger : [];
    const stats = computeLifetimeStats(user);
    res.json({
      balance,
      wagerRequired,
      deposits,
      withdrawals,
      savedAccounts,
      gameHistory,
      giftRedemptions,
      balanceLedger,
      stats,
    });
  });

  // Save/bind a withdrawal wallet number directly
  app.post('/api/wallet/accounts', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { method, accountHolder, accountNumber } = req.body ?? {};
    const allowedMethods = new Set<DepositMethod>(['bkash', 'nagad', 'rocket', 'usdt']);

    if (typeof method !== 'string' || !allowedMethods.has(method as DepositMethod)) {
      res.status(400).json({ error: 'Please select a valid wallet type.' });
      return;
    }

    const cleanHolder =
      typeof accountHolder === 'string' ? accountHolder.trim().slice(0, 40) : '';
    if (!/^[a-zA-Z0-9_\-. ]{2,40}$/.test(cleanHolder)) {
      res.status(400).json({ error: 'Please enter a valid account holder name (2-40 characters).' });
      return;
    }

    const rawCleanNumber =
      typeof accountNumber === 'string' ? accountNumber.trim().slice(0, 48) : '';
    const cleanNumber = cleanWalletAccountNumber(method as DepositMethod, rawCleanNumber);
    if (!/^[a-zA-Z0-9+\-_\s]{5,48}$/.test(cleanNumber)) {
      res.status(400).json({ error: 'Please enter a valid wallet or account number.' });
      return;
    }

    await runLocked(() => {
      const users = readUsers();
      const idx = users.findIndex((u) => u.id === req.authUser!.id);
      if (idx === -1) {
        res.status(401).json({ error: 'Account not found.' });
        return;
      }

      const existingAccounts = Array.isArray(users[idx].savedAccounts) ? users[idx].savedAccounts! : [];
      const duplicate = existingAccounts.find(
        (acc) =>
          acc.method === method &&
          acc.accountNumber.replace(/\s+/g, '') === cleanNumber.replace(/\s+/g, ''),
      );

      let savedAccount: SavedWithdrawAccount;
      let nextAccounts: SavedWithdrawAccount[];

      if (duplicate) {
        savedAccount = {
          ...duplicate,
          accountHolder: cleanHolder,
        };
        nextAccounts = [
          savedAccount,
          ...existingAccounts.filter((acc) => acc.id !== duplicate.id),
        ];
      } else {
        savedAccount = {
          id: crypto.randomUUID(),
          method: method as DepositMethod,
          accountHolder: cleanHolder,
          accountNumber: cleanNumber,
          createdAt: new Date().toISOString(),
        };
        nextAccounts = [savedAccount, ...existingAccounts].slice(0, 10);
      }

      users[idx].savedAccounts = nextAccounts;
      writeUsers(users);

      res.status(201).json({
        savedAccount,
        savedAccounts: nextAccounts,
        user: toPublicUser(users[idx], users),
      });
    });
  });

  // Remove a saved withdrawal wallet number
  app.delete(
    '/api/wallet/accounts/:id',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const accountId = String(req.params.id || '');
      await runLocked(() => {
        const users = readUsers();
        const idx = users.findIndex((u) => u.id === req.authUser!.id);
        if (idx === -1) {
          res.status(401).json({ error: 'Account not found.' });
          return;
        }

        const existingAccounts = Array.isArray(users[idx].savedAccounts)
          ? users[idx].savedAccounts!
          : [];
        const nextAccounts = existingAccounts.filter((acc) => acc.id !== accountId);
        users[idx].savedAccounts = nextAccounts;
        writeUsers(users);

        res.json({
          savedAccounts: nextAccounts,
          user: toPublicUser(users[idx], users),
        });
      });
    },
  );

  // Create a pending (To be paid) deposit order when user clicks Pay now
  app.post(
    '/api/wallet/deposit/order',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const { amount, method } = req.body ?? {};
      const allowedMethods = new Set<DepositMethod>(['bkash', 'nagad']);

      if (typeof method !== 'string' || !allowedMethods.has(method as DepositMethod)) {
        res.status(400).json({ error: 'Please select Nagad or bKash for deposit.' });
        return;
      }

      const settings = readSettings();
      const minForMethod =
        method === 'bkash'
          ? Math.max(500, settings.limits.minDeposit)
          : Math.max(100, settings.limits.minDeposit);
      const numericAmount = typeof amount === 'number' ? amount : Number(amount);
      if (
        !Number.isFinite(numericAmount) ||
        numericAmount < minForMethod ||
        numericAmount > settings.limits.maxDeposit
      ) {
        res.status(400).json({
          error:
            method === 'bkash'
              ? `bKash deposit must be between ৳${minForMethod.toLocaleString('en-US')} and ৳${settings.limits.maxDeposit.toLocaleString('en-US')}.`
              : `Nagad deposit must be between ৳${minForMethod.toLocaleString('en-US')} and ৳${settings.limits.maxDeposit.toLocaleString('en-US')}.`,
        });
        return;
      }

      await runLocked(() => {
        const users = readUsers();
        const idx = users.findIndex((u) => u.id === req.authUser!.id);
        if (idx === -1) {
          res.status(401).json({ error: 'Account not found.' });
          return;
        }

        const currentBalance =
          typeof users[idx].balance === 'number' && Number.isFinite(users[idx].balance)
            ? users[idx].balance!
            : 0;
        const baseAmount = Number(numericAmount.toFixed(2));
        const createdAt = new Date().toISOString();
        const record: DepositRecord = {
          id: crypto.randomUUID(),
          orderId: generateOrderId('RC'),
          amount: baseAmount,
          bonusAmount: 0,
          method: method as DepositMethod,
          accountNumber: '',
          txId: '',
          status: 'to_be_paid',
          createdAt,
        };

        const existingDeposits = Array.isArray(users[idx].deposits) ? users[idx].deposits! : [];
        users[idx].deposits = [record, ...existingDeposits];
        appendBalanceLedger(users[idx], {
          type: 'deposit_order',
          amount: 0,
          balanceBefore: currentBalance,
          balanceAfter: currentBalance,
          referenceId: record.orderId,
          note: `Deposit order created (${method.toUpperCase()} ৳${baseAmount.toLocaleString('en-US')})`,
          createdAt,
        });
        writeUsers(users);

        res.status(201).json({
          balance: currentBalance,
          deposit: record,
          deposits: users[idx].deposits,
          withdrawals: Array.isArray(users[idx].withdrawals) ? users[idx].withdrawals : [],
          savedAccounts: Array.isArray(users[idx].savedAccounts) ? users[idx].savedAccounts : [],
          balanceLedger: users[idx].balanceLedger,
          user: toPublicUser(users[idx], users),
        });
      });
    },
  );

  // Submit receipt (TrxID + optional sender wallet) for a pending deposit order -> status becomes Pending
  app.post(
    '/api/wallet/deposit/:id/receipt',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const orderRecordId = String(req.params.id || '');
      const { accountNumber, txId } = req.body ?? {};

      const rawCleanAccount =
        typeof accountNumber === 'string' ? accountNumber.trim().slice(0, 40) : '';
      const cleanAccount = rawCleanAccount.replace(/[\s-]+/g, '');
      if (cleanAccount.length > 0 && !/^[a-zA-Z0-9+\-_\s]{4,40}$/.test(cleanAccount)) {
        res.status(400).json({ error: 'Please enter a valid sender wallet number.' });
        return;
      }

      const cleanTxId = typeof txId === 'string' ? txId.trim().toUpperCase().slice(0, 40) : '';
      if (!/^[A-Z0-9\-_]{4,40}$/.test(cleanTxId)) {
        res.status(400).json({ error: 'Please enter a valid Transaction ID (4-40 characters).' });
        return;
      }

      await runLocked(() => {
        const users = readUsers();
        const idx = users.findIndex((u) => u.id === req.authUser!.id);
        if (idx === -1) {
          res.status(401).json({ error: 'Account not found.' });
          return;
        }

        const existingDeposits = Array.isArray(users[idx].deposits) ? users[idx].deposits! : [];
        const depIdx = existingDeposits.findIndex((d) => d.id === orderRecordId);
        if (depIdx === -1) {
          res.status(404).json({ error: 'Deposit order not found.' });
          return;
        }

        if (existingDeposits[depIdx].status === 'completed') {
          res.status(400).json({ error: 'This deposit has already been completed.' });
          return;
        }

        const duplicateTx = users.some((u) =>
          (Array.isArray(u.deposits) ? u.deposits : []).some(
            (d) =>
              d.id !== orderRecordId &&
              d.txId &&
              d.txId.toUpperCase() === cleanTxId &&
              d.status !== 'rejected',
          ),
        );
        if (duplicateTx) {
          res.status(400).json({ error: 'This Transaction ID (TrxID) has already been submitted.' });
          return;
        }

        const currentBalance =
          typeof users[idx].balance === 'number' && Number.isFinite(users[idx].balance)
            ? users[idx].balance!
            : 0;

        const updatedRecord: DepositRecord = {
          ...existingDeposits[depIdx],
          accountNumber: cleanAccount || existingDeposits[depIdx].accountNumber || '',
          txId: cleanTxId,
          status: 'pending',
        };

        const nextDeposits = [...existingDeposits];
        nextDeposits[depIdx] = updatedRecord;
        users[idx].deposits = nextDeposits;
        appendBalanceLedger(users[idx], {
          type: 'deposit_receipt',
          amount: 0,
          balanceBefore: currentBalance,
          balanceAfter: currentBalance,
          referenceId: updatedRecord.orderId,
          note: `Receipt submitted (${cleanTxId}) — pending verification`,
        });
        writeUsers(users);

        res.json({
          balance: currentBalance,
          deposit: updatedRecord,
          deposits: nextDeposits,
          withdrawals: Array.isArray(users[idx].withdrawals) ? users[idx].withdrawals : [],
          savedAccounts: Array.isArray(users[idx].savedAccounts) ? users[idx].savedAccounts : [],
          balanceLedger: users[idx].balanceLedger,
          user: toPublicUser(users[idx], users),
        });
      });
    },
  );

  // Submit authenticated deposit request directly -> stored as Pending for verification
  app.post('/api/wallet/deposit', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { amount, method, accountNumber, txId } = req.body ?? {};
    const allowedMethods = new Set<DepositMethod>(['bkash', 'nagad']);

    if (typeof method !== 'string' || !allowedMethods.has(method as DepositMethod)) {
      res.status(400).json({ error: 'Please select Nagad or bKash for deposit.' });
      return;
    }

    const settings = readSettings();
    const minForMethod =
      method === 'bkash'
        ? Math.max(500, settings.limits.minDeposit)
        : Math.max(100, settings.limits.minDeposit);
    const numericAmount = typeof amount === 'number' ? amount : Number(amount);
    if (
      !Number.isFinite(numericAmount) ||
      numericAmount < minForMethod ||
      numericAmount > settings.limits.maxDeposit
    ) {
      res.status(400).json({
        error:
          method === 'bkash'
            ? `bKash deposit must be between ৳${minForMethod.toLocaleString('en-US')} and ৳${settings.limits.maxDeposit.toLocaleString('en-US')}.`
            : `Nagad deposit must be between ৳${minForMethod.toLocaleString('en-US')} and ৳${settings.limits.maxDeposit.toLocaleString('en-US')}.`,
      });
      return;
    }

    const rawCleanAccount =
      typeof accountNumber === 'string' ? accountNumber.trim().slice(0, 40) : '';
    const cleanAccount = rawCleanAccount.replace(/[\s-]+/g, '');
    if (cleanAccount.length > 0 && !/^[a-zA-Z0-9+\-_\s]{4,40}$/.test(cleanAccount)) {
      res.status(400).json({ error: 'Please enter a valid sender wallet number.' });
      return;
    }

    const cleanTxId = typeof txId === 'string' ? txId.trim().toUpperCase().slice(0, 40) : '';
    if (!/^[A-Z0-9\-_]{4,40}$/.test(cleanTxId)) {
      res.status(400).json({ error: 'Please enter a valid Transaction ID (4-40 characters).' });
      return;
    }

    await runLocked(() => {
      const users = readUsers();
      const idx = users.findIndex((u) => u.id === req.authUser!.id);
      if (idx === -1) {
        res.status(401).json({ error: 'Account not found.' });
        return;
      }

      const duplicateTx = users.some((u) =>
        (Array.isArray(u.deposits) ? u.deposits : []).some(
          (d) =>
            d.txId &&
            d.txId.toUpperCase() === cleanTxId &&
            d.status !== 'rejected',
        ),
      );
      if (duplicateTx) {
        res.status(400).json({ error: 'This Transaction ID (TrxID) has already been submitted.' });
        return;
      }

      const currentBalance =
        typeof users[idx].balance === 'number' && Number.isFinite(users[idx].balance)
          ? users[idx].balance!
          : 0;
      const baseAmount = Number(numericAmount.toFixed(2));
      const createdAt = new Date().toISOString();

      const record: DepositRecord = {
        id: crypto.randomUUID(),
        orderId: generateOrderId('RC'),
        amount: baseAmount,
        bonusAmount: 0,
        method: method as DepositMethod,
        accountNumber: cleanAccount,
        txId: cleanTxId,
        status: 'pending',
        createdAt,
      };

      const existingDeposits = Array.isArray(users[idx].deposits) ? users[idx].deposits! : [];
      users[idx].deposits = [record, ...existingDeposits];
      appendBalanceLedger(users[idx], {
        type: 'deposit_receipt',
        amount: 0,
        balanceBefore: currentBalance,
        balanceAfter: currentBalance,
        referenceId: record.orderId,
        note: `Deposit submitted (${cleanTxId}) — pending verification`,
        createdAt,
      });
      writeUsers(users);

      res.status(201).json({
        balance: currentBalance,
        bonusAmount: 0,
        deposit: record,
        deposits: users[idx].deposits,
        withdrawals: Array.isArray(users[idx].withdrawals) ? users[idx].withdrawals : [],
        savedAccounts: Array.isArray(users[idx].savedAccounts) ? users[idx].savedAccounts : [],
        balanceLedger: users[idx].balanceLedger,
        user: toPublicUser(users[idx], users),
      });
    });
  });

  // Submit authenticated withdraw request -> holds funds, writes immutable ledger & stores full history
  app.post('/api/wallet/withdraw', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { amount, method, accountNumber, savedAccountId } = req.body ?? {};
    const allowedMethods = new Set<DepositMethod>(['bkash', 'nagad', 'rocket', 'usdt']);

    await runLocked(() => {
      const users = readUsers();
      const idx = users.findIndex((u) => u.id === req.authUser!.id);
      if (idx === -1) {
        res.status(401).json({ error: 'Account not found.' });
        return;
      }

      const savedAccounts = Array.isArray(users[idx].savedAccounts)
        ? users[idx].savedAccounts!
        : [];
      const matchedSaved =
        typeof savedAccountId === 'string' && savedAccountId
          ? savedAccounts.find((acc) => acc.id === savedAccountId)
          : undefined;

      const resolvedMethod = matchedSaved ? matchedSaved.method : method;
      if (
        typeof resolvedMethod !== 'string' ||
        !allowedMethods.has(resolvedMethod as DepositMethod)
      ) {
        res.status(400).json({ error: 'Please select a valid withdrawal method.' });
        return;
      }

      const settings = readSettings();
      const numericAmount = typeof amount === 'number' ? amount : Number(amount);
      if (
        !Number.isFinite(numericAmount) ||
        numericAmount < settings.limits.minWithdraw ||
        numericAmount > settings.limits.maxWithdraw
      ) {
        res.status(400).json({
          error: `Withdrawal amount must be between ${settings.limits.minWithdraw.toLocaleString('en-US')} and ${settings.limits.maxWithdraw.toLocaleString('en-US')}.`,
        });
        return;
      }

      const rawAccount = matchedSaved ? matchedSaved.accountNumber : accountNumber;
      const cleanAccount =
        typeof rawAccount === 'string'
          ? cleanWalletAccountNumber(resolvedMethod as DepositMethod, rawAccount).slice(0, 48)
          : '';
      if (!/^[a-zA-Z0-9+\-_\s]{5,48}$/.test(cleanAccount)) {
        res.status(400).json({ error: 'Please bind and select a valid withdrawal wallet number.' });
        return;
      }

      const currentBalance =
        typeof users[idx].balance === 'number' && Number.isFinite(users[idx].balance)
          ? users[idx].balance!
          : 0;
      const currentWagerRequired =
        typeof users[idx].wagerRequired === 'number' && Number.isFinite(users[idx].wagerRequired)
          ? Math.max(0, Number(users[idx].wagerRequired!.toFixed(2)))
          : 0;

      if (currentWagerRequired > 0) {
        res.status(400).json({
          error: `Remaining wager required to withdraw: ৳${currentWagerRequired.toFixed(2)}`,
        });
        return;
      }

      const debitAmount = Number(numericAmount.toFixed(2));
      if (debitAmount > currentBalance) {
        res.status(400).json({ error: 'Insufficient balance for withdrawal.' });
        return;
      }

      const nextBalance = Number((currentBalance - debitAmount).toFixed(2));
      const createdAt = new Date().toISOString();
      const record: WithdrawRecord = {
        id: crypto.randomUUID(),
        orderId: generateOrderId('WD'),
        amount: debitAmount,
        method: resolvedMethod as DepositMethod,
        accountNumber: cleanAccount,
        status: 'pending',
        createdAt,
      };

      const existingWithdrawals = Array.isArray(users[idx].withdrawals)
        ? users[idx].withdrawals!
        : [];
      const prevStats = computeLifetimeStats(users[idx]);
      users[idx].balance = nextBalance;
      users[idx].lifetimeWithdrawn = Number((prevStats.totalWithdrawn + debitAmount).toFixed(2));
      users[idx].withdrawals = [record, ...existingWithdrawals];
      appendBalanceLedger(users[idx], {
        type: 'withdraw_hold',
        amount: -debitAmount,
        balanceBefore: currentBalance,
        balanceAfter: nextBalance,
        referenceId: record.orderId,
        note: `Withdrawal request (${resolvedMethod.toUpperCase()})`,
        createdAt,
      });
      writeUsers(users);

      res.status(201).json({
        balance: nextBalance,
        wagerRequired: currentWagerRequired,
        withdrawal: record,
        deposits: Array.isArray(users[idx].deposits) ? users[idx].deposits : [],
        withdrawals: users[idx].withdrawals,
        savedAccounts,
        balanceLedger: users[idx].balanceLedger,
        user: toPublicUser(users[idx], users),
      });
    });
  });

  // Referral reward tiers matching Invitation Rewards chest progression
  const REFERRAL_CHEST_TIERS: Record<number, number> = {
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

  function buildReferralSummary(currentUser: StoredUser, allUsers: StoredUser[]) {
    const code = currentUser.inviteCode.toLowerCase();
    const invitedUsers = allUsers.filter(
      (other) => other.invitedBy && other.invitedBy.toLowerCase() === code,
    );

    let totalDeposit = 0;
    let totalTurnover = 0;
    let qualifiedDepositors = 0;

    const referrals = invitedUsers
      .map((member) => {
        const depositsArr = Array.isArray(member.deposits) ? member.deposits : [];
        // Only count real completed deposits as qualified deposit amounts
        const memberDeposit = Number(
          depositsArr
            .filter((d) => d.status === 'completed')
            .reduce((sum, d) => sum + (Number(d.amount) || 0), 0)
            .toFixed(2),
        );
        const memberTurnover =
          typeof member.turnover === 'number' && Number.isFinite(member.turnover)
            ? Number(member.turnover.toFixed(2))
            : 0;
        const hasDeposited = memberDeposit > 0;
        if (hasDeposited) qualifiedDepositors += 1;
        totalDeposit += memberDeposit;
        totalTurnover += memberTurnover;
        const nickname =
          typeof member.nickname === 'string' && member.nickname.trim()
            ? member.nickname.trim()
            : `Member${member.uid.slice(-6)}`;
        return {
          uid: member.uid,
          nickname,
          totalDeposit: memberDeposit,
          turnover: memberTurnover,
          hasDeposited,
          createdAt: member.createdAt,
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return {
      totalInvited: invitedUsers.length,
      qualifiedDepositors,
      totalDeposit: Number(totalDeposit.toFixed(2)),
      totalTurnover: Number(totalTurnover.toFixed(2)),
      claimedTiers: Array.isArray(currentUser.claimedReferralTiers)
        ? currentUser.claimedReferralTiers
        : [],
      referrals,
    };
  }

  // Get referral stats, invited users completed deposit & turnover totals
  app.get('/api/referral/summary', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const allUsers = readUsers();
    const freshUser = allUsers.find((u) => u.id === req.authUser!.id) || req.authUser!;
    res.json(buildReferralSummary(freshUser, allUsers));
  });

  // Check whether a given UID signed up using the logged-in user's referral code
  app.get('/api/referral/check-uid', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const rawUid = typeof req.query.uid === 'string' ? req.query.uid.trim() : '';
    if (!/^\d{4,12}$/.test(rawUid)) {
      res.status(400).json({ error: 'Please enter a valid numeric UID.' });
      return;
    }

    const allUsers = readUsers();
    const currentUser = allUsers.find((u) => u.id === req.authUser!.id) || req.authUser!;
    const target = allUsers.find((u) => u.uid === rawUid);

    if (!target) {
      res.json({ found: false, isMyReferral: false });
      return;
    }

    const isMyReferral =
      Boolean(target.invitedBy) &&
      target.invitedBy!.toLowerCase() === currentUser.inviteCode.toLowerCase();

    if (!isMyReferral) {
      res.json({ found: true, isMyReferral: false });
      return;
    }

    const depositsArr = Array.isArray(target.deposits) ? target.deposits : [];
    const memberDeposit = Number(
      depositsArr
        .filter((d) => d.status === 'completed')
        .reduce((sum, d) => sum + (Number(d.amount) || 0), 0)
        .toFixed(2),
    );
    const memberTurnover =
      typeof target.turnover === 'number' && Number.isFinite(target.turnover)
        ? Number(target.turnover.toFixed(2))
        : 0;
    const nickname =
      typeof target.nickname === 'string' && target.nickname.trim()
        ? target.nickname.trim()
        : `Member${target.uid.slice(-6)}`;

    res.json({
      found: true,
      isMyReferral: true,
      member: {
        uid: target.uid,
        nickname,
        totalDeposit: memberDeposit,
        turnover: memberTurnover,
        hasDeposited: memberDeposit > 0,
        createdAt: target.createdAt,
      },
    });
  });

  // Open an unlocked Invitation Rewards chest and credit bonus to user's balance
  app.post(
    '/api/referral/claim-chest',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const targetCount = Number(req.body?.targetCount);
      const bonusAmount = REFERRAL_CHEST_TIERS[targetCount];

      if (!Number.isFinite(targetCount) || typeof bonusAmount !== 'number') {
        res.status(400).json({ error: 'Invalid invitation reward chest.' });
        return;
      }

      await runLocked(() => {
        const users = readUsers();
        const idx = users.findIndex((u) => u.id === req.authUser!.id);
        if (idx === -1) {
          res.status(401).json({ error: 'Account not found.' });
          return;
        }

        const summary = buildReferralSummary(users[idx], users);
        if (summary.qualifiedDepositors < targetCount) {
          res.status(400).json({
            error: `Need ${targetCount - summary.qualifiedDepositors} more depositing referral(s) to open this box.`,
          });
          return;
        }

        const existingClaimed = Array.isArray(users[idx].claimedReferralTiers)
          ? users[idx].claimedReferralTiers!
          : [];
        if (existingClaimed.includes(targetCount)) {
          res.status(400).json({ error: 'This reward chest has already been opened.' });
          return;
        }

        const currentBalance =
          typeof users[idx].balance === 'number' && Number.isFinite(users[idx].balance)
            ? users[idx].balance!
            : 0;
        const currentWagerRequired =
          typeof users[idx].wagerRequired === 'number' &&
          Number.isFinite(users[idx].wagerRequired)
            ? Math.max(0, users[idx].wagerRequired!)
            : 0;
        const nextBalance = Number((currentBalance + bonusAmount).toFixed(2));
        const nextWagerRequired = Number((currentWagerRequired + bonusAmount).toFixed(2));
        const nextClaimed = [...existingClaimed, targetCount];
        const prevStats = computeLifetimeStats(users[idx]);

        users[idx].balance = nextBalance;
        users[idx].wagerRequired = nextWagerRequired;
        users[idx].claimedReferralTiers = nextClaimed;
        users[idx].lifetimeBonus = Number((prevStats.totalBonus + bonusAmount).toFixed(2));
        appendBalanceLedger(users[idx], {
          type: 'referral_chest',
          amount: bonusAmount,
          balanceBefore: currentBalance,
          balanceAfter: nextBalance,
          referenceId: `REF-CHEST-${targetCount}`,
          note: `Invitation chest reward (+${targetCount} qualified referrals)`,
        });
        writeUsers(users);

        res.json({
          bonusAmount,
          targetCount,
          balance: nextBalance,
          wagerRequired: nextWagerRequired,
          claimedTiers: nextClaimed,
          balanceLedger: users[idx].balanceLedger,
          user: toPublicUser(users[idx], users),
        });
      });
    },
  );

  // Play a live game round: deduct stake, roll cryptographic outcome, credit payout, and log ledger
  app.post('/api/games/play', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { gameId, gameName, betAmount } = req.body ?? {};
    const numericGameId = Number(gameId);
    const cleanGameName =
      typeof gameName === 'string' && gameName.trim().length > 0
        ? gameName.trim().slice(0, 48)
        : `Game #${numericGameId || 1}`;
    const numericBet = Number(betAmount);

    if (!Number.isFinite(numericGameId) || numericGameId < 1 || numericGameId > 999) {
      res.status(400).json({ error: 'Invalid game selected.' });
      return;
    }

    if (!Number.isFinite(numericBet) || numericBet < 10 || numericBet > 50000) {
      res.status(400).json({ error: 'Bet amount must be between ৳10 and ৳50,000.' });
      return;
    }

    await runLocked(() => {
      const users = readUsers();
      const idx = users.findIndex((u) => u.id === req.authUser!.id);
      if (idx === -1) {
        res.status(401).json({ error: 'Account not found.' });
        return;
      }

      const currentBalance =
        typeof users[idx].balance === 'number' && Number.isFinite(users[idx].balance)
          ? users[idx].balance!
          : 0;
      const stake = Number(numericBet.toFixed(2));
      if (stake > currentBalance) {
        res.status(400).json({ error: 'Insufficient balance. Please deposit first.' });
        return;
      }

      // Cryptographically fair server outcome roll (0 - 999)
      const roll = crypto.randomInt(0, 1000);
      let multiplier = 0;
      if (roll < 430) multiplier = 0;
      else if (roll < 560) multiplier = 0.5;
      else if (roll < 740) multiplier = 1.2;
      else if (roll < 870) multiplier = 1.6;
      else if (roll < 950) multiplier = 2.2;
      else if (roll < 985) multiplier = 3.5;
      else if (roll < 997) multiplier = 5.0;
      else multiplier = 10.0;

      const payout = Number((stake * multiplier).toFixed(2));
      const profit = Number((payout - stake).toFixed(2));
      const afterBetBalance = Number((currentBalance - stake).toFixed(2));
      const nextBalance = Number((afterBetBalance + payout).toFixed(2));

      const currentTurnover =
        typeof users[idx].turnover === 'number' && Number.isFinite(users[idx].turnover)
          ? users[idx].turnover!
          : 0;
      const currentWagerRequired =
        typeof users[idx].wagerRequired === 'number' && Number.isFinite(users[idx].wagerRequired)
          ? Math.max(0, users[idx].wagerRequired!)
          : 0;
      const nextTurnover = Number((currentTurnover + stake).toFixed(2));
      const nextWagerRequired = Math.max(0, Number((currentWagerRequired - stake).toFixed(2)));
      const now = new Date().toISOString();

      const round: GameRoundRecord = {
        id: crypto.randomUUID(),
        gameId: numericGameId,
        gameName: cleanGameName,
        betAmount: stake,
        multiplier,
        payout,
        profit,
        createdAt: now,
      };

      const prevStats = computeLifetimeStats(users[idx]);
      const existingRounds = Array.isArray(users[idx].gameHistory) ? users[idx].gameHistory! : [];
      users[idx].balance = nextBalance;
      users[idx].turnover = nextTurnover;
      users[idx].tier = computeVipTier(nextTurnover);
      users[idx].wagerRequired = nextWagerRequired;
      users[idx].lifetimeRounds = prevStats.roundsPlayed + 1;
      users[idx].lifetimeBet = Number((prevStats.totalBet + stake).toFixed(2));
      users[idx].lifetimeWon = Number((prevStats.totalWon + payout).toFixed(2));
      users[idx].gameHistory = [round, ...existingRounds];

      appendBalanceLedger(users[idx], {
        type: 'game_bet',
        amount: -stake,
        balanceBefore: currentBalance,
        balanceAfter: afterBetBalance,
        referenceId: round.id,
        note: `${cleanGameName} wager`,
        createdAt: now,
      });

      if (payout > 0) {
        appendBalanceLedger(users[idx], {
          type: 'game_win',
          amount: payout,
          balanceBefore: afterBetBalance,
          balanceAfter: nextBalance,
          referenceId: round.id,
          note: `${cleanGameName} payout (${multiplier.toFixed(2)}x)`,
          createdAt: now,
        });
      }

      writeUsers(users);

      res.status(201).json({
        round,
        balance: nextBalance,
        turnover: nextTurnover,
        wagerRequired: nextWagerRequired,
        gameHistory: users[idx].gameHistory,
        balanceLedger: users[idx].balanceLedger,
        user: toPublicUser(users[idx], users),
      });
    });
  });

  // VIP 2-Level Configuration: Level 1 (5,000 turnover -> 30 level / 80 monthly), Level 2 (20,000 turnover -> 100 level / 150 monthly)
  const VIP_LEVEL_CONFIG: Record<
    number,
    { turnoverRequired: number; levelBonus: number; monthlyBonus: number }
  > = {
    1: { turnoverRequired: 5000, levelBonus: 30, monthlyBonus: 80 },
    2: { turnoverRequired: 20000, levelBonus: 100, monthlyBonus: 150 },
  };

  // Claim one-time VIP level completion bonus
  app.post(
    '/api/vip/claim-level-bonus',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const level = Number(req.body?.level);
      const config = VIP_LEVEL_CONFIG[level];
      if (!config) {
        res.status(400).json({ error: 'Invalid VIP level.' });
        return;
      }

      await runLocked(() => {
        const users = readUsers();
        const idx = users.findIndex((u) => u.id === req.authUser!.id);
        if (idx === -1) {
          res.status(401).json({ error: 'Account not found.' });
          return;
        }

        const turnover =
          typeof users[idx].turnover === 'number' && Number.isFinite(users[idx].turnover)
            ? users[idx].turnover!
            : 0;
        if (turnover < config.turnoverRequired) {
          res.status(400).json({
            error: `Reach ৳${config.turnoverRequired.toLocaleString('en-US')} turnover to unlock VIP${level}.`,
          });
          return;
        }

        const existingClaimed = Array.isArray(users[idx].claimedVipLevelBonuses)
          ? users[idx].claimedVipLevelBonuses!
          : [];
        if (existingClaimed.includes(level)) {
          res.status(400).json({ error: `VIP${level} level bonus has already been claimed.` });
          return;
        }

        const currentBalance =
          typeof users[idx].balance === 'number' && Number.isFinite(users[idx].balance)
            ? users[idx].balance!
            : 0;
        const currentWager =
          typeof users[idx].wagerRequired === 'number' && Number.isFinite(users[idx].wagerRequired)
            ? Math.max(0, users[idx].wagerRequired!)
            : 0;
        const nextBalance = Number((currentBalance + config.levelBonus).toFixed(2));
        const nextWager = Number((currentWager + config.levelBonus).toFixed(2));
        const nextClaimed = [...existingClaimed, level];
        const prevStats = computeLifetimeStats(users[idx]);

        users[idx].balance = nextBalance;
        users[idx].wagerRequired = nextWager;
        users[idx].tier = computeVipTier(turnover);
        users[idx].claimedVipLevelBonuses = nextClaimed;
        users[idx].lifetimeBonus = Number((prevStats.totalBonus + config.levelBonus).toFixed(2));
        appendBalanceLedger(users[idx], {
          type: 'vip_level_bonus',
          amount: config.levelBonus,
          balanceBefore: currentBalance,
          balanceAfter: nextBalance,
          referenceId: `VIP${level}-LEVEL`,
          note: `VIP${level} level completion bonus`,
        });
        writeUsers(users);

        res.json({
          level,
          bonusAmount: config.levelBonus,
          balance: nextBalance,
          wagerRequired: nextWager,
          claimedVipLevelBonuses: nextClaimed,
          balanceLedger: users[idx].balanceLedger,
          user: toPublicUser(users[idx], users),
        });
      });
    },
  );

  // Claim monthly VIP bonus for unlocked level
  app.post(
    '/api/vip/claim-monthly-bonus',
    requireAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const level = Number(req.body?.level);
      const config = VIP_LEVEL_CONFIG[level];
      if (!config) {
        res.status(400).json({ error: 'Invalid VIP level.' });
        return;
      }

      await runLocked(() => {
        const users = readUsers();
        const idx = users.findIndex((u) => u.id === req.authUser!.id);
        if (idx === -1) {
          res.status(401).json({ error: 'Account not found.' });
          return;
        }

        const turnover =
          typeof users[idx].turnover === 'number' && Number.isFinite(users[idx].turnover)
            ? users[idx].turnover!
            : 0;
        if (turnover < config.turnoverRequired) {
          res.status(400).json({
            error: `Reach ৳${config.turnoverRequired.toLocaleString('en-US')} turnover to unlock VIP${level}.`,
          });
          return;
        }

        const now = new Date();
        const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const claimKey = `${level}:${monthKey}`;

        const existingMonthly = Array.isArray(users[idx].claimedVipMonthlyBonuses)
          ? users[idx].claimedVipMonthlyBonuses!
          : [];
        if (existingMonthly.includes(claimKey)) {
          res.status(400).json({ error: `VIP${level} monthly bonus already claimed this month.` });
          return;
        }

        const currentBalance =
          typeof users[idx].balance === 'number' && Number.isFinite(users[idx].balance)
            ? users[idx].balance!
            : 0;
        const currentWager =
          typeof users[idx].wagerRequired === 'number' && Number.isFinite(users[idx].wagerRequired)
            ? Math.max(0, users[idx].wagerRequired!)
            : 0;
        const nextBalance = Number((currentBalance + config.monthlyBonus).toFixed(2));
        const nextWager = Number((currentWager + config.monthlyBonus).toFixed(2));
        const nextMonthly = [...existingMonthly, claimKey];
        const prevStats = computeLifetimeStats(users[idx]);

        users[idx].balance = nextBalance;
        users[idx].wagerRequired = nextWager;
        users[idx].tier = computeVipTier(turnover);
        users[idx].claimedVipMonthlyBonuses = nextMonthly;
        users[idx].lifetimeBonus = Number((prevStats.totalBonus + config.monthlyBonus).toFixed(2));
        appendBalanceLedger(users[idx], {
          type: 'vip_monthly_bonus',
          amount: config.monthlyBonus,
          balanceBefore: currentBalance,
          balanceAfter: nextBalance,
          referenceId: claimKey,
          note: `VIP${level} monthly bonus (${monthKey})`,
        });
        writeUsers(users);

        res.json({
          level,
          monthKey,
          bonusAmount: config.monthlyBonus,
          balance: nextBalance,
          wagerRequired: nextWager,
          claimedVipMonthlyBonuses: nextMonthly,
          balanceLedger: users[idx].balanceLedger,
          user: toPublicUser(users[idx], users),
        });
      });
    },
  );

  // Redeem a gift / promo code from server settings and credit bonus directly to wallet balance
  app.post('/api/gifts/redeem', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    if (!/^[A-Z0-9_-]{4,24}$/.test(rawCode)) {
      res.status(400).json({ error: 'Please enter a valid gift code.' });
      return;
    }

    const settings = readSettings();
    const bonusAmount = settings.giftCodes[rawCode];
    if (typeof bonusAmount !== 'number' || bonusAmount <= 0) {
      res.status(400).json({ error: 'Invalid or expired gift code.' });
      return;
    }

    await runLocked(() => {
      const users = readUsers();
      const idx = users.findIndex((u) => u.id === req.authUser!.id);
      if (idx === -1) {
        res.status(401).json({ error: 'Account not found.' });
        return;
      }

      const existingGifts = Array.isArray(users[idx].giftRedemptions)
        ? users[idx].giftRedemptions!
        : [];
      if (existingGifts.some((item) => item.code.toUpperCase() === rawCode)) {
        res.status(400).json({ error: 'This gift code has already been redeemed on your account.' });
        return;
      }

      const currentBalance =
        typeof users[idx].balance === 'number' && Number.isFinite(users[idx].balance)
          ? users[idx].balance!
          : 0;
      const currentWagerRequired =
        typeof users[idx].wagerRequired === 'number' && Number.isFinite(users[idx].wagerRequired)
          ? Math.max(0, users[idx].wagerRequired!)
          : 0;
      const nextBalance = Number((currentBalance + bonusAmount).toFixed(2));
      const nextWagerRequired = Number((currentWagerRequired + bonusAmount).toFixed(2));
      const createdAt = new Date().toISOString();

      const record: GiftRedemptionRecord = {
        id: crypto.randomUUID(),
        code: rawCode,
        bonusAmount,
        createdAt,
      };

      const nextGiftRedemptions = [record, ...existingGifts];
      const prevStats = computeLifetimeStats(users[idx]);
      users[idx].balance = nextBalance;
      users[idx].wagerRequired = nextWagerRequired;
      users[idx].giftRedemptions = nextGiftRedemptions;
      users[idx].lifetimeBonus = Number((prevStats.totalBonus + bonusAmount).toFixed(2));
      appendBalanceLedger(users[idx], {
        type: 'gift_redeem',
        amount: bonusAmount,
        balanceBefore: currentBalance,
        balanceAfter: nextBalance,
        referenceId: rawCode,
        note: `Gift code redeemed (${rawCode})`,
        createdAt,
      });
      writeUsers(users);

      res.status(201).json({
        bonusAmount,
        record,
        balance: nextBalance,
        wagerRequired: nextWagerRequired,
        giftRedemptions: nextGiftRedemptions,
        balanceLedger: users[idx].balanceLedger,
        user: toPublicUser(users[idx], users),
      });
    });
  });

  // Logout (permanently revoke session token on server & clear HttpOnly cookie)
  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    const token =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : parseCookieValue(req, PHONE_COOKIE_NAME);
    if (token) {
      await runLocked(() => {
        revokePersistedSession(token);
      });
    }
    clearPhoneSessionCookie(res);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Admin Panel Endpoints (No-Firebase Express Persistence + Scrypt / Env Auth)
  // ---------------------------------------------------------------------------
  const adminLoginAttempts = new Map<string, { count: number; resetAt: number }>();

  app.get('/api/admin/status', (_req: Request, res: Response) => {
    res.json({
      configured: isAdminConfigured(),
      envManaged: getEnvAdminPasscode() !== null,
    });
  });

  app.post('/api/admin/setup', async (req: Request, res: Response) => {
    const { passcode, confirmPasscode } = req.body ?? {};
    if (typeof passcode !== 'string' || passcode.length < 6 || passcode.length > 72) {
      res.status(400).json({ error: 'Admin passcode must be between 6 and 72 characters.' });
      return;
    }
    if (passcode !== confirmPasscode) {
      res.status(400).json({ error: 'Passcodes do not match.' });
      return;
    }

    await runLocked(() => {
      if (isAdminConfigured()) {
        res.status(403).json({ error: 'Admin access is already configured. Please sign in.' });
        return;
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const passcodeHash = hashPassword(passcode, salt);
      const now = new Date().toISOString();
      writeAdminConfig({
        passcodeHash,
        salt,
        createdAt: now,
        updatedAt: now,
      });
      appendAdminAudit({
        action: 'admin_setup',
        note: 'Initial admin passcode claimed by owner',
      });

      const token = createAdminSession();
      res.status(201).json({
        token,
        envManaged: false,
      });
    });
  });

  app.post('/api/admin/login', async (req: Request, res: Response) => {
    const clientIp = req.ip || 'unknown';
    const nowMs = Date.now();
    const record = adminLoginAttempts.get(clientIp);
    if (record && record.resetAt > nowMs && record.count >= 8) {
      res.status(429).json({
        error: 'Too many failed admin login attempts. Please wait 10 minutes.',
      });
      return;
    }

    const { passcode } = req.body ?? {};
    if (typeof passcode !== 'string' || passcode.length === 0 || passcode.length > 72) {
      res.status(400).json({ error: 'Please enter the admin passcode.' });
      return;
    }

    await runLocked(() => {
      if (!isAdminConfigured()) {
        res.status(400).json({ error: 'Admin setup is not completed yet.' });
        return;
      }

      const envPasscode = getEnvAdminPasscode();
      let valid = false;
      if (envPasscode !== null) {
        const providedDigest = crypto.createHash('sha256').update(passcode).digest();
        const envDigest = crypto.createHash('sha256').update(envPasscode).digest();
        valid = crypto.timingSafeEqual(providedDigest, envDigest);
      } else {
        const cfg = readAdminConfig();
        if (cfg.passcodeHash && cfg.salt) {
          valid = verifyPassword(passcode, cfg.salt, cfg.passcodeHash);
        }
      }

      if (!valid) {
        const nextCount = record && record.resetAt > nowMs ? record.count + 1 : 1;
        adminLoginAttempts.set(clientIp, {
          count: nextCount,
          resetAt: record && record.resetAt > nowMs ? record.resetAt : nowMs + 1000 * 60 * 10,
        });
        res.status(401).json({ error: 'Incorrect admin passcode.' });
        return;
      }

      adminLoginAttempts.delete(clientIp);
      const token = createAdminSession();
      res.json({
        token,
        envManaged: envPasscode !== null,
      });
    });
  });

  app.post('/api/admin/logout', requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    await runLocked(() => {
      if (req.authToken) {
        revokePersistedSession(req.authToken);
      }
    });
    res.json({ ok: true });
  });

  app.post(
    '/api/admin/change-passcode',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      if (getEnvAdminPasscode() !== null) {
        res.status(400).json({
          error: 'Passcode is managed via ADMIN_PASSCODE environment secret.',
        });
        return;
      }

      const { currentPasscode, newPasscode, confirmNewPasscode } = req.body ?? {};
      if (typeof currentPasscode !== 'string' || currentPasscode.length === 0) {
        res.status(400).json({ error: 'Enter your current admin passcode.' });
        return;
      }
      if (typeof newPasscode !== 'string' || newPasscode.length < 6 || newPasscode.length > 72) {
        res.status(400).json({ error: 'New passcode must be 6-72 characters.' });
        return;
      }
      if (newPasscode !== confirmNewPasscode) {
        res.status(400).json({ error: 'New passcodes do not match.' });
        return;
      }

      await runLocked(() => {
        const cfg = readAdminConfig();
        if (!cfg.passcodeHash || !cfg.salt || !verifyPassword(currentPasscode, cfg.salt, cfg.passcodeHash)) {
          res.status(400).json({ error: 'Current admin passcode is incorrect.' });
          return;
        }

        const nextSalt = crypto.randomBytes(16).toString('hex');
        const nextHash = hashPassword(newPasscode, nextSalt);
        const now = new Date().toISOString();
        writeAdminConfig({
          passcodeHash: nextHash,
          salt: nextSalt,
          createdAt: cfg.createdAt || now,
          updatedAt: now,
        });
        revokeOtherUserSessions('admin', req.authToken);
        appendAdminAudit({
          action: 'admin_passcode_changed',
          note: 'Admin passcode updated',
        });
        res.json({ ok: true });
      });
    },
  );

  app.get('/api/admin/dashboard', requireAdminAuth, (_req: AuthenticatedRequest, res: Response) => {
    const users = readUsers();
    const settings = readSettings();
    const auditLogs = readAdminAudit();
    const notifications = readNotifications();

    let totalUserBalances = 0;
    let totalTurnover = 0;
    let totalWagerRequired = 0;
    let pendingDepositsCount = 0;
    let pendingDepositsAmount = 0;
    let toBePaidDepositsCount = 0;
    let completedDepositsCount = 0;
    let completedDepositsAmount = 0;
    let pendingWithdrawalsCount = 0;
    let pendingWithdrawalsAmount = 0;
    let completedWithdrawalsCount = 0;
    let completedWithdrawalsAmount = 0;

    const deposits: Array<
      DepositRecord & {
        userId: string;
        uid: string;
        nickname: string;
        fullPhone: string;
        authSource: 'phone';
      }
    > = [];
    const withdrawals: Array<
      WithdrawRecord & {
        userId: string;
        uid: string;
        nickname: string;
        fullPhone: string;
        authSource: 'phone';
      }
    > = [];

    const userDetails = users
      .map((u) => {
        const pub = toPublicUser(u, users);
        totalUserBalances += pub.balance;
        totalTurnover += pub.turnover;
        totalWagerRequired += pub.wagerRequired;

        const userDeposits = Array.isArray(u.deposits) ? u.deposits : [];
        for (const dep of userDeposits) {
          if (dep.status === 'pending') {
            pendingDepositsCount += 1;
            pendingDepositsAmount += Number(dep.amount) || 0;
          } else if (dep.status === 'to_be_paid') {
            toBePaidDepositsCount += 1;
          } else if (dep.status === 'completed') {
            completedDepositsCount += 1;
            completedDepositsAmount += Number(dep.amount) || 0;
          }
          deposits.push({
            ...dep,
            userId: u.id,
            uid: pub.uid,
            nickname: pub.nickname,
            fullPhone: pub.fullPhone,
            authSource: 'phone',
          });
        }

        const userWithdrawals = Array.isArray(u.withdrawals) ? u.withdrawals : [];
        for (const wd of userWithdrawals) {
          if (wd.status === 'pending') {
            pendingWithdrawalsCount += 1;
            pendingWithdrawalsAmount += Number(wd.amount) || 0;
          } else if (wd.status === 'completed') {
            completedWithdrawalsCount += 1;
            completedWithdrawalsAmount += Number(wd.amount) || 0;
          }
          withdrawals.push({
            ...wd,
            userId: u.id,
            uid: pub.uid,
            nickname: pub.nickname,
            fullPhone: pub.fullPhone,
            authSource: 'phone',
          });
        }

        const gameHistory = Array.isArray(u.gameHistory) ? u.gameHistory : [];
        const ledger = Array.isArray(u.balanceLedger) ? u.balanceLedger : [];

        return {
          ...pub,
          depositsCount: userDeposits.length,
          withdrawalsCount: userWithdrawals.length,
          gameHistoryCount: gameHistory.length,
          recentLedger: ledger.slice(0, 25),
          authSource: 'phone' as const,
        };
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    deposits.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    withdrawals.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({
      envManaged: getEnvAdminPasscode() !== null,
      summary: {
        totalUsers: users.length,
        totalUserBalances: Number(totalUserBalances.toFixed(2)),
        totalTurnover: Number(totalTurnover.toFixed(2)),
        totalWagerRequired: Number(totalWagerRequired.toFixed(2)),
        pendingDepositsCount,
        pendingDepositsAmount: Number(pendingDepositsAmount.toFixed(2)),
        toBePaidDepositsCount,
        completedDepositsCount,
        completedDepositsAmount: Number(completedDepositsAmount.toFixed(2)),
        pendingWithdrawalsCount,
        pendingWithdrawalsAmount: Number(pendingWithdrawalsAmount.toFixed(2)),
        completedWithdrawalsCount,
        completedWithdrawalsAmount: Number(completedWithdrawalsAmount.toFixed(2)),
      },
      deposits,
      withdrawals,
      users: userDetails,
      settings,
      auditLogs: auditLogs.slice(0, 120),
      notifications: notifications.slice(0, 200),
    });
  });

  // Admin: Approve pending deposit -> credit balance + add 1x deposit wager requirement
  app.post(
    '/api/admin/deposits/:userId/:depositId/approve',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const targetUserId = String(req.params.userId || '');
      const depositId = String(req.params.depositId || '');

      await runLocked(() => {
        const users = readUsers();
        const uIdx = users.findIndex((u) => u.id === targetUserId);
        if (uIdx === -1) {
          res.status(404).json({ error: 'User not found.' });
          return;
        }

        const userDeposits = Array.isArray(users[uIdx].deposits) ? users[uIdx].deposits! : [];
        const dIdx = userDeposits.findIndex((d) => d.id === depositId);
        if (dIdx === -1) {
          res.status(404).json({ error: 'Deposit record not found.' });
          return;
        }

        const targetDep = userDeposits[dIdx];
        if (targetDep.status === 'completed') {
          res.status(400).json({ error: 'This deposit is already completed.' });
          return;
        }
        if (targetDep.status === 'rejected') {
          res.status(400).json({ error: 'This deposit was already rejected.' });
          return;
        }

        const creditAmount = Number((Number(targetDep.amount) || 0).toFixed(2));
        if (creditAmount <= 0) {
          res.status(400).json({ error: 'Invalid deposit amount.' });
          return;
        }

        const currentBalance =
          typeof users[uIdx].balance === 'number' && Number.isFinite(users[uIdx].balance)
            ? users[uIdx].balance!
            : 0;
        const currentWager =
          typeof users[uIdx].wagerRequired === 'number' && Number.isFinite(users[uIdx].wagerRequired)
            ? Math.max(0, users[uIdx].wagerRequired!)
            : 0;

        const nextBalance = Number((currentBalance + creditAmount).toFixed(2));
        const nextWager = Number((currentWager + creditAmount).toFixed(2));
        const prevStats = computeLifetimeStats(users[uIdx]);

        const updatedDeposits = [...userDeposits];
        updatedDeposits[dIdx] = {
          ...targetDep,
          status: 'completed',
        };

        users[uIdx].deposits = updatedDeposits;
        users[uIdx].balance = nextBalance;
        users[uIdx].wagerRequired = nextWager;
        users[uIdx].lifetimeDeposited = Number((prevStats.totalDeposited + creditAmount).toFixed(2));
        appendBalanceLedger(users[uIdx], {
          type: 'deposit_credit',
          amount: creditAmount,
          balanceBefore: currentBalance,
          balanceAfter: nextBalance,
          referenceId: targetDep.orderId || targetDep.id,
          note: `Deposit approved by admin (${targetDep.method.toUpperCase()} +৳${creditAmount.toLocaleString('en-US')})`,
        });

        writeUsers(users);
        appendServerNotification({
          userId: users[uIdx].id,
          uid: users[uIdx].uid,
          nickname: users[uIdx].nickname,
          fullPhone: users[uIdx].fullPhone,
          title: 'ডিপোজিট সফল হয়েছে!',
          body: `আপনার ${targetDep.method.toUpperCase()} ৳${creditAmount.toLocaleString('en-US')} ডিপোজিট অনুমোদিত হয়েছে এবং ব্যালেন্সে যোগ করা হয়েছে।`,
          type: 'deposit',
          permissionState: users[uIdx].notificationPermission,
          createdByAdmin: true,
        });
        appendAdminAudit({
          action: 'deposit_approved',
          targetUid: users[uIdx].uid,
          targetId: targetDep.orderId || targetDep.id,
          amount: creditAmount,
          note: `Approved ${targetDep.method.toUpperCase()} deposit for UID ${users[uIdx].uid}`,
        });

        res.json({ ok: true, deposit: updatedDeposits[dIdx], nextBalance, nextWager });
      });
    },
  );

  // Admin: Reject pending deposit (does not credit balance)
  app.post(
    '/api/admin/deposits/:userId/:depositId/reject',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const targetUserId = String(req.params.userId || '');
      const depositId = String(req.params.depositId || '');
      const reason =
        typeof req.body?.reason === 'string' && req.body.reason.trim()
          ? req.body.reason.trim().slice(0, 120)
          : 'Verification failed';

      await runLocked(() => {
        const users = readUsers();
        const uIdx = users.findIndex((u) => u.id === targetUserId);
        if (uIdx === -1) {
          res.status(404).json({ error: 'User not found.' });
          return;
        }

        const userDeposits = Array.isArray(users[uIdx].deposits) ? users[uIdx].deposits! : [];
        const dIdx = userDeposits.findIndex((d) => d.id === depositId);
        if (dIdx === -1) {
          res.status(404).json({ error: 'Deposit record not found.' });
          return;
        }

        const targetDep = userDeposits[dIdx];
        if (targetDep.status === 'completed' || targetDep.status === 'rejected') {
          res.status(400).json({ error: `Deposit is already ${targetDep.status}.` });
          return;
        }

        const currentBalance =
          typeof users[uIdx].balance === 'number' && Number.isFinite(users[uIdx].balance)
            ? users[uIdx].balance!
            : 0;
        const updatedDeposits = [...userDeposits];
        updatedDeposits[dIdx] = {
          ...targetDep,
          status: 'rejected',
        };

        users[uIdx].deposits = updatedDeposits;
        appendBalanceLedger(users[uIdx], {
          type: 'deposit_rejected',
          amount: 0,
          balanceBefore: currentBalance,
          balanceAfter: currentBalance,
          referenceId: targetDep.orderId || targetDep.id,
          note: `Deposit rejected by admin (${reason})`,
        });

        writeUsers(users);
        appendServerNotification({
          userId: users[uIdx].id,
          uid: users[uIdx].uid,
          nickname: users[uIdx].nickname,
          fullPhone: users[uIdx].fullPhone,
          title: 'ডিপোজিট বাতিল হয়েছে',
          body: `আপনার ${targetDep.method.toUpperCase()} ৳${Number(targetDep.amount).toLocaleString('en-US')} ডিপোজিট বাতিল করা হয়েছে (${reason})।`,
          type: 'deposit',
          permissionState: users[uIdx].notificationPermission,
          createdByAdmin: true,
        });
        appendAdminAudit({
          action: 'deposit_rejected',
          targetUid: users[uIdx].uid,
          targetId: targetDep.orderId || targetDep.id,
          amount: Number(targetDep.amount) || 0,
          note: `Rejected deposit for UID ${users[uIdx].uid}: ${reason}`,
        });

        res.json({ ok: true, deposit: updatedDeposits[dIdx] });
      });
    },
  );

  // Admin: Mark pending withdrawal as completed (paid)
  app.post(
    '/api/admin/withdrawals/:userId/:withdrawId/approve',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const targetUserId = String(req.params.userId || '');
      const withdrawId = String(req.params.withdrawId || '');

      await runLocked(() => {
        const users = readUsers();
        const uIdx = users.findIndex((u) => u.id === targetUserId);
        if (uIdx === -1) {
          res.status(404).json({ error: 'User not found.' });
          return;
        }

        const userWithdrawals = Array.isArray(users[uIdx].withdrawals)
          ? users[uIdx].withdrawals!
          : [];
        const wIdx = userWithdrawals.findIndex((w) => w.id === withdrawId);
        if (wIdx === -1) {
          res.status(404).json({ error: 'Withdrawal record not found.' });
          return;
        }

        const targetWd = userWithdrawals[wIdx];
        if (targetWd.status !== 'pending') {
          res.status(400).json({ error: `Withdrawal is already ${targetWd.status}.` });
          return;
        }

        const currentBalance =
          typeof users[uIdx].balance === 'number' && Number.isFinite(users[uIdx].balance)
            ? users[uIdx].balance!
            : 0;

        const updatedWithdrawals = [...userWithdrawals];
        updatedWithdrawals[wIdx] = {
          ...targetWd,
          status: 'completed',
        };
        users[uIdx].withdrawals = updatedWithdrawals;

        appendBalanceLedger(users[uIdx], {
          type: 'withdraw_completed',
          amount: 0,
          balanceBefore: currentBalance,
          balanceAfter: currentBalance,
          referenceId: targetWd.orderId || targetWd.id,
          note: `Withdrawal paid by admin (${targetWd.method.toUpperCase()} ৳${targetWd.amount.toLocaleString('en-US')})`,
        });

        writeUsers(users);
        appendServerNotification({
          userId: users[uIdx].id,
          uid: users[uIdx].uid,
          nickname: users[uIdx].nickname,
          fullPhone: users[uIdx].fullPhone,
          title: 'উইথড্র সম্পন্ন হয়েছে!',
          body: `আপনার ${targetWd.method.toUpperCase()} ৳${Number(targetWd.amount).toLocaleString('en-US')} উইথড্র পেমেন্ট সফলভাবে পাঠানো হয়েছে।`,
          type: 'withdraw',
          permissionState: users[uIdx].notificationPermission,
          createdByAdmin: true,
        });
        appendAdminAudit({
          action: 'withdrawal_approved',
          targetUid: users[uIdx].uid,
          targetId: targetWd.orderId || targetWd.id,
          amount: Number(targetWd.amount) || 0,
          note: `Marked withdrawal paid for UID ${users[uIdx].uid}`,
        });

        res.json({ ok: true, withdrawal: updatedWithdrawals[wIdx] });
      });
    },
  );

  // Admin: Reject pending withdrawal and refund held funds back to user balance
  app.post(
    '/api/admin/withdrawals/:userId/:withdrawId/reject',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const targetUserId = String(req.params.userId || '');
      const withdrawId = String(req.params.withdrawId || '');
      const reason =
        typeof req.body?.reason === 'string' && req.body.reason.trim()
          ? req.body.reason.trim().slice(0, 120)
          : 'Returned to wallet';

      await runLocked(() => {
        const users = readUsers();
        const uIdx = users.findIndex((u) => u.id === targetUserId);
        if (uIdx === -1) {
          res.status(404).json({ error: 'User not found.' });
          return;
        }

        const userWithdrawals = Array.isArray(users[uIdx].withdrawals)
          ? users[uIdx].withdrawals!
          : [];
        const wIdx = userWithdrawals.findIndex((w) => w.id === withdrawId);
        if (wIdx === -1) {
          res.status(404).json({ error: 'Withdrawal record not found.' });
          return;
        }

        const targetWd = userWithdrawals[wIdx];
        if (targetWd.status !== 'pending') {
          res.status(400).json({ error: `Withdrawal is already ${targetWd.status}.` });
          return;
        }

        const refundAmount = Number((Number(targetWd.amount) || 0).toFixed(2));
        const currentBalance =
          typeof users[uIdx].balance === 'number' && Number.isFinite(users[uIdx].balance)
            ? users[uIdx].balance!
            : 0;
        const nextBalance = Number((currentBalance + refundAmount).toFixed(2));
        const prevStats = computeLifetimeStats(users[uIdx]);

        const updatedWithdrawals = [...userWithdrawals];
        updatedWithdrawals[wIdx] = {
          ...targetWd,
          status: 'rejected',
        };

        users[uIdx].withdrawals = updatedWithdrawals;
        users[uIdx].balance = nextBalance;
        users[uIdx].lifetimeWithdrawn = Math.max(
          0,
          Number((prevStats.totalWithdrawn - refundAmount).toFixed(2)),
        );
        appendBalanceLedger(users[uIdx], {
          type: 'withdraw_refund',
          amount: refundAmount,
          balanceBefore: currentBalance,
          balanceAfter: nextBalance,
          referenceId: targetWd.orderId || targetWd.id,
          note: `Withdrawal rejected & refunded (${reason})`,
        });

        writeUsers(users);
        appendServerNotification({
          userId: users[uIdx].id,
          uid: users[uIdx].uid,
          nickname: users[uIdx].nickname,
          fullPhone: users[uIdx].fullPhone,
          title: 'উইথড্র বাতিল ও রিফান্ড হয়েছে',
          body: `৳${refundAmount.toLocaleString('en-US')} আপনার ওয়ালেটে রিফান্ড করা হয়েছে (${reason})।`,
          type: 'withdraw',
          permissionState: users[uIdx].notificationPermission,
          createdByAdmin: true,
        });
        appendAdminAudit({
          action: 'withdrawal_rejected_refund',
          targetUid: users[uIdx].uid,
          targetId: targetWd.orderId || targetWd.id,
          amount: refundAmount,
          note: `Rejected & refunded withdrawal for UID ${users[uIdx].uid}: ${reason}`,
        });

        res.json({ ok: true, withdrawal: updatedWithdrawals[wIdx], nextBalance });
      });
    },
  );

  // Admin: Credit or debit user balance directly with audit & ledger trail
  app.post(
    '/api/admin/users/:userId/adjust-balance',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const targetUserId = String(req.params.userId || '');
      const { mode, amount, note, addWager } = req.body ?? {};
      if (mode !== 'credit' && mode !== 'debit') {
        res.status(400).json({ error: 'Adjustment mode must be credit or debit.' });
        return;
      }
      const numericAmount = Number(amount);
      if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 1000000) {
        res.status(400).json({ error: 'Amount must be between 1 and 1,000,000.' });
        return;
      }

      const cleanNote =
        typeof note === 'string' && note.trim()
          ? note.trim().slice(0, 120)
          : mode === 'credit'
            ? 'Admin manual credit'
            : 'Admin manual debit';

      await runLocked(() => {
        const users = readUsers();
        const uIdx = users.findIndex((u) => u.id === targetUserId);
        if (uIdx === -1) {
          res.status(404).json({ error: 'User not found.' });
          return;
        }

        const currentBalance =
          typeof users[uIdx].balance === 'number' && Number.isFinite(users[uIdx].balance)
            ? users[uIdx].balance!
            : 0;
        const delta = Number(numericAmount.toFixed(2));

        if (mode === 'debit' && delta > currentBalance) {
          res.status(400).json({ error: 'Debit amount exceeds user current balance.' });
          return;
        }

        const nextBalance =
          mode === 'credit'
            ? Number((currentBalance + delta).toFixed(2))
            : Number((currentBalance - delta).toFixed(2));
        const currentWager =
          typeof users[uIdx].wagerRequired === 'number' && Number.isFinite(users[uIdx].wagerRequired)
            ? Math.max(0, users[uIdx].wagerRequired!)
            : 0;
        const nextWager =
          mode === 'credit' && Boolean(addWager)
            ? Number((currentWager + delta).toFixed(2))
            : currentWager;

        users[uIdx].balance = nextBalance;
        users[uIdx].wagerRequired = nextWager;
        appendBalanceLedger(users[uIdx], {
          type: mode === 'credit' ? 'admin_credit' : 'admin_debit',
          amount: mode === 'credit' ? delta : -delta,
          balanceBefore: currentBalance,
          balanceAfter: nextBalance,
          referenceId: `ADM-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
          note: cleanNote,
        });

        writeUsers(users);
        appendServerNotification({
          userId: users[uIdx].id,
          uid: users[uIdx].uid,
          nickname: users[uIdx].nickname,
          fullPhone: users[uIdx].fullPhone,
          title: mode === 'credit' ? 'ব্যালেন্স ক্রেডিট হয়েছে!' : 'ব্যালেন্স সমন্বয় করা হয়েছে',
          body: `${mode === 'credit' ? '+' : '-'}৳${delta.toLocaleString('en-US')} (${cleanNote})`,
          type: mode === 'credit' ? 'bonus' : 'admin_message',
          permissionState: users[uIdx].notificationPermission,
          createdByAdmin: true,
        });
        appendAdminAudit({
          action: mode === 'credit' ? 'user_balance_credit' : 'user_balance_debit',
          targetUid: users[uIdx].uid,
          amount: delta,
          note: `${mode.toUpperCase()} ৳${delta.toLocaleString('en-US')} for UID ${users[uIdx].uid}: ${cleanNote}`,
        });

        res.json({ ok: true, nextBalance, nextWager });
      });
    },
  );

  // Admin: Update phone user profile fields (Nickname, VIP Tier, Turnover, Wager, Qualified Referrals)
  app.patch(
    '/api/admin/users/:userId/profile',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const targetUserId = String(req.params.userId || '');
      const { nickname, tier, turnover, wagerRequired, qualifiedReferralCount } = req.body ?? {};

      await runLocked(() => {
        const users = readUsers();
        const uIdx = users.findIndex((u) => u.id === targetUserId);
        if (uIdx === -1) {
          res.status(404).json({ error: 'User not found.' });
          return;
        }

        if (typeof nickname === 'string' && nickname.trim()) {
          const cleanNick = nickname.trim().slice(0, 24);
          if (/^[a-zA-Z0-9_\-. ]{2,24}$/.test(cleanNick)) {
            users[uIdx].nickname = cleanNick;
          }
        }
        if (typeof tier === 'string' && ['VIP0', 'VIP1', 'VIP2'].includes(tier)) {
          users[uIdx].tier = tier;
        }
        if (typeof turnover === 'number' && Number.isFinite(turnover) && turnover >= 0) {
          users[uIdx].turnover = Number(turnover.toFixed(2));
        }
        if (
          typeof wagerRequired === 'number' &&
          Number.isFinite(wagerRequired) &&
          wagerRequired >= 0
        ) {
          users[uIdx].wagerRequired = Number(wagerRequired.toFixed(2));
        }
        if (
          typeof qualifiedReferralCount === 'number' &&
          Number.isFinite(qualifiedReferralCount) &&
          qualifiedReferralCount >= 0
        ) {
          users[uIdx].qualifiedReferralCount = Math.floor(qualifiedReferralCount);
        }

        writeUsers(users);
        appendAdminAudit({
          action: 'user_profile_updated',
          targetUid: users[uIdx].uid,
          note: `Updated profile/VIP/wager controls for UID ${users[uIdx].uid}`,
        });

        res.json({ ok: true, user: toPublicUser(users[idxOr(uIdx)], users) });
      });

      function idxOr(v: number): number {
        return v;
      }
    },
  );

  // Admin: Fetch all phone notification logs
  app.get('/api/admin/notifications', requireAdminAuth, (_req: AuthenticatedRequest, res: Response) => {
    const notifications = readNotifications();
    res.json({ notifications: notifications.slice(0, 250) });
  });

  // Admin: Send direct or broadcast mobile notification
  app.post(
    '/api/admin/notifications/send',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const { targetUserId, title, body, type } = req.body ?? {};
      const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 100) : '';
      const cleanBody = typeof body === 'string' ? body.trim().slice(0, 320) : '';
      if (!cleanTitle || !cleanBody) {
        res.status(400).json({ error: 'Notification title and message body are required.' });
        return;
      }
      const allowedTypes = new Set<UserNotificationRecord['type']>([
        'deposit',
        'withdraw',
        'bonus',
        'admin_message',
        'system',
      ]);
      const resolvedType: UserNotificationRecord['type'] = allowedTypes.has(type)
        ? type
        : 'admin_message';

      await runLocked(() => {
        const users = readUsers();
        const target =
          targetUserId && targetUserId !== 'ALL'
            ? users.find((u) => u.id === targetUserId || u.uid === targetUserId)
            : null;

        if (targetUserId && targetUserId !== 'ALL' && !target) {
          res.status(404).json({ error: 'Target user not found.' });
          return;
        }

        const created = appendServerNotification({
          userId: target ? target.id : 'ALL',
          uid: target?.uid,
          nickname: target?.nickname,
          fullPhone: target?.fullPhone,
          title: cleanTitle,
          body: cleanBody,
          type: resolvedType,
          permissionState: target?.notificationPermission || 'default',
          createdByAdmin: true,
        });

        appendAdminAudit({
          action: 'notification_sent',
          targetUid: target ? target.uid : 'ALL',
          note: `Sent mobile notification "${cleanTitle}" to ${target ? `UID ${target.uid}` : 'ALL Phone Users'}`,
        });

        res.status(201).json({ ok: true, notification: created });
      });
    },
  );

  // Admin: Update receiving wallet numbers, Telegram URL, min/max limits, notices, and gameControls
  app.patch(
    '/api/admin/settings',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const { paymentAccounts, telegramUrl, limits, notices, gameControls } = req.body ?? {};
      await runLocked(() => {
        const current = readSettings();
        const next = writeSettings({
          ...current,
          paymentAccounts: {
            nagad:
              typeof paymentAccounts?.nagad === 'string' &&
              cleanWalletAccountNumber('nagad', paymentAccounts.nagad)
                ? cleanWalletAccountNumber('nagad', paymentAccounts.nagad).slice(0, 64)
                : current.paymentAccounts.nagad,
            bkash:
              typeof paymentAccounts?.bkash === 'string' &&
              cleanWalletAccountNumber('bkash', paymentAccounts.bkash)
                ? cleanWalletAccountNumber('bkash', paymentAccounts.bkash).slice(0, 64)
                : current.paymentAccounts.bkash,
            rocket:
              typeof paymentAccounts?.rocket === 'string' &&
              cleanWalletAccountNumber('rocket', paymentAccounts.rocket)
                ? cleanWalletAccountNumber('rocket', paymentAccounts.rocket).slice(0, 64)
                : current.paymentAccounts.rocket,
            usdt:
              typeof paymentAccounts?.usdt === 'string' &&
              cleanWalletAccountNumber('usdt', paymentAccounts.usdt)
                ? cleanWalletAccountNumber('usdt', paymentAccounts.usdt).slice(0, 80)
                : current.paymentAccounts.usdt,
          },
          telegramUrl:
            typeof telegramUrl === 'string' && /^https?:\/\//i.test(telegramUrl.trim())
              ? telegramUrl.trim().slice(0, 240)
              : current.telegramUrl,
          limits: {
            minDeposit:
              typeof limits?.minDeposit === 'number' && Number.isFinite(limits.minDeposit)
                ? limits.minDeposit
                : current.limits.minDeposit,
            maxDeposit:
              typeof limits?.maxDeposit === 'number' && Number.isFinite(limits.maxDeposit)
                ? limits.maxDeposit
                : current.limits.maxDeposit,
            minWithdraw:
              typeof limits?.minWithdraw === 'number' && Number.isFinite(limits.minWithdraw)
                ? limits.minWithdraw
                : current.limits.minWithdraw,
            maxWithdraw:
              typeof limits?.maxWithdraw === 'number' && Number.isFinite(limits.maxWithdraw)
                ? limits.maxWithdraw
                : current.limits.maxWithdraw,
          },
          notices: Array.isArray(notices) ? notices : current.notices,
          gameControls:
            gameControls && typeof gameControls === 'object' ? gameControls : current.gameControls,
        });
        appendAdminAudit({
          action: 'settings_updated',
          note: 'Updated payment numbers, notices, game controls, or transaction limits',
        });
        res.json({ ok: true, settings: next });
      });
    },
  );

  // Admin: Add or update promo gift code
  app.post(
    '/api/admin/gift-codes',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const rawCode = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
      const numericBonus = Number(req.body?.bonusAmount);
      if (!/^[A-Z0-9_-]{4,24}$/.test(rawCode)) {
        res.status(400).json({ error: 'Gift code must be 4-24 uppercase letters/numbers.' });
        return;
      }
      if (!Number.isFinite(numericBonus) || numericBonus < 1 || numericBonus > 50000) {
        res.status(400).json({ error: 'Gift bonus must be between 1 and 50,000.' });
        return;
      }

      await runLocked(() => {
        const current = readSettings();
        const nextGiftCodes = {
          ...current.giftCodes,
          [rawCode]: Number(numericBonus.toFixed(2)),
        };
        const next = writeSettings({
          ...current,
          giftCodes: nextGiftCodes,
        });
        appendAdminAudit({
          action: 'gift_code_saved',
          targetId: rawCode,
          amount: Number(numericBonus.toFixed(2)),
          note: `Saved gift code ${rawCode} (৳${numericBonus})`,
        });
        res.status(201).json({ ok: true, giftCodes: next.giftCodes });
      });
    },
  );

  // Admin: Delete a promo gift code
  app.delete(
    '/api/admin/gift-codes/:code',
    requireAdminAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const code = String(req.params.code || '').trim().toUpperCase();
      await runLocked(() => {
        const current = readSettings();
        if (!(code in current.giftCodes)) {
          res.status(404).json({ error: 'Gift code not found.' });
          return;
        }
        const nextGiftCodes = { ...current.giftCodes };
        delete nextGiftCodes[code];
        const next = writeSettings({
          ...current,
          giftCodes: nextGiftCodes,
        });
        appendAdminAudit({
          action: 'gift_code_deleted',
          targetId: code,
          note: `Deleted gift code ${code}`,
        });
        res.json({ ok: true, giftCodes: next.giftCodes });
      });
    },
  );

  // Vite dev middleware or static production build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MAX WIN server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
