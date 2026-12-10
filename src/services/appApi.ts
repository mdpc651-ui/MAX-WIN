import type { User as FirebaseUser } from 'firebase/auth';
import type {
  AdminDashboardPayload,
  AdminDepositRow,
  AdminUserDetail,
  AdminWithdrawRow,
  BalanceLedgerRecord,
  DepositMethod,
  DepositRecord,
  GameControlsConfig,
  GiftRedemptionRecord,
  NotificationPermissionState,
  PublicUser,
  ReferralSummary,
  ReferralUidCheckResult,
  SavedWithdrawAccount,
  SitePublicConfig,
  UserNotificationRecord,
  WithdrawRecord,
} from '../types/auth';
import {
  DEFAULT_GAME_CONTROLS,
  DEFAULT_NOTICES,
  DEFAULT_SITE_CONFIG,
  type WalletSnapshotPayload,
  addSavedWithdrawAccount as fsAddSavedAccount,
  adminAdjustUserBalance as fsAdminAdjustBalance,
  adminApproveDeposit as fsAdminApproveDeposit,
  adminApproveWithdrawal as fsAdminApproveWithdraw,
  adminDeleteGiftCode as fsAdminDeleteGiftCode,
  adminRejectDeposit as fsAdminRejectDeposit,
  adminRejectWithdrawal as fsAdminRejectWithdraw,
  adminSaveSiteSettings as fsAdminSaveSiteSettings,
  adminSeedStarterGiftCodes as fsAdminSeedGiftCodes,
  adminSendNotification as fsAdminSendNotification,
  adminUpdateUserProfileFields as fsAdminUpdateUserProfileFields,
  adminUpsertGiftCode as fsAdminUpsertGiftCode,
  checkReferralUid as fsCheckReferralUid,
  claimReferralChest as fsClaimReferralChest,
  claimVipBonus as fsClaimVipBonus,
  cleanWalletNumber,
  createDepositOrder as fsCreateDepositOrder,
  loadAdminDashboard as fsLoadAdminDashboard,
  loadMemberWalletSnapshot as fsLoadWalletSnapshot,
  loadReferralSummary as fsLoadReferralSummary,
  loadSitePublicConfig as fsLoadSitePublicConfig,
  loadUserNotifications as fsLoadUserNotifications,
  markMemberNotificationsRead as fsMarkNotificationsRead,
  redeemGiftCode as fsRedeemGiftCode,
  removeSavedWithdrawAccount as fsRemoveSavedAccount,
  submitDepositReceipt as fsSubmitDepositReceipt,
  submitWithdrawalOrder as fsSubmitWithdrawalOrder,
  syncUserDeviceNotificationState as fsSyncDeviceNotifications,
  updateMemberNickname as fsUpdateNickname,
  updateMemberPhone as fsUpdatePhone,
} from './firestoreService';

export function isPhoneSessionToken(authToken: string | null | undefined): boolean {
  return Boolean(
    authToken && (authToken.startsWith('mw_') || authToken === 'phone_cookie_session'),
  );
}

async function apiJson<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'X-MaxWin-Client': '1',
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(options.headers as Record<string, string> | undefined),
  };

  if (token && token !== 'phone_cookie_session' && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const resp = await fetch(url, {
    ...options,
    credentials: 'include',
    headers,
  });

  const data = (await resp.json().catch(() => ({}))) as { error?: string } & T;
  if (!resp.ok) {
    throw new Error(data.error || `Request failed (${resp.status})`);
  }
  return data;
}

export async function probePhoneSession(): Promise<PublicUser | null> {
  try {
    const data = await apiJson<{ authenticated?: boolean; user?: PublicUser | null }>(
      '/api/auth/session',
      { method: 'GET' },
    );
    if (data.authenticated && data.user) {
      return data.user;
    }
    return null;
  } catch {
    return null;
  }
}

export async function logoutPhoneSession(authToken: string | null): Promise<void> {
  try {
    await apiJson('/api/auth/logout', { method: 'POST' }, authToken);
  } catch {
    // Best-effort revocation
  }
}

export async function loadMergedSitePublicConfig(): Promise<SitePublicConfig> {
  const [fsConfig, serverRes] = await Promise.all([
    fsLoadSitePublicConfig().catch(() => DEFAULT_SITE_CONFIG),
    apiJson<Partial<SitePublicConfig>>('/api/site/config', { method: 'GET' }).catch(
      () => null,
    ),
  ]);

  const mergedAccounts = {
    nagad: cleanWalletNumber(
      'nagad',
      serverRes?.paymentAccounts?.nagad ||
        fsConfig.paymentAccounts.nagad ||
        DEFAULT_SITE_CONFIG.paymentAccounts.nagad,
    ),
    bkash: cleanWalletNumber(
      'bkash',
      serverRes?.paymentAccounts?.bkash ||
        fsConfig.paymentAccounts.bkash ||
        DEFAULT_SITE_CONFIG.paymentAccounts.bkash,
    ),
    rocket: cleanWalletNumber(
      'rocket',
      serverRes?.paymentAccounts?.rocket ||
        fsConfig.paymentAccounts.rocket ||
        DEFAULT_SITE_CONFIG.paymentAccounts.rocket,
    ),
    usdt: cleanWalletNumber(
      'usdt',
      serverRes?.paymentAccounts?.usdt ||
        fsConfig.paymentAccounts.usdt ||
        DEFAULT_SITE_CONFIG.paymentAccounts.usdt,
    ),
  };

  const notices =
    (fsConfig.notices && fsConfig.notices.length > 0 ? fsConfig.notices : null) ||
    (serverRes?.notices && serverRes.notices.length > 0 ? serverRes.notices : null) ||
    DEFAULT_NOTICES;

  const gameControls: GameControlsConfig =
    fsConfig.gameControls || serverRes?.gameControls || DEFAULT_GAME_CONTROLS;

  return {
    paymentAccounts: mergedAccounts,
    telegramUrl: fsConfig.telegramUrl || serverRes?.telegramUrl || DEFAULT_SITE_CONFIG.telegramUrl,
    limits: fsConfig.limits || serverRes?.limits || DEFAULT_SITE_CONFIG.limits,
    notices,
    gameControls,
  };
}

// -----------------------------------------------------------------------------
// Unified Member Operations (Routes cleanly between Phone API & Firestore)
// -----------------------------------------------------------------------------

export async function loadMemberWalletSnapshotUnified(
  uid: string,
  authToken: string | null,
): Promise<WalletSnapshotPayload> {
  if (!isPhoneSessionToken(authToken)) {
    return fsLoadWalletSnapshot(uid);
  }
  const [meData, walletData] = await Promise.all([
    apiJson<{ user: PublicUser }>('/api/auth/me', { method: 'GET' }, authToken),
    apiJson<{
      balance: number;
      wagerRequired: number;
      deposits: DepositRecord[];
      withdrawals: WithdrawRecord[];
      savedAccounts: SavedWithdrawAccount[];
      giftRedemptions: GiftRedemptionRecord[];
      balanceLedger: BalanceLedgerRecord[];
    }>('/api/wallet', { method: 'GET' }, authToken),
  ]);

  return {
    user: {
      ...meData.user,
      balance: walletData.balance,
      wagerRequired: walletData.wagerRequired,
      savedAccounts: walletData.savedAccounts,
    },
    balance: walletData.balance,
    wagerRequired: walletData.wagerRequired,
    deposits: walletData.deposits || [],
    withdrawals: walletData.withdrawals || [],
    savedAccounts: walletData.savedAccounts || [],
    giftRedemptions: walletData.giftRedemptions || [],
    balanceLedger: walletData.balanceLedger || [],
  };
}

export async function updateMemberNicknameUnified(
  uid: string,
  authToken: string | null,
  nickname: string,
): Promise<PublicUser> {
  if (!isPhoneSessionToken(authToken)) {
    return fsUpdateNickname(uid, nickname);
  }
  const res = await apiJson<{ user: PublicUser }>(
    '/api/auth/profile',
    { method: 'PATCH', body: JSON.stringify({ nickname }) },
    authToken,
  );
  return res.user;
}

export async function updateMemberPhoneUnified(
  uid: string,
  authToken: string | null,
  countryCode: string,
  phoneNumber: string,
): Promise<PublicUser> {
  if (!isPhoneSessionToken(authToken)) {
    return fsUpdatePhone(uid, countryCode, phoneNumber);
  }
  const res = await apiJson<{ user: PublicUser }>('/api/auth/me', { method: 'GET' }, authToken);
  return res.user;
}

export async function changePhonePassword(
  authToken: string | null,
  payload: { currentPassword: string; newPassword: string; confirmNewPassword: string },
): Promise<PublicUser> {
  const res = await apiJson<{ ok: boolean; user: PublicUser }>(
    '/api/auth/password',
    { method: 'PATCH', body: JSON.stringify(payload) },
    authToken,
  );
  return res.user;
}

export async function loadUserNotificationsUnified(
  uid: string,
  authToken: string | null,
): Promise<UserNotificationRecord[]> {
  if (!isPhoneSessionToken(authToken)) {
    return fsLoadUserNotifications(uid);
  }
  try {
    const res = await apiJson<{ notifications: UserNotificationRecord[] }>(
      '/api/notifications',
      { method: 'GET' },
      authToken,
    );
    return res.notifications || [];
  } catch {
    return [];
  }
}

export async function syncDeviceNotificationStateUnified(
  uid: string,
  authToken: string | null,
  permissionState: NotificationPermissionState,
  deliveredIds: string[] = [],
): Promise<PublicUser | null> {
  if (!isPhoneSessionToken(authToken)) {
    await fsSyncDeviceNotifications(uid, permissionState, deliveredIds);
    return null;
  }
  try {
    const res = await apiJson<{ ok: boolean; user: PublicUser }>(
      '/api/notifications/sync-device',
      { method: 'POST', body: JSON.stringify({ permissionState, deliveredIds }) },
      authToken,
    );
    return res.user;
  } catch {
    return null;
  }
}

export async function markMemberNotificationsReadUnified(
  uid: string,
  authToken: string | null,
): Promise<PublicUser> {
  if (!isPhoneSessionToken(authToken)) {
    return fsMarkNotificationsRead(uid);
  }
  const res = await apiJson<{ ok: boolean; user: PublicUser }>(
    '/api/notifications/read',
    { method: 'PATCH' },
    authToken,
  );
  return res.user;
}

export async function createDepositOrderUnified(
  uid: string,
  authToken: string | null,
  user: PublicUser,
  method: DepositMethod,
  amount: number,
  siteConfig: SitePublicConfig,
): Promise<{ deposit: DepositRecord; snapshot: WalletSnapshotPayload }> {
  if (!isPhoneSessionToken(authToken)) {
    return fsCreateDepositOrder(uid, user, method, amount, siteConfig);
  }
  const res = await apiJson<{
    balance: number;
    deposit: DepositRecord;
    deposits: DepositRecord[];
    withdrawals: WithdrawRecord[];
    savedAccounts: SavedWithdrawAccount[];
    balanceLedger: BalanceLedgerRecord[];
    user: PublicUser;
  }>('/api/wallet/deposit/order', { method: 'POST', body: JSON.stringify({ amount, method }) }, authToken);

  return {
    deposit: res.deposit,
    snapshot: {
      user: res.user,
      balance: res.balance,
      wagerRequired: res.user.wagerRequired ?? 0,
      deposits: res.deposits || [],
      withdrawals: res.withdrawals || [],
      savedAccounts: res.savedAccounts || [],
      giftRedemptions: [],
      balanceLedger: res.balanceLedger || [],
    },
  };
}

export async function submitDepositReceiptUnified(
  uid: string,
  authToken: string | null,
  user: PublicUser,
  options: {
    depositId?: string;
    txId: string;
    senderAccountNumber?: string;
    method: DepositMethod;
    amount: number;
  },
): Promise<WalletSnapshotPayload> {
  if (!isPhoneSessionToken(authToken)) {
    return fsSubmitDepositReceipt(uid, user, options);
  }
  const cleanAccount = cleanWalletNumber(options.method, options.senderAccountNumber || '');
  if (options.depositId) {
    await apiJson(
      `/api/wallet/deposit/${encodeURIComponent(options.depositId)}/receipt`,
      {
        method: 'POST',
        body: JSON.stringify({ txId: options.txId, accountNumber: cleanAccount }),
      },
      authToken,
    );
  } else {
    await apiJson(
      '/api/wallet/deposit',
      {
        method: 'POST',
        body: JSON.stringify({
          amount: options.amount,
          method: options.method,
          accountNumber: cleanAccount,
          txId: options.txId,
        }),
      },
      authToken,
    );
  }
  return loadMemberWalletSnapshotUnified(uid, authToken);
}

export async function addSavedWithdrawAccountUnified(
  uid: string,
  authToken: string | null,
  method: DepositMethod,
  accountHolder: string,
  accountNumber: string,
): Promise<{ savedAccount: SavedWithdrawAccount; savedAccounts: SavedWithdrawAccount[] }> {
  const cleanedNumber = cleanWalletNumber(method, accountNumber);
  if (!isPhoneSessionToken(authToken)) {
    return fsAddSavedAccount(uid, method, accountHolder, cleanedNumber);
  }
  const res = await apiJson<{
    savedAccount: SavedWithdrawAccount;
    savedAccounts: SavedWithdrawAccount[];
  }>(
    '/api/wallet/accounts',
    {
      method: 'POST',
      body: JSON.stringify({ method, accountHolder, accountNumber: cleanedNumber }),
    },
    authToken,
  );
  return {
    savedAccount: res.savedAccount,
    savedAccounts: res.savedAccounts || [],
  };
}

export async function removeSavedWithdrawAccountUnified(
  uid: string,
  authToken: string | null,
  accountId: string,
): Promise<SavedWithdrawAccount[]> {
  if (!isPhoneSessionToken(authToken)) {
    return fsRemoveSavedAccount(uid, accountId);
  }
  const res = await apiJson<{ savedAccounts: SavedWithdrawAccount[] }>(
    `/api/wallet/accounts/${encodeURIComponent(accountId)}`,
    { method: 'DELETE' },
    authToken,
  );
  return res.savedAccounts || [];
}

export async function submitWithdrawalOrderUnified(
  uid: string,
  authToken: string | null,
  method: DepositMethod,
  amount: number,
  accountNumber: string,
  savedAccountId?: string,
): Promise<WalletSnapshotPayload> {
  const cleanedNumber = cleanWalletNumber(method, accountNumber);
  if (!isPhoneSessionToken(authToken)) {
    return fsSubmitWithdrawalOrder(uid, method, amount, cleanedNumber);
  }
  await apiJson(
    '/api/wallet/withdraw',
    {
      method: 'POST',
      body: JSON.stringify({
        amount,
        method,
        accountNumber: cleanedNumber,
        ...(savedAccountId ? { savedAccountId } : {}),
      }),
    },
    authToken,
  );
  return loadMemberWalletSnapshotUnified(uid, authToken);
}

export async function redeemGiftCodeUnified(
  uid: string,
  authToken: string | null,
  code: string,
): Promise<{ bonusAmount: number; snapshot: WalletSnapshotPayload }> {
  if (!isPhoneSessionToken(authToken)) {
    return fsRedeemGiftCode(uid, code);
  }
  const res = await apiJson<{ bonusAmount: number }>(
    '/api/gifts/redeem',
    { method: 'POST', body: JSON.stringify({ code }) },
    authToken,
  );
  const snapshot = await loadMemberWalletSnapshotUnified(uid, authToken);
  return { bonusAmount: res.bonusAmount, snapshot };
}

export async function claimVipBonusUnified(
  uid: string,
  authToken: string | null,
  level: 1 | 2,
  kind: 'level' | 'monthly',
): Promise<{ bonusAmount: number; user: PublicUser }> {
  if (!isPhoneSessionToken(authToken)) {
    return fsClaimVipBonus(uid, level, kind);
  }
  const endpoint = kind === 'level' ? '/api/vip/claim-level-bonus' : '/api/vip/claim-monthly-bonus';
  const res = await apiJson<{ bonusAmount: number; user: PublicUser }>(
    endpoint,
    { method: 'POST', body: JSON.stringify({ level }) },
    authToken,
  );
  return { bonusAmount: res.bonusAmount, user: res.user };
}

export async function loadReferralSummaryUnified(
  uid: string,
  authToken: string | null,
): Promise<ReferralSummary> {
  if (!isPhoneSessionToken(authToken)) {
    return fsLoadReferralSummary(uid);
  }
  return apiJson<ReferralSummary>('/api/referral/summary', { method: 'GET' }, authToken);
}

export async function checkReferralUidUnified(
  uid: string,
  authToken: string | null,
  targetUidInput: string,
): Promise<ReferralUidCheckResult> {
  if (!isPhoneSessionToken(authToken)) {
    return fsCheckReferralUid(uid, targetUidInput);
  }
  return apiJson<ReferralUidCheckResult>(
    `/api/referral/check-uid?uid=${encodeURIComponent(targetUidInput.trim())}`,
    { method: 'GET' },
    authToken,
  );
}

export async function claimReferralChestUnified(
  uid: string,
  authToken: string | null,
  targetCount: number,
): Promise<{
  bonusAmount: number;
  claimedTiers: number[];
  balance: number;
  user: PublicUser;
}> {
  if (!isPhoneSessionToken(authToken)) {
    return fsClaimReferralChest(uid, targetCount);
  }
  const res = await apiJson<{
    bonusAmount: number;
    claimedTiers: number[];
    balance: number;
    user: PublicUser;
  }>(
    '/api/referral/claim-chest',
    { method: 'POST', body: JSON.stringify({ targetCount }) },
    authToken,
  );
  return res;
}

// -----------------------------------------------------------------------------
// Unified Admin Control (Merges Google/Firestore + Phone/Express Backends)
// -----------------------------------------------------------------------------

async function adminServerFetch<T>(
  firebaseUser: FirebaseUser,
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const idToken = await firebaseUser.getIdToken();
  return apiJson<T>(url, {
    ...options,
    headers: {
      Authorization: `Firebase ${idToken}`,
      ...(options.headers as Record<string, string> | undefined),
    },
  });
}

export async function loadUnifiedAdminDashboard(
  firebaseUser: FirebaseUser,
): Promise<AdminDashboardPayload> {
  const [fsDash, phoneDash] = await Promise.all([
    fsLoadAdminDashboard(),
    adminServerFetch<AdminDashboardPayload>(firebaseUser, '/api/admin/dashboard', {
      method: 'GET',
    }).catch(() => null),
  ]);

  if (!phoneDash) {
    return fsDash;
  }

  const users: AdminUserDetail[] = [...fsDash.users, ...phoneDash.users].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  const deposits: AdminDepositRow[] = [...fsDash.deposits, ...phoneDash.deposits].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  const withdrawals: AdminWithdrawRow[] = [...fsDash.withdrawals, ...phoneDash.withdrawals].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  const notifications: UserNotificationRecord[] = [
    ...(fsDash.notifications || []),
    ...(phoneDash.notifications || []),
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const auditLogs = [...fsDash.auditLogs, ...phoneDash.auditLogs]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 150);

  return {
    envManaged: true,
    summary: {
      totalUsers: fsDash.summary.totalUsers + phoneDash.summary.totalUsers,
      totalUserBalances: Number(
        (fsDash.summary.totalUserBalances + phoneDash.summary.totalUserBalances).toFixed(2),
      ),
      totalTurnover: Number(
        (fsDash.summary.totalTurnover + phoneDash.summary.totalTurnover).toFixed(2),
      ),
      totalWagerRequired: Number(
        (fsDash.summary.totalWagerRequired + phoneDash.summary.totalWagerRequired).toFixed(2),
      ),
      pendingDepositsCount:
        fsDash.summary.pendingDepositsCount + phoneDash.summary.pendingDepositsCount,
      pendingDepositsAmount: Number(
        (
          fsDash.summary.pendingDepositsAmount + phoneDash.summary.pendingDepositsAmount
        ).toFixed(2),
      ),
      toBePaidDepositsCount:
        fsDash.summary.toBePaidDepositsCount + phoneDash.summary.toBePaidDepositsCount,
      completedDepositsCount:
        fsDash.summary.completedDepositsCount + phoneDash.summary.completedDepositsCount,
      completedDepositsAmount: Number(
        (
          fsDash.summary.completedDepositsAmount + phoneDash.summary.completedDepositsAmount
        ).toFixed(2),
      ),
      pendingWithdrawalsCount:
        fsDash.summary.pendingWithdrawalsCount + phoneDash.summary.pendingWithdrawalsCount,
      pendingWithdrawalsAmount: Number(
        (
          fsDash.summary.pendingWithdrawalsAmount + phoneDash.summary.pendingWithdrawalsAmount
        ).toFixed(2),
      ),
      completedWithdrawalsCount:
        fsDash.summary.completedWithdrawalsCount + phoneDash.summary.completedWithdrawalsCount,
      completedWithdrawalsAmount: Number(
        (
          fsDash.summary.completedWithdrawalsAmount +
          phoneDash.summary.completedWithdrawalsAmount
        ).toFixed(2),
      ),
    },
    deposits,
    withdrawals,
    users,
    settings: {
      ...fsDash.settings,
      giftCodes: {
        ...phoneDash.settings.giftCodes,
        ...fsDash.settings.giftCodes,
      },
    },
    auditLogs,
    notifications,
  };
}

export async function unifiedApproveDeposit(
  firebaseUser: FirebaseUser,
  dep: AdminDepositRow,
): Promise<void> {
  if (dep.authSource === 'phone') {
    await adminServerFetch(
      firebaseUser,
      `/api/admin/deposits/${encodeURIComponent(dep.userId)}/${encodeURIComponent(dep.id)}/approve`,
      { method: 'POST' },
    );
    return;
  }
  await fsAdminApproveDeposit(firebaseUser.uid, dep);
}

export async function unifiedRejectDeposit(
  firebaseUser: FirebaseUser,
  dep: AdminDepositRow,
  reason?: string,
): Promise<void> {
  if (dep.authSource === 'phone') {
    await adminServerFetch(
      firebaseUser,
      `/api/admin/deposits/${encodeURIComponent(dep.userId)}/${encodeURIComponent(dep.id)}/reject`,
      { method: 'POST', body: JSON.stringify({ reason }) },
    );
    return;
  }
  await fsAdminRejectDeposit(firebaseUser.uid, dep, reason);
}

export async function unifiedApproveWithdrawal(
  firebaseUser: FirebaseUser,
  wd: AdminWithdrawRow,
): Promise<void> {
  if (wd.authSource === 'phone') {
    await adminServerFetch(
      firebaseUser,
      `/api/admin/withdrawals/${encodeURIComponent(wd.userId)}/${encodeURIComponent(wd.id)}/approve`,
      { method: 'POST' },
    );
    return;
  }
  await fsAdminApproveWithdraw(firebaseUser.uid, wd);
}

export async function unifiedRejectWithdrawal(
  firebaseUser: FirebaseUser,
  wd: AdminWithdrawRow,
  reason?: string,
): Promise<void> {
  if (wd.authSource === 'phone') {
    await adminServerFetch(
      firebaseUser,
      `/api/admin/withdrawals/${encodeURIComponent(wd.userId)}/${encodeURIComponent(wd.id)}/reject`,
      { method: 'POST', body: JSON.stringify({ reason }) },
    );
    return;
  }
  await fsAdminRejectWithdraw(firebaseUser.uid, wd, reason);
}

export async function unifiedAdjustUserBalance(
  firebaseUser: FirebaseUser,
  targetUser: AdminUserDetail,
  mode: 'credit' | 'debit',
  amount: number,
  note: string,
  addWager: boolean,
): Promise<void> {
  if (targetUser.authSource === 'phone') {
    await adminServerFetch(
      firebaseUser,
      `/api/admin/users/${encodeURIComponent(targetUser.id)}/adjust-balance`,
      {
        method: 'POST',
        body: JSON.stringify({ mode, amount, note, addWager }),
      },
    );
    return;
  }
  await fsAdminAdjustBalance(firebaseUser.uid, targetUser, mode, amount, note, addWager);
}

export async function unifiedUpdateUserProfile(
  firebaseUser: FirebaseUser,
  targetUser: AdminUserDetail,
  fields: {
    nickname?: string;
    tier?: 'VIP0' | 'VIP1' | 'VIP2';
    turnover?: number;
    wagerRequired?: number;
    qualifiedReferralCount?: number;
  },
): Promise<void> {
  if (targetUser.authSource === 'phone') {
    await adminServerFetch(
      firebaseUser,
      `/api/admin/users/${encodeURIComponent(targetUser.id)}/profile`,
      { method: 'PATCH', body: JSON.stringify(fields) },
    );
    return;
  }
  await fsAdminUpdateUserProfileFields(firebaseUser.uid, targetUser, fields);
}

export async function unifiedSendNotification(
  firebaseUser: FirebaseUser,
  payload: {
    targetUserId: string;
    targetSource: 'firebase' | 'phone' | 'ALL';
    uid?: string;
    nickname?: string;
    fullPhone?: string;
    permissionState?: NotificationPermissionState;
    title: string;
    body: string;
    type: UserNotificationRecord['type'];
  },
): Promise<void> {
  const tasks: Promise<unknown>[] = [];
  if (payload.targetSource === 'ALL' || payload.targetSource === 'firebase') {
    tasks.push(
      fsAdminSendNotification(firebaseUser.uid, {
        targetUserId: payload.targetSource === 'ALL' ? 'ALL' : payload.targetUserId,
        uid: payload.uid,
        nickname: payload.nickname,
        fullPhone: payload.fullPhone,
        permissionState: payload.permissionState,
        title: payload.title,
        body: payload.body,
        type: payload.type,
      }),
    );
  }
  if (payload.targetSource === 'ALL' || payload.targetSource === 'phone') {
    tasks.push(
      adminServerFetch(firebaseUser, '/api/admin/notifications/send', {
        method: 'POST',
        body: JSON.stringify({
          targetUserId: payload.targetSource === 'ALL' ? 'ALL' : payload.targetUserId,
          title: payload.title,
          body: payload.body,
          type: payload.type,
        }),
      }).catch(() => null),
    );
  }
  await Promise.all(tasks);
}

export async function unifiedSaveSiteSettings(
  firebaseUser: FirebaseUser,
  config: SitePublicConfig,
): Promise<void> {
  await Promise.all([
    fsAdminSaveSiteSettings(firebaseUser.uid, config),
    adminServerFetch(firebaseUser, '/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        paymentAccounts: {
          nagad: cleanWalletNumber('nagad', config.paymentAccounts.nagad),
          bkash: cleanWalletNumber('bkash', config.paymentAccounts.bkash),
          rocket: cleanWalletNumber('rocket', config.paymentAccounts.rocket),
          usdt: cleanWalletNumber('usdt', config.paymentAccounts.usdt),
        },
        telegramUrl: config.telegramUrl,
        limits: config.limits,
        notices: config.notices,
        gameControls: config.gameControls,
      }),
    }).catch(() => null),
  ]);
}

export async function unifiedUpsertGiftCode(
  firebaseUser: FirebaseUser,
  code: string,
  bonusAmount: number,
): Promise<void> {
  await Promise.all([
    fsAdminUpsertGiftCode(firebaseUser.uid, code, bonusAmount),
    adminServerFetch(firebaseUser, '/api/admin/gift-codes', {
      method: 'POST',
      body: JSON.stringify({ code, bonusAmount }),
    }).catch(() => null),
  ]);
}

export async function unifiedDeleteGiftCode(
  firebaseUser: FirebaseUser,
  code: string,
): Promise<void> {
  await Promise.all([
    fsAdminDeleteGiftCode(firebaseUser.uid, code),
    adminServerFetch(firebaseUser, `/api/admin/gift-codes/${encodeURIComponent(code)}`, {
      method: 'DELETE',
    }).catch(() => null),
  ]);
}

export async function unifiedSeedGiftCodes(firebaseUser: FirebaseUser): Promise<void> {
  await Promise.all([
    fsAdminSeedGiftCodes(firebaseUser.uid),
    adminServerFetch(firebaseUser, '/api/admin/gift-codes', {
      method: 'POST',
      body: JSON.stringify({ code: 'MAXWIN100', bonusAmount: 100 }),
    }).catch(() => null),
    adminServerFetch(firebaseUser, '/api/admin/gift-codes', {
      method: 'POST',
      body: JSON.stringify({ code: 'VIPFREE50', bonusAmount: 50 }),
    }).catch(() => null),
  ]);
}
