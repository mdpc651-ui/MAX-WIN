import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  Bell,
  Copy,
  ExternalLink,
  Megaphone,
  Plus,
  Send,
  ShieldAlert,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  DEFAULT_GAME_CONTROLS,
  DEFAULT_NOTICES,
  PRIMARY_ADMIN_EMAIL,
  cleanWalletNumber,
  getFriendlyFirebaseError,
  verifyIsAdmin,
} from '../services/firestoreService';
import {
  loadUnifiedAdminDashboard,
  unifiedAdjustUserBalance,
  unifiedApproveDeposit,
  unifiedApproveWithdrawal,
  unifiedDeleteGiftCode,
  unifiedRejectDeposit,
  unifiedRejectWithdrawal,
  unifiedSaveSiteSettings,
  unifiedSeedGiftCodes,
  unifiedSendNotification,
  unifiedUpdateUserProfile,
  unifiedUpsertGiftCode,
} from '../services/appApi';
import type {
  AdminDashboardPayload,
  AdminDepositRow,
  AdminUserDetail,
  AdminWithdrawRow,
  DepositMethod,
  GameControlsConfig,
  NotificationPermissionState,
  SiteNoticeItem,
  UserNotificationRecord,
} from '../types/auth';
import { IconCheck, IconClose, IconRefresh, IconSpinner } from './PremiumIcons';

type AdminTab = 'overview' | 'deposits' | 'withdrawals' | 'users' | 'notifications' | 'settings';
type DepositFilter = 'pending' | 'to_be_paid' | 'completed' | 'rejected' | 'all';
type WithdrawFilter = 'pending' | 'completed' | 'rejected' | 'all';
type NotificationDeliveryFilter = 'all' | 'delivered' | 'queued';

interface AdminPanelProps {
  onExitAdmin: () => void;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${d} ${hh}:${mm}`;
}

function formatMoney(amount: number): string {
  return `৳${Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function methodBadgeLabel(method: DepositMethod): string {
  if (method === 'nagad') return 'Nagad';
  if (method === 'bkash') return 'bKash';
  if (method === 'rocket') return 'Rocket';
  return 'USDT TRC20';
}

function statusPillClasses(status: 'to_be_paid' | 'pending' | 'completed' | 'rejected'): string {
  if (status === 'completed') {
    return 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300';
  }
  if (status === 'rejected') {
    return 'border-rose-500/35 bg-rose-500/15 text-rose-300';
  }
  if (status === 'pending') {
    return 'border-amber-500/35 bg-amber-500/15 text-amber-300';
  }
  return 'border-purple-400/35 bg-purple-500/15 text-purple-200';
}

function authSourceBadge(source?: 'firebase' | 'phone') {
  if (source === 'phone') {
    return (
      <span className="inline-flex items-center rounded border border-sky-400/35 bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-sky-300">
        Phone
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded border border-[#F5C542]/35 bg-[#F5C542]/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#F5C542]">
      Google
    </span>
  );
}

function permissionBadge(state?: NotificationPermissionState) {
  if (state === 'granted') {
    return (
      <span className="inline-flex items-center rounded border border-emerald-500/35 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
        OS: Granted
      </span>
    );
  }
  if (state === 'denied') {
    return (
      <span className="inline-flex items-center rounded border border-rose-500/35 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-300">
        OS: Blocked
      </span>
    );
  }
  if (state === 'unsupported') {
    return (
      <span className="inline-flex items-center rounded border border-white/15 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#9D8EC4]">
        OS: Unsupported
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
      OS: Pending
    </span>
  );
}

export default function AdminPanel({ onExitAdmin }: AdminPanelProps) {
  const [adminUser, setAdminUser] = useState<FirebaseUser | null>(null);
  const [unauthorizedEmail, setUnauthorizedEmail] = useState<string | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [dashboard, setDashboard] = useState<AdminDashboardPayload | null>(null);
  const [loadingDashboard, setLoadingDashboard] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedAdminLink, setCopiedAdminLink] = useState(false);

  // Filters & search
  const [depositFilter, setDepositFilter] = useState<DepositFilter>('pending');
  const [depositSearch, setDepositSearch] = useState('');
  const [withdrawFilter, setWithdrawFilter] = useState<WithdrawFilter>('pending');
  const [withdrawSearch, setWithdrawSearch] = useState('');
  const [userSearch, setUserSearch] = useState('');
  const [notifSearch, setNotifSearch] = useState('');
  const [notifFilter, setNotifFilter] = useState<NotificationDeliveryFilter>('all');

  // Selected user management modal
  const [selectedUser, setSelectedUser] = useState<AdminUserDetail | null>(null);
  const [adjustMode, setAdjustMode] = useState<'credit' | 'debit'>('credit');
  const [adjustAmount, setAdjustAmount] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [adjustAddWager, setAdjustAddWager] = useState(true);
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);

  // Selected user profile edit state
  const [editNickname, setEditNickname] = useState('');
  const [editTier, setEditTier] = useState<'VIP0' | 'VIP1' | 'VIP2'>('VIP0');
  const [editTurnover, setEditTurnover] = useState('0');
  const [editWagerRequired, setEditWagerRequired] = useState('0');
  const [editQualifiedRefs, setEditQualifiedRefs] = useState('0');
  const [savingUserProfile, setSavingUserProfile] = useState(false);

  // Selected user quick message state
  const [quickMsgTitle, setQuickMsgTitle] = useState('');
  const [quickMsgBody, setQuickMsgBody] = useState('');
  const [quickMsgType, setQuickMsgType] = useState<UserNotificationRecord['type']>('admin_message');
  const [sendingQuickMsg, setSendingQuickMsg] = useState(false);

  // Notifications tab composer state
  const [notifTargetKey, setNotifTargetKey] = useState<string>('ALL');
  const [notifType, setNotifType] = useState<UserNotificationRecord['type']>('admin_message');
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [sendingNotif, setSendingNotif] = useState(false);

  // Rejection reason modal
  const [rejectModal, setRejectModal] = useState<
    | { kind: 'deposit'; item: AdminDepositRow }
    | { kind: 'withdraw'; item: AdminWithdrawRow }
    | null
  >(null);
  const [rejectReason, setRejectReason] = useState('');

  // Settings form state (payment accounts, limits, notices, game controls)
  const [nagadNumber, setNagadNumber] = useState('');
  const [bkashNumber, setBkashNumber] = useState('');
  const [rocketNumber, setRocketNumber] = useState('');
  const [usdtAddress, setUsdtAddress] = useState('');
  const [telegramUrl, setTelegramUrl] = useState('');
  const [minDeposit, setMinDeposit] = useState('100');
  const [maxDeposit, setMaxDeposit] = useState('50000');
  const [minWithdraw, setMinWithdraw] = useState('100');
  const [maxWithdraw, setMaxWithdraw] = useState('50000');
  const [noticesList, setNoticesList] = useState<SiteNoticeItem[]>(DEFAULT_NOTICES);
  const [newNoticeTag, setNewNoticeTag] = useState('ঘোষণা');
  const [newNoticeTitle, setNewNoticeTitle] = useState('');
  const [newNoticeBody, setNewNoticeBody] = useState('');
  const [gameControls, setGameControls] = useState<GameControlsConfig>(DEFAULT_GAME_CONTROLS);
  const [savingSettings, setSavingSettings] = useState(false);

  // Gift code form
  const [newGiftCode, setNewGiftCode] = useState('');
  const [newGiftBonus, setNewGiftBonus] = useState('');
  const [savingGift, setSavingGift] = useState(false);

  const adminPanelUrl = useMemo(() => {
    if (typeof window === 'undefined') return '/#/admin';
    return `${window.location.origin}/#/admin`;
  }, []);

  const showToast = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3400);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      void (async () => {
        if (!firebaseUser) {
          setAdminUser(null);
          setUnauthorizedEmail(null);
          setDashboard(null);
          setSelectedUser(null);
          setStatusLoading(false);
          return;
        }
        setStatusLoading(true);
        try {
          const isAdmin = await verifyIsAdmin(firebaseUser);
          if (isAdmin) {
            setAdminUser(firebaseUser);
            setUnauthorizedEmail(null);
            setAuthError(null);
          } else {
            setAdminUser(null);
            setUnauthorizedEmail(firebaseUser.email || firebaseUser.uid);
          }
        } catch {
          setAdminUser(null);
          setAuthError('Could not verify Firebase admin permissions.');
        } finally {
          setStatusLoading(false);
        }
      })();
    });
    return () => unsubscribe();
  }, []);

  const hydrateUserModalFields = useCallback((u: AdminUserDetail) => {
    setEditNickname(u.nickname);
    const tierUpper = String(u.tier || 'VIP0').toUpperCase();
    setEditTier(tierUpper === 'VIP2' ? 'VIP2' : tierUpper === 'VIP1' ? 'VIP1' : 'VIP0');
    setEditTurnover(String(u.turnover ?? 0));
    setEditWagerRequired(String(u.wagerRequired ?? 0));
    setEditQualifiedRefs(String(u.qualifiedReferralCount ?? u.referralCount ?? 0));
  }, []);

  const hydrateSettingsForm = useCallback((payload: AdminDashboardPayload) => {
    setNagadNumber(cleanWalletNumber('nagad', payload.settings.paymentAccounts.nagad));
    setBkashNumber(cleanWalletNumber('bkash', payload.settings.paymentAccounts.bkash));
    setRocketNumber(cleanWalletNumber('rocket', payload.settings.paymentAccounts.rocket));
    setUsdtAddress(cleanWalletNumber('usdt', payload.settings.paymentAccounts.usdt));
    setTelegramUrl(payload.settings.telegramUrl);
    setMinDeposit(String(payload.settings.limits.minDeposit));
    setMaxDeposit(String(payload.settings.limits.maxDeposit));
    setMinWithdraw(String(payload.settings.limits.minWithdraw));
    setMaxWithdraw(String(payload.settings.limits.maxWithdraw));
    setNoticesList(
      payload.settings.notices && payload.settings.notices.length > 0
        ? payload.settings.notices
        : DEFAULT_NOTICES,
    );
    setGameControls(payload.settings.gameControls || DEFAULT_GAME_CONTROLS);
  }, []);

  const fetchDashboard = useCallback(
    async (userOverride?: FirebaseUser | null) => {
      const targetUser = userOverride ?? adminUser;
      if (!targetUser) return;
      setLoadingDashboard(true);
      try {
        const data = await loadUnifiedAdminDashboard(targetUser);
        setDashboard(data);
        hydrateSettingsForm(data);
        setSelectedUser((prev) => {
          if (!prev) return null;
          const updated = data.users.find(
            (u) => u.id === prev.id && (u.authSource || 'firebase') === (prev.authSource || 'firebase'),
          );
          if (updated) {
            hydrateUserModalFields(updated);
          }
          return updated || null;
        });
      } catch (err) {
        showToast('error', getFriendlyFirebaseError(err, 'Failed to refresh admin data.'));
      } finally {
        setLoadingDashboard(false);
      }
    },
    [adminUser, hydrateSettingsForm, hydrateUserModalFields, showToast],
  );

  useEffect(() => {
    if (adminUser) {
      void fetchDashboard(adminUser);
    }
  }, [adminUser, fetchDashboard]);

  const handleCopyAdminUrl = async () => {
    try {
      await navigator.clipboard.writeText(adminPanelUrl);
      setCopiedAdminLink(true);
      window.setTimeout(() => setCopiedAdminLink(false), 2000);
    } catch {
      showToast('error', 'Could not copy link automatically.');
    }
  };

  const handleGoogleAdminLogin = async () => {
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const allowed = await verifyIsAdmin(cred.user);
      if (!allowed) {
        setUnauthorizedEmail(cred.user.email || cred.user.uid);
        setAuthError(
          `Access denied for ${cred.user.email || 'this account'}. Sign in with ${PRIMARY_ADMIN_EMAIL}.`,
        );
      } else {
        setUnauthorizedEmail(null);
        setAdminUser(cred.user);
      }
    } catch (err) {
      setAuthError(
        getFriendlyFirebaseError(err, 'Google sign-in failed. Please allow the popup and retry.'),
      );
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSwitchAdminAccount = async () => {
    setAuthError(null);
    try {
      await signOut(auth);
      setUnauthorizedEmail(null);
      await handleGoogleAdminLogin();
    } catch {
      setAuthError('Could not switch account.');
    }
  };

  const handleAdminLogout = async () => {
    try {
      await signOut(auth);
    } catch {
      // Ignore sign-out errors
    }
    setAdminUser(null);
    setUnauthorizedEmail(null);
    setDashboard(null);
    setSelectedUser(null);
  };

  const handleApproveDeposit = async (dep: AdminDepositRow) => {
    if (!adminUser) return;
    setActionBusyId(dep.id);
    try {
      await unifiedApproveDeposit(adminUser, dep);
      showToast(
        'success',
        `Approved ${formatMoney(dep.amount)} for UID ${dep.uid} (+1x wager added).`,
      );
      await fetchDashboard();
    } catch (err) {
      showToast('error', getFriendlyFirebaseError(err, 'Could not approve deposit.'));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleApproveWithdraw = async (wd: AdminWithdrawRow) => {
    if (!adminUser) return;
    setActionBusyId(wd.id);
    try {
      await unifiedApproveWithdrawal(adminUser, wd);
      showToast('success', `Marked ${formatMoney(wd.amount)} withdrawal as Paid.`);
      await fetchDashboard();
    } catch (err) {
      showToast('error', getFriendlyFirebaseError(err, 'Could not complete withdrawal.'));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleConfirmReject = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminUser || !rejectModal) return;

    const id = rejectModal.item.id;
    setActionBusyId(id);
    try {
      if (rejectModal.kind === 'deposit') {
        await unifiedRejectDeposit(
          adminUser,
          rejectModal.item,
          rejectReason.trim() || undefined,
        );
      } else {
        await unifiedRejectWithdrawal(
          adminUser,
          rejectModal.item,
          rejectReason.trim() || undefined,
        );
      }
      showToast(
        'success',
        rejectModal.kind === 'deposit'
          ? 'Deposit rejected.'
          : 'Withdrawal rejected & refunded to user wallet.',
      );
      setRejectModal(null);
      setRejectReason('');
      await fetchDashboard();
    } catch (err) {
      showToast('error', getFriendlyFirebaseError(err, 'Rejection failed.'));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleAdjustBalance = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminUser || !selectedUser) return;
    const numericAmount = Number(adjustAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      showToast('error', 'Enter a valid amount.');
      return;
    }

    setAdjustSubmitting(true);
    try {
      await unifiedAdjustUserBalance(
        adminUser,
        selectedUser,
        adjustMode,
        numericAmount,
        adjustNote.trim(),
        adjustMode === 'credit' ? adjustAddWager : false,
      );
      showToast(
        'success',
        `${adjustMode === 'credit' ? 'Credited' : 'Debited'} ${formatMoney(numericAmount)} for UID ${selectedUser.uid}.`,
      );
      setAdjustAmount('');
      setAdjustNote('');
      await fetchDashboard();
    } catch (err) {
      showToast('error', getFriendlyFirebaseError(err, 'Balance adjustment failed.'));
    } finally {
      setAdjustSubmitting(false);
    }
  };

  const handleSaveUserProfileFields = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminUser || !selectedUser) return;
    setSavingUserProfile(true);
    try {
      await unifiedUpdateUserProfile(adminUser, selectedUser, {
        nickname: editNickname.trim() || selectedUser.nickname,
        tier: editTier,
        turnover: Math.max(0, Number(editTurnover) || 0),
        wagerRequired: Math.max(0, Number(editWagerRequired) || 0),
        qualifiedReferralCount: Math.max(0, Math.floor(Number(editQualifiedRefs) || 0)),
      });
      showToast('success', `Updated player profile & stats for UID ${selectedUser.uid}.`);
      await fetchDashboard();
    } catch (err) {
      showToast('error', getFriendlyFirebaseError(err, 'Could not update player fields.'));
    } finally {
      setSavingUserProfile(false);
    }
  };

  const handleSendQuickUserMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminUser || !selectedUser) return;
    const title = quickMsgTitle.trim();
    const body = quickMsgBody.trim();
    if (!title || !body) {
      showToast('error', 'Enter both title and message.');
      return;
    }

    setSendingQuickMsg(true);
    try {
      await unifiedSendNotification(adminUser, {
        targetUserId: selectedUser.id,
        targetSource: selectedUser.authSource === 'phone' ? 'phone' : 'firebase',
        uid: selectedUser.uid,
        nickname: selectedUser.nickname,
        fullPhone: selectedUser.fullPhone,
        permissionState: selectedUser.notificationPermission,
        title,
        body,
        type: quickMsgType,
      });
      showToast('success', `Mobile notification sent to UID ${selectedUser.uid}.`);
      setQuickMsgTitle('');
      setQuickMsgBody('');
      await fetchDashboard();
    } catch (err) {
      showToast('error', getFriendlyFirebaseError(err, 'Could not send notification.'));
    } finally {
      setSendingQuickMsg(false);
    }
  };

  const handleSendComposerNotification = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminUser) return;
    const title = notifTitle.trim();
    const body = notifBody.trim();
    if (!title || !body) {
      showToast('error', 'Enter notification title and message.');
      return;
    }

    setSendingNotif(true);
    try {
      if (notifTargetKey === 'ALL') {
        await unifiedSendNotification(adminUser, {
          targetUserId: 'ALL',
          targetSource: 'ALL',
          title,
          body,
          type: notifType,
        });
        showToast('success', 'Broadcast notification queued for all Google & Phone users.');
      } else {
        const target = (dashboard?.users || []).find(
          (u) => `${u.authSource || 'firebase'}:${u.id}` === notifTargetKey,
        );
        if (!target) {
          showToast('error', 'Selected target user no longer exists.');
          setSendingNotif(false);
          return;
        }
        await unifiedSendNotification(adminUser, {
          targetUserId: target.id,
          targetSource: target.authSource === 'phone' ? 'phone' : 'firebase',
          uid: target.uid,
          nickname: target.nickname,
          fullPhone: target.fullPhone,
          permissionState: target.notificationPermission,
          title,
          body,
          type: notifType,
        });
        showToast('success', `Notification sent to ${target.nickname} (UID ${target.uid}).`);
      }
      setNotifTitle('');
      setNotifBody('');
      await fetchDashboard();
    } catch (err) {
      showToast('error', getFriendlyFirebaseError(err, 'Failed to dispatch notification.'));
    } finally {
      setSendingNotif(false);
    }
  };

  const handleAddNotice = () => {
    const title = newNoticeTitle.trim();
    const body = newNoticeBody.trim();
    if (!title || !body) {
      showToast('error', 'Enter notice title and body before adding.');
      return;
    }
    const item: SiteNoticeItem = {
      id: `notice-${Date.now()}`,
      tag: newNoticeTag.trim() || 'ঘোষণা',
      title,
      body,
      createdAt: new Date().toISOString(),
    };
    setNoticesList((prev) => [item, ...prev]);
    setNewNoticeTitle('');
    setNewNoticeBody('');
  };

  const handleUpdateNoticeField = (
    idx: number,
    field: 'tag' | 'title' | 'body',
    value: string,
  ) => {
    setNoticesList((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item)),
    );
  };

  const handleDeleteNotice = (idx: number) => {
    setNoticesList((prev) => prev.filter((_, i) => i !== idx));
  };

  const persistAllSettings = async (successMessage: string) => {
    if (!adminUser) return;
    setSavingSettings(true);
    try {
      const cleanedNotices = noticesList
        .map((n) => ({
          ...n,
          tag: n.tag.trim() || 'ঘোষণা',
          title: n.title.trim(),
          body: n.body.trim(),
        }))
        .filter((n) => n.title && n.body);

      await unifiedSaveSiteSettings(adminUser, {
        paymentAccounts: {
          nagad: cleanWalletNumber('nagad', nagadNumber),
          bkash: cleanWalletNumber('bkash', bkashNumber),
          rocket: cleanWalletNumber('rocket', rocketNumber),
          usdt: cleanWalletNumber('usdt', usdtAddress),
        },
        telegramUrl: telegramUrl.trim(),
        limits: {
          minDeposit: Number(minDeposit),
          maxDeposit: Number(maxDeposit),
          minWithdraw: Number(minWithdraw),
          maxWithdraw: Number(maxWithdraw),
        },
        notices: cleanedNotices.length > 0 ? cleanedNotices : DEFAULT_NOTICES,
        gameControls: {
          comingSoonMessage:
            gameControls.comingSoonMessage.trim() || DEFAULT_GAME_CONTROLS.comingSoonMessage,
          maintenanceMode: Boolean(gameControls.maintenanceMode),
          maintenanceMessage:
            gameControls.maintenanceMessage.trim() || DEFAULT_GAME_CONTROLS.maintenanceMessage,
        },
      });
      showToast('success', successMessage);
      await fetchDashboard();
    } catch (err) {
      showToast('error', getFriendlyFirebaseError(err, 'Could not save site settings.'));
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    await persistAllSettings('Payment numbers, support link, and limits updated.');
  };

  const handleAddGiftCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminUser) return;
    const code = newGiftCode.trim().toUpperCase();
    const bonusAmount = Number(newGiftBonus);
    if (!/^[A-Z0-9_-]{4,24}$/.test(code) || !Number.isFinite(bonusAmount) || bonusAmount <= 0) {
      showToast('error', 'Enter a 4-24 char uppercase code and valid bonus amount.');
      return;
    }

    setSavingGift(true);
    try {
      await unifiedUpsertGiftCode(adminUser, code, bonusAmount);
      showToast('success', `Gift code ${code} saved across Google & Phone systems.`);
      setNewGiftCode('');
      setNewGiftBonus('');
      await fetchDashboard();
    } catch (err) {
      showToast('error', getFriendlyFirebaseError(err, 'Could not save gift code.'));
    } finally {
      setSavingGift(false);
    }
  };

  const handleDeleteGiftCode = async (code: string) => {
    if (!adminUser) return;
    setActionBusyId(`gift:${code}`);
    try {
      await unifiedDeleteGiftCode(adminUser, code);
      showToast('success', `Deleted gift code ${code}.`);
      await fetchDashboard();
    } catch (err) {
      showToast('error', getFriendlyFirebaseError(err, 'Could not delete gift code.'));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSeedStarterGiftCodes = async () => {
    if (!adminUser) return;
    setSavingGift(true);
    try {
      await unifiedSeedGiftCodes(adminUser);
      showToast('success', 'Seeded MAXWIN100 (৳100) and VIPFREE50 (৳50).');
      await fetchDashboard();
    } catch (err) {
      showToast('error', getFriendlyFirebaseError(err, 'Could not seed starter gift codes.'));
    } finally {
      setSavingGift(false);
    }
  };

  const filteredDeposits = useMemo(() => {
    const list = dashboard?.deposits || [];
    const q = depositSearch.trim().toLowerCase();
    return list.filter((item) => {
      if (depositFilter !== 'all' && item.status !== depositFilter) return false;
      if (!q) return true;
      return (
        item.uid.toLowerCase().includes(q) ||
        (item.orderId || '').toLowerCase().includes(q) ||
        item.txId.toLowerCase().includes(q) ||
        item.fullPhone.toLowerCase().includes(q) ||
        item.accountNumber.toLowerCase().includes(q)
      );
    });
  }, [dashboard?.deposits, depositFilter, depositSearch]);

  const filteredWithdrawals = useMemo(() => {
    const list = dashboard?.withdrawals || [];
    const q = withdrawSearch.trim().toLowerCase();
    return list.filter((item) => {
      if (withdrawFilter !== 'all' && item.status !== withdrawFilter) return false;
      if (!q) return true;
      return (
        item.uid.toLowerCase().includes(q) ||
        (item.orderId || '').toLowerCase().includes(q) ||
        item.accountNumber.toLowerCase().includes(q) ||
        item.fullPhone.toLowerCase().includes(q)
      );
    });
  }, [dashboard?.withdrawals, withdrawFilter, withdrawSearch]);

  const filteredUsers = useMemo(() => {
    const list = dashboard?.users || [];
    const q = userSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (u) =>
        u.uid.toLowerCase().includes(q) ||
        u.nickname.toLowerCase().includes(q) ||
        u.fullPhone.toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        u.inviteCode.toLowerCase().includes(q),
    );
  }, [dashboard?.users, userSearch]);

  const allNotifications = useMemo(
    () => dashboard?.notifications || [],
    [dashboard?.notifications],
  );

  const filteredNotifications = useMemo(() => {
    const q = notifSearch.trim().toLowerCase();
    return allNotifications.filter((n) => {
      if (notifFilter === 'delivered' && !n.deliveredToDevice) return false;
      if (notifFilter === 'queued' && n.deliveredToDevice) return false;
      if (!q) return true;
      return (
        (n.uid || '').toLowerCase().includes(q) ||
        (n.nickname || '').toLowerCase().includes(q) ||
        (n.fullPhone || '').toLowerCase().includes(q) ||
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q)
      );
    });
  }, [allNotifications, notifFilter, notifSearch]);

  const pushEnabledUsersCount = useMemo(
    () => (dashboard?.users || []).filter((u) => u.notificationPermission === 'granted').length,
    [dashboard?.users],
  );

  const deliveredNotificationsCount = useMemo(
    () => allNotifications.filter((n) => n.deliveredToDevice).length,
    [allNotifications],
  );

  const pendingNotificationsCount = allNotifications.length - deliveredNotificationsCount;

  const selectedUserNotifications = useMemo(() => {
    if (!selectedUser) return [];
    return allNotifications.filter(
      (n) =>
        n.userId === selectedUser.id ||
        n.userId === 'ALL' ||
        (n.uid && n.uid === selectedUser.uid),
    );
  }, [allNotifications, selectedUser]);

  const pendingDeposits = useMemo(
    () => (dashboard?.deposits || []).filter((d) => d.status === 'pending'),
    [dashboard?.deposits],
  );

  const pendingWithdrawals = useMemo(
    () => (dashboard?.withdrawals || []).filter((w) => w.status === 'pending'),
    [dashboard?.withdrawals],
  );

  if (statusLoading) {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-[#0B0418] text-[#FAF7FF]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#F5C542]/30 border-t-[#F5C542]" />
          <span className="font-display text-xs font-bold tracking-widest text-[#F5C542]">
            MAX WIN ADMIN
          </span>
        </div>
      </div>
    );
  }

  // Google Admin Sign-In / Access Check Gate
  if (!adminUser) {
    return (
      <div className="relative flex min-h-dvh w-full items-center justify-center bg-[#0B0418] px-4 py-8 text-[#FAF7FF]">
        <div className="w-full max-w-[440px] rounded-2xl border border-[#F5C542]/30 bg-[#170930] p-6 shadow-2xl">
          <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#F5C542]">
                MAX WIN CONSOLE
              </p>
              <h1 className="font-display text-xl font-bold text-white">
                {unauthorizedEmail ? 'Admin Access Restricted' : 'Admin Sign In'}
              </h1>
            </div>
            <button
              type="button"
              onClick={onExitAdmin}
              className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#D8CCF0] hover:bg-white/10 hover:text-white whitespace-nowrap shrink-0"
            >
              Back to Site
            </button>
          </div>

          {unauthorizedEmail ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-3 text-xs leading-relaxed text-rose-200">
                <p className="font-bold text-rose-100">Not Authorized</p>
                <p className="mt-1">
                  Signed in as <span className="font-mono font-bold">{unauthorizedEmail}</span>. Only verified administrator accounts ({PRIMARY_ADMIN_EMAIL}) can open the console.
                </p>
              </div>
              {authError && <p className="text-xs font-medium text-rose-400">{authError}</p>}
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={authSubmitting}
                  onClick={() => void handleSwitchAdminAccount()}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F5C542] text-sm font-extrabold text-[#170930] hover:bg-[#FDE047] disabled:opacity-60"
                >
                  {authSubmitting && <IconSpinner className="h-4 w-4" />}
                  <span>Switch Google Account</span>
                </button>
                <button
                  type="button"
                  onClick={onExitAdmin}
                  className="flex h-11 w-full items-center justify-center rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-[#D8CCF0] hover:bg-white/10 hover:text-white"
                >
                  Return to Player Site
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[#C4B5FD]">
                Sign in with your verified Google administrator account (
                <span className="font-mono font-semibold text-[#F5C542]">{PRIMARY_ADMIN_EMAIL}</span>
                ) to manage deposits, withdrawals, players, notifications, and live site settings.
              </p>

              {authError && <p className="text-xs font-medium text-rose-400">{authError}</p>}

              <button
                type="button"
                disabled={authSubmitting}
                onClick={() => void handleGoogleAdminLogin()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#F5C542] text-sm font-extrabold text-[#170930] hover:bg-[#FDE047] disabled:opacity-60"
              >
                {authSubmitting && <IconSpinner className="h-4 w-4" />}
                <span>Sign In with Google ({PRIMARY_ADMIN_EMAIL})</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const summary = dashboard?.summary;
  const navItems: Array<{ id: AdminTab; label: string; badge?: number }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'deposits', label: 'Deposits', badge: summary?.pendingDepositsCount || 0 },
    { id: 'withdrawals', label: 'Withdrawals', badge: summary?.pendingWithdrawalsCount || 0 },
    { id: 'users', label: 'Users', badge: summary?.totalUsers || 0 },
    { id: 'notifications', label: 'Notifications', badge: allNotifications.length },
    { id: 'settings', label: 'Settings' },
  ];

  const tabHeading: Record<AdminTab, string> = {
    overview: 'Operations Overview',
    deposits: 'Deposit Requests',
    withdrawals: 'Withdrawal Requests',
    users: 'Registered Players (Google & Phone)',
    notifications: 'Mobile OS Notifications & Broadcasts',
    settings: 'Site Settings, Notices, Game Controls & Gift Codes',
  };

  return (
    <div className="min-h-dvh w-full bg-[#0B0418] text-[#FAF7FF] lg:flex">
      {/* Desktop Left Sidebar (256px) */}
      <aside className="hidden lg:flex lg:w-[256px] lg:shrink-0 lg:flex-col border-r border-white/10 bg-[#130626]">
        <div className="flex h-15 items-center justify-between border-b border-white/10 px-5">
          <div>
            <span className="font-display text-base font-extrabold tracking-wider text-[#F5C542]">
              MAX WIN
            </span>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[#B5A6D6]">
              100% Admin Control
            </p>
          </div>
          <span className="rounded border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
            LIVE
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex h-11 w-full items-center justify-between rounded-xl px-3.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#2C1258] text-[#F5C542] border border-[#F5C542]/35'
                    : 'text-[#C4B5FD] hover:bg-white/5 hover:text-white border border-transparent'
                }`}
              >
                <span>{item.label}</span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                      item.id === 'deposits' || item.id === 'withdrawals'
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-white/10 text-[#E9D5FF]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-3 space-y-2">
          <a
            href="#/admin"
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#F5C542]/35 bg-[#F5C542]/10 text-xs font-bold text-[#F5C542] hover:bg-[#F5C542]/20"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open Separate Tab</span>
          </a>
          <button
            type="button"
            onClick={onExitAdmin}
            className="flex h-10 w-full items-center justify-center rounded-xl border border-white/15 bg-white/5 text-xs font-semibold text-[#D8CCF0] hover:bg-white/10 hover:text-white"
          >
            Return to Player Site
          </button>
          <button
            type="button"
            onClick={() => void handleAdminLogout()}
            className="flex h-10 w-full items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/10 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
          >
            Lock & Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 flex h-15 items-center justify-between gap-3 border-b border-white/10 bg-[#130626]/95 px-4 sm:px-6 backdrop-blur-md">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium text-[#9D8EC4]">
              MAX WIN / Admin / <span className="text-[#F5C542]">{tabHeading[activeTab]}</span>
            </p>
            <h1 className="truncate font-display text-base sm:text-lg font-bold text-white">
              {tabHeading[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchDashboard()}
              disabled={loadingDashboard}
              className="flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-[#200C40] px-3.5 text-xs font-semibold text-[#FDE68A] hover:bg-[#2E1359] whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <IconRefresh className={`h-4 w-4 ${loadingDashboard ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={() => void handleAdminLogout()}
              className="lg:hidden flex h-10 items-center rounded-xl border border-rose-500/35 bg-rose-500/15 px-3 text-xs font-semibold text-rose-200 whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>

            <button
              type="button"
              onClick={onExitAdmin}
              className="hidden lg:flex h-10 items-center rounded-xl bg-[#F5C542] px-4 text-xs font-extrabold text-[#170930] hover:bg-[#FDE047] whitespace-nowrap shrink-0"
            >
              Open Player Site
            </button>
          </div>
        </header>

        {/* Dedicated Admin Tab Link Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F5C542]/20 bg-[#1B0936] px-4 sm:px-6 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 rounded bg-[#F5C542]/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#F5C542]">
              Admin Link
            </span>
            <span className="truncate font-mono text-xs text-[#E9D5FF]">{adminPanelUrl}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyAdminUrl()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3 text-[11px] font-bold text-[#FDE68A] hover:bg-white/14"
            >
              {copiedAdminLink ? (
                <>
                  <IconCheck className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Copied Link</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy URL</span>
                </>
              )}
            </button>
            <a
              href="#/admin"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#F5C542] px-3 text-[11px] font-extrabold text-[#170930] hover:bg-[#FDE047]"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open in New Tab</span>
            </a>
          </div>
        </div>

        {/* Mobile Horizontal Tabs */}
        <div className="flex lg:hidden gap-1.5 overflow-x-auto border-b border-white/10 bg-[#16082C] px-3 py-2 no-scrollbar">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex h-10 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-bold whitespace-nowrap ${
                  active
                    ? 'bg-[#F5C542] text-[#170930]'
                    : 'border border-white/10 bg-[#220D42] text-[#D8CCF0]'
                }`}
              >
                <span>{item.label}</span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="font-mono text-[11px] tabular-nums opacity-85">
                    ({item.badge})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Toast Feedback */}
        {toast && (
          <div className="px-4 sm:px-6 pt-4">
            <div
              className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                toast.type === 'success'
                  ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                  : 'border-rose-500/35 bg-rose-500/12 text-rose-300'
              }`}
            >
              {toast.text}
            </div>
          </div>
        )}

        {/* Viewport Body */}
        <main className="flex-1 p-4 sm:p-6 space-y-6">
          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <>
              <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                <div className="rounded-xl border border-white/12 bg-[#16082C] p-4">
                  <p className="text-xs font-medium text-[#B5A6D6]">Pending Deposits</p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-amber-300 tabular-nums">
                    {summary?.pendingDepositsCount ?? 0}
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#E9D5FF] tabular-nums">
                    {formatMoney(summary?.pendingDepositsAmount ?? 0)} awaiting review
                  </p>
                </div>

                <div className="rounded-xl border border-white/12 bg-[#16082C] p-4">
                  <p className="text-xs font-medium text-[#B5A6D6]">Pending Withdrawals</p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-amber-300 tabular-nums">
                    {summary?.pendingWithdrawalsCount ?? 0}
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#E9D5FF] tabular-nums">
                    {formatMoney(summary?.pendingWithdrawalsAmount ?? 0)} awaiting payout
                  </p>
                </div>

                <div className="rounded-xl border border-white/12 bg-[#16082C] p-4">
                  <p className="text-xs font-medium text-[#B5A6D6]">Total Player Balances</p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-[#F5C542] tabular-nums">
                    {formatMoney(summary?.totalUserBalances ?? 0)}
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#C4B5FD] tabular-nums">
                    {summary?.totalUsers ?? 0} Google + Phone accounts
                  </p>
                </div>

                <div className="rounded-xl border border-white/12 bg-[#16082C] p-4">
                  <p className="text-xs font-medium text-[#B5A6D6]">Completed Volume</p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-400 tabular-nums">
                    {formatMoney(summary?.completedDepositsAmount ?? 0)}
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#C4B5FD] tabular-nums">
                    Withdrawn: {formatMoney(summary?.completedWithdrawalsAmount ?? 0)}
                  </p>
                </div>
              </section>

              <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-white/10 bg-[#140728] p-4">
                <div>
                  <p className="text-[11px] text-[#9D8EC4]">Approved Deposits</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums">
                    {summary?.completedDepositsCount ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#9D8EC4]">Unpaid Orders (To Be Paid)</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums">
                    {summary?.toBePaidDepositsCount ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#9D8EC4]">Total Platform Turnover</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-[#F5C542] tabular-nums">
                    {formatMoney(summary?.totalTurnover ?? 0)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-[#9D8EC4]">Mobile Push Users</p>
                  <p className="mt-0.5 font-mono text-sm font-bold text-emerald-300 tabular-nums">
                    {pushEnabledUsersCount} / {summary?.totalUsers ?? 0}
                  </p>
                </div>
              </section>

              {/* Immediate Action Queues */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                <section className="rounded-xl border border-white/12 bg-[#16082C] overflow-hidden">
                  <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                    <h2 className="text-sm font-bold text-white">
                      Pending Deposits Queue ({pendingDeposits.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('deposits')}
                      className="text-xs font-semibold text-[#F5C542] hover:underline"
                    >
                      View All
                    </button>
                  </div>

                  {pendingDeposits.length === 0 ? (
                    <div className="px-4 py-10 text-center text-xs text-[#9D8EC4]">
                      No pending deposits right now. New receipt submissions will appear here.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/10">
                      {pendingDeposits.slice(0, 8).map((dep) => (
                        <div
                          key={`${dep.authSource || 'firebase'}:${dep.id}`}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#F5C542] tabular-nums">
                                {formatMoney(dep.amount)}
                              </span>
                              <span className="text-xs font-semibold text-white">
                                {methodBadgeLabel(dep.method)}
                              </span>
                              <span className="font-mono text-[11px] text-[#C4B5FD]">
                                UID {dep.uid}
                              </span>
                              {authSourceBadge(dep.authSource)}
                            </div>
                            <p className="font-mono text-[11px] text-[#B5A6D6] truncate">
                              TrxID: {dep.txId || '—'} · From: {dep.accountNumber || '—'}
                            </p>
                            <p className="font-mono text-[11px] text-[#8E7EB5] tabular-nums">
                              {dep.orderId} · {formatDateTime(dep.createdAt)}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={actionBusyId === dep.id}
                              onClick={() => void handleApproveDeposit(dep)}
                              className="flex h-10 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              <IconCheck className="h-3.5 w-3.5" />
                              <span>Approve</span>
                            </button>
                            <button
                              type="button"
                              disabled={actionBusyId === dep.id}
                              onClick={() => {
                                setRejectReason('');
                                setRejectModal({ kind: 'deposit', item: dep });
                              }}
                              className="flex h-10 items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                            >
                              <IconClose className="h-3.5 w-3.5" />
                              <span>Reject</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-xl border border-white/12 bg-[#16082C] overflow-hidden">
                  <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                    <h2 className="text-sm font-bold text-white">
                      Pending Withdrawals Queue ({pendingWithdrawals.length})
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('withdrawals')}
                      className="text-xs font-semibold text-[#F5C542] hover:underline"
                    >
                      View All
                    </button>
                  </div>

                  {pendingWithdrawals.length === 0 ? (
                    <div className="px-4 py-10 text-center text-xs text-[#9D8EC4]">
                      No pending withdrawals right now. Player payout requests appear here.
                    </div>
                  ) : (
                    <div className="divide-y divide-white/10">
                      {pendingWithdrawals.slice(0, 8).map((wd) => (
                        <div
                          key={`${wd.authSource || 'firebase'}:${wd.id}`}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-xs font-bold text-[#F5C542] tabular-nums">
                                {formatMoney(wd.amount)}
                              </span>
                              <span className="text-xs font-semibold text-white">
                                {methodBadgeLabel(wd.method)}
                              </span>
                              <span className="font-mono text-[11px] text-[#C4B5FD]">
                                UID {wd.uid}
                              </span>
                              {authSourceBadge(wd.authSource)}
                            </div>
                            <p className="font-mono text-[11px] text-[#B5A6D6] truncate">
                              Pay To: {wd.accountNumber}
                            </p>
                            <p className="font-mono text-[11px] text-[#8E7EB5] tabular-nums">
                              {wd.orderId} · {formatDateTime(wd.createdAt)}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={actionBusyId === wd.id}
                              onClick={() => void handleApproveWithdraw(wd)}
                              className="flex h-10 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              <IconCheck className="h-3.5 w-3.5" />
                              <span>Mark Paid</span>
                            </button>
                            <button
                              type="button"
                              disabled={actionBusyId === wd.id}
                              onClick={() => {
                                setRejectReason('');
                                setRejectModal({ kind: 'withdraw', item: wd });
                              }}
                              className="flex h-10 items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                            >
                              <IconClose className="h-3.5 w-3.5" />
                              <span>Refund</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </>
          )}

          {/* DEPOSITS TAB */}
          {activeTab === 'deposits' && (
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'pending', label: 'Pending' },
                      { id: 'to_be_paid', label: 'To Be Paid' },
                      { id: 'completed', label: 'Completed' },
                      { id: 'rejected', label: 'Rejected' },
                      { id: 'all', label: 'All' },
                    ] as Array<{ id: DepositFilter; label: string }>
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setDepositFilter(f.id)}
                      className={`h-10 rounded-lg px-3.5 text-xs font-bold transition-colors ${
                        depositFilter === f.id
                          ? 'bg-[#F5C542] text-[#170930]'
                          : 'border border-white/12 bg-[#16082C] text-[#C4B5FD] hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={depositSearch}
                  onChange={(e) => setDepositSearch(e.target.value)}
                  placeholder="Search UID, TrxID, Order ID, phone..."
                  className="h-10 w-full sm:w-72 rounded-xl border border-white/15 bg-[#16082C] px-3.5 text-xs text-white placeholder:text-[#8E7EB5] focus:border-[#F5C542] focus:outline-none"
                />
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/12 bg-[#16082C]">
                {filteredDeposits.length === 0 ? (
                  <div className="px-4 py-12 text-center text-xs text-[#9D8EC4]">
                    No deposit records match the current filter.
                  </div>
                ) : (
                  <table className="w-full min-w-[820px] text-left text-xs">
                    <thead className="border-b border-white/10 bg-[#1B0A36] text-[11px] uppercase tracking-wider text-[#B5A6D6]">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Date / Order</th>
                        <th className="px-4 py-3 font-semibold">Player</th>
                        <th className="px-4 py-3 font-semibold">Method & Receipt</th>
                        <th className="px-4 py-3 font-semibold text-right">Amount</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {filteredDeposits.map((dep) => {
                        const actionable = dep.status === 'pending' || dep.status === 'to_be_paid';
                        return (
                          <tr
                            key={`${dep.authSource || 'firebase'}:${dep.id}`}
                            className="hover:bg-white/[0.03]"
                          >
                            <td className="px-4 py-3 font-mono tabular-nums">
                              <div className="text-white">{formatDateTime(dep.createdAt)}</div>
                              <div className="text-[11px] text-[#9D8EC4]">{dep.orderId}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold text-[#F5C542]">
                                  UID {dep.uid}
                                </span>
                                {authSourceBadge(dep.authSource)}
                              </div>
                              <div className="font-mono text-[11px] text-[#C4B5FD]">
                                {dep.fullPhone}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-white">
                                {methodBadgeLabel(dep.method)}
                              </div>
                              <div className="font-mono text-[11px] text-[#C4B5FD]">
                                Trx: {dep.txId || '—'} · From: {dep.accountNumber || '—'}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-[#F5C542] tabular-nums">
                              {formatMoney(dep.amount)}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-bold capitalize ${statusPillClasses(
                                  dep.status,
                                )}`}
                              >
                                {dep.status.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              {actionable ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={actionBusyId === dep.id}
                                    onClick={() => void handleApproveDeposit(dep)}
                                    className="h-9 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    disabled={actionBusyId === dep.id}
                                    onClick={() => {
                                      setRejectReason('');
                                      setRejectModal({ kind: 'deposit', item: dep });
                                    }}
                                    className="h-9 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                                  >
                                    Reject
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[11px] text-[#8E7EB5]">Finalized</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          )}

          {/* WITHDRAWALS TAB */}
          {activeTab === 'withdrawals' && (
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'pending', label: 'Pending' },
                      { id: 'completed', label: 'Completed' },
                      { id: 'rejected', label: 'Rejected' },
                      { id: 'all', label: 'All' },
                    ] as Array<{ id: WithdrawFilter; label: string }>
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setWithdrawFilter(f.id)}
                      className={`h-10 rounded-lg px-3.5 text-xs font-bold transition-colors ${
                        withdrawFilter === f.id
                          ? 'bg-[#F5C542] text-[#170930]'
                          : 'border border-white/12 bg-[#16082C] text-[#C4B5FD] hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={withdrawSearch}
                  onChange={(e) => setWithdrawSearch(e.target.value)}
                  placeholder="Search UID, Order ID, wallet number..."
                  className="h-10 w-full sm:w-72 rounded-xl border border-white/15 bg-[#16082C] px-3.5 text-xs text-white placeholder:text-[#8E7EB5] focus:border-[#F5C542] focus:outline-none"
                />
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/12 bg-[#16082C]">
                {filteredWithdrawals.length === 0 ? (
                  <div className="px-4 py-12 text-center text-xs text-[#9D8EC4]">
                    No withdrawal records match the current filter.
                  </div>
                ) : (
                  <table className="w-full min-w-[820px] text-left text-xs">
                    <thead className="border-b border-white/10 bg-[#1B0A36] text-[11px] uppercase tracking-wider text-[#B5A6D6]">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Date / Order</th>
                        <th className="px-4 py-3 font-semibold">Player</th>
                        <th className="px-4 py-3 font-semibold">Receiving Wallet</th>
                        <th className="px-4 py-3 font-semibold text-right">Amount</th>
                        <th className="px-4 py-3 font-semibold">Status</th>
                        <th className="px-4 py-3 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {filteredWithdrawals.map((wd) => {
                        const actionable = wd.status === 'pending';
                        return (
                          <tr
                            key={`${wd.authSource || 'firebase'}:${wd.id}`}
                            className="hover:bg-white/[0.03]"
                          >
                            <td className="px-4 py-3 font-mono tabular-nums">
                              <div className="text-white">{formatDateTime(wd.createdAt)}</div>
                              <div className="text-[11px] text-[#9D8EC4]">{wd.orderId}</div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold text-[#F5C542]">
                                  UID {wd.uid}
                                </span>
                                {authSourceBadge(wd.authSource)}
                              </div>
                              <div className="font-mono text-[11px] text-[#C4B5FD]">
                                {wd.fullPhone}
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="font-semibold text-white">
                                {methodBadgeLabel(wd.method)}
                              </div>
                              <div className="font-mono text-[11px] text-[#E9D5FF]">
                                {wd.accountNumber}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-[#F5C542] tabular-nums">
                              {formatMoney(wd.amount)}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-bold capitalize ${statusPillClasses(
                                  wd.status,
                                )}`}
                              >
                                {wd.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              {actionable ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={actionBusyId === wd.id}
                                    onClick={() => void handleApproveWithdraw(wd)}
                                    className="h-9 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                                  >
                                    Mark Paid
                                  </button>
                                  <button
                                    type="button"
                                    disabled={actionBusyId === wd.id}
                                    onClick={() => {
                                      setRejectReason('');
                                      setRejectModal({ kind: 'withdraw', item: wd });
                                    }}
                                    className="h-9 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 text-xs font-bold text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                                  >
                                    Reject & Refund
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[11px] text-[#8E7EB5]">Finalized</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          )}

          {/* USERS TAB */}
          {activeTab === 'users' && (
            <section className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-[#C4B5FD]">
                  Showing <span className="font-mono font-bold text-white">{filteredUsers.length}</span>{' '}
                  registered players across Google & Phone auth
                </p>
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search UID, nickname, email, phone, invite..."
                  className="h-10 w-full sm:w-80 rounded-xl border border-white/15 bg-[#16082C] px-3.5 text-xs text-white placeholder:text-[#8E7EB5] focus:border-[#F5C542] focus:outline-none"
                />
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/12 bg-[#16082C]">
                {filteredUsers.length === 0 ? (
                  <div className="px-4 py-12 text-center text-xs text-[#9D8EC4]">
                    No users match your search query.
                  </div>
                ) : (
                  <table className="w-full min-w-[900px] text-left text-xs">
                    <thead className="border-b border-white/10 bg-[#1B0A36] text-[11px] uppercase tracking-wider text-[#B5A6D6]">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Player & Source</th>
                        <th className="px-4 py-3 font-semibold">Phone / Mobile Push</th>
                        <th className="px-4 py-3 font-semibold">VIP & Turnover</th>
                        <th className="px-4 py-3 font-semibold text-right">Wager Lock</th>
                        <th className="px-4 py-3 font-semibold text-right">Balance</th>
                        <th className="px-4 py-3 font-semibold text-right">Manage</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {filteredUsers.map((u) => (
                        <tr
                          key={`${u.authSource || 'firebase'}:${u.id}`}
                          className="hover:bg-white/[0.03]"
                        >
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-white">{u.nickname}</span>
                              {authSourceBadge(u.authSource)}
                            </div>
                            <div className="font-mono text-[11px] text-[#F5C542]">
                              UID {u.uid} · Ref {u.referralCount}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums">
                            <div className="text-[#E9D5FF]">{u.fullPhone || u.email || '—'}</div>
                            <div className="mt-1 flex items-center gap-2">
                              {permissionBadge(u.notificationPermission)}
                              <span className="text-[10px] text-[#9D8EC4]">
                                {formatDateTime(u.createdAt)}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono tabular-nums">
                            <div className="font-bold text-purple-300">{u.tier}</div>
                            <div className="text-[11px] text-[#B5A6D6]">
                              Turn: {formatMoney(u.turnover || 0)}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-amber-300 tabular-nums">
                            {formatMoney(u.wagerRequired || 0)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-bold text-[#F5C542] tabular-nums">
                            {formatMoney(u.balance)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedUser(u);
                                hydrateUserModalFields(u);
                                setAdjustMode('credit');
                                setAdjustAmount('');
                                setAdjustNote('');
                                setAdjustAddWager(true);
                                setQuickMsgTitle('');
                                setQuickMsgBody('');
                              }}
                              className="h-9 rounded-lg border border-[#F5C542]/40 bg-[#251048] px-3 text-xs font-bold text-[#F5C542] hover:bg-[#321761]"
                            >
                              Full Inspect
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          )}

          {/* NOTIFICATIONS TAB */}
          {activeTab === 'notifications' && (
            <div className="space-y-6">
              {/* Mobile Notification KPI Cards */}
              <section className="grid grid-cols-2 xl:grid-cols-4 gap-3.5">
                <div className="rounded-xl border border-white/12 bg-[#16082C] p-4">
                  <p className="text-xs font-medium text-[#B5A6D6]">Total Mobile Messages</p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-white tabular-nums">
                    {allNotifications.length}
                  </p>
                </div>
                <div className="rounded-xl border border-white/12 bg-[#16082C] p-4">
                  <p className="text-xs font-medium text-[#B5A6D6]">Push-Enabled Players</p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-400 tabular-nums">
                    {pushEnabledUsersCount}
                  </p>
                </div>
                <div className="rounded-xl border border-white/12 bg-[#16082C] p-4">
                  <p className="text-xs font-medium text-[#B5A6D6]">Delivered to Device ✓</p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-[#F5C542] tabular-nums">
                    {deliveredNotificationsCount}
                  </p>
                </div>
                <div className="rounded-xl border border-white/12 bg-[#16082C] p-4">
                  <p className="text-xs font-medium text-[#B5A6D6]">Queued / Pending</p>
                  <p className="mt-1 font-mono text-2xl font-extrabold text-amber-300 tabular-nums">
                    {pendingNotificationsCount}
                  </p>
                </div>
              </section>

              <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                {/* Composer */}
                <form
                  onSubmit={handleSendComposerNotification}
                  className="rounded-xl border border-[#F5C542]/25 bg-[#16082C] p-5 space-y-4 h-fit"
                >
                  <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                    <Bell className="h-4.5 w-4.5 text-[#F5C542]" aria-hidden="true" />
                    <div>
                      <h2 className="text-sm font-bold text-white">Send Mobile OS Notification</h2>
                      <p className="text-[11px] text-[#9D8EC4]">
                        Sends native phone notification & in-app message box
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#D8CCF0]">
                      Recipient Target
                    </label>
                    <select
                      value={notifTargetKey}
                      onChange={(e) => setNotifTargetKey(e.target.value)}
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0521] px-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    >
                      <option value="ALL">ALL Users Broadcast (Google + Phone)</option>
                      {(dashboard?.users || []).map((u) => {
                        const key = `${u.authSource || 'firebase'}:${u.id}`;
                        return (
                          <option key={key} value={key}>
                            UID {u.uid} — {u.nickname} ({u.authSource === 'phone' ? 'Phone' : 'Google'})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#D8CCF0]">
                      Message Category
                    </label>
                    <select
                      value={notifType}
                      onChange={(e) =>
                        setNotifType(e.target.value as UserNotificationRecord['type'])
                      }
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0521] px-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    >
                      <option value="admin_message">Admin Direct Message</option>
                      <option value="bonus">Bonus / Promo Alert</option>
                      <option value="deposit">Deposit Update</option>
                      <option value="withdraw">Withdraw Update</option>
                      <option value="system">System Announcement</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#D8CCF0]">
                      Notification Title
                    </label>
                    <input
                      type="text"
                      value={notifTitle}
                      onChange={(e) => setNotifTitle(e.target.value)}
                      placeholder="e.g. বিশেষ বোনাস অফার!"
                      maxLength={120}
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0521] px-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#D8CCF0]">
                      Message Body
                    </label>
                    <textarea
                      value={notifBody}
                      onChange={(e) => setNotifBody(e.target.value)}
                      rows={4}
                      maxLength={400}
                      placeholder="Type the message that will appear on the player's phone..."
                      className="w-full rounded-xl border border-white/15 bg-[#0F0521] p-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={sendingNotif}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#F5C542] text-xs font-extrabold text-[#170930] hover:bg-[#FDE047] disabled:opacity-60"
                  >
                    {sendingNotif ? (
                      <IconSpinner className="h-4 w-4" />
                    ) : (
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Send Mobile Notification</span>
                  </button>
                </form>

                {/* Live Mobile Feed */}
                <div className="xl:col-span-2 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'all', label: 'All Messages' },
                          { id: 'delivered', label: '✓ Delivered to Mobile' },
                          { id: 'queued', label: 'Queued' },
                        ] as Array<{ id: NotificationDeliveryFilter; label: string }>
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setNotifFilter(f.id)}
                          className={`h-9 rounded-lg px-3 text-xs font-bold ${
                            notifFilter === f.id
                              ? 'bg-[#F5C542] text-[#170930]'
                              : 'border border-white/12 bg-[#16082C] text-[#C4B5FD]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <input
                      type="text"
                      value={notifSearch}
                      onChange={(e) => setNotifSearch(e.target.value)}
                      placeholder="Search UID, phone, title, body..."
                      className="h-9 w-full sm:w-64 rounded-xl border border-white/15 bg-[#16082C] px-3 text-xs text-white placeholder:text-[#8E7EB5] focus:border-[#F5C542] focus:outline-none"
                    />
                  </div>

                  <div className="rounded-xl border border-white/12 bg-[#16082C] overflow-hidden">
                    {filteredNotifications.length === 0 ? (
                      <div className="px-4 py-12 text-center text-xs text-[#9D8EC4]">
                        No notifications match the current filter.
                      </div>
                    ) : (
                      <div className="max-h-[620px] overflow-y-auto divide-y divide-white/10">
                        {filteredNotifications.map((n) => (
                          <div key={`${n.authSource || 'firebase'}:${n.id}`} className="p-4 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-xs font-bold text-[#F5C542]">
                                  {n.userId === 'ALL'
                                    ? 'ALL USERS BROADCAST'
                                    : `UID ${n.uid || n.userId}`}
                                </span>
                                {n.nickname && (
                                  <span className="text-xs font-semibold text-white">
                                    · {n.nickname}
                                  </span>
                                )}
                                {n.fullPhone && (
                                  <span className="font-mono text-[11px] text-[#C4B5FD]">
                                    ({n.fullPhone})
                                  </span>
                                )}
                                {authSourceBadge(n.authSource)}
                              </div>

                              <div className="flex items-center gap-1.5">
                                {permissionBadge(n.permissionState)}
                                <span
                                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                    n.deliveredToDevice
                                      ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                                      : 'border-amber-500/35 bg-amber-500/15 text-amber-300'
                                  }`}
                                >
                                  <Smartphone className="h-3 w-3" aria-hidden="true" />
                                  {n.deliveredToDevice ? '✓ Mobile Delivered' : 'Queued'}
                                </span>
                              </div>
                            </div>

                            <div className="rounded-lg border border-white/10 bg-[#100523] p-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-xs font-bold text-white">{n.title}</p>
                                <span className="font-mono text-[10px] uppercase text-[#B5A6D6]">
                                  {n.type}
                                </span>
                              </div>
                              <p className="mt-1 text-xs leading-relaxed text-[#E9D5FF]">
                                {n.body}
                              </p>
                            </div>

                            <div className="flex items-center justify-between text-[10px] font-mono text-[#8E7EB5]">
                              <span>{formatDateTime(n.createdAt)}</span>
                              <span>{n.read ? 'Read in Inbox' : 'Unread'}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SETTINGS TAB */}
          {activeTab === 'settings' && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
              {/* Hyphen-Free Payment Accounts & Limits */}
              <form
                onSubmit={handleSaveSettings}
                className="rounded-xl border border-white/12 bg-[#16082C] p-5 space-y-4"
              >
                <div className="border-b border-white/10 pb-3">
                  <h2 className="text-sm font-bold text-white">
                    Official Receiving Numbers & Limits (Hyphen-Free)
                  </h2>
                  <p className="text-xs text-[#9D8EC4]">
                    Continuous numbers without dashes apply live across Deposit & 4K Checkout.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#D8CCF0]">
                      Nagad Agent Number
                    </label>
                    <input
                      type="text"
                      value={nagadNumber}
                      onChange={(e) => setNagadNumber(cleanWalletNumber('nagad', e.target.value))}
                      placeholder="01819632045"
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0521] px-3 font-mono text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#D8CCF0]">
                      bKash Agent Number
                    </label>
                    <input
                      type="text"
                      value={bkashNumber}
                      onChange={(e) => setBkashNumber(cleanWalletNumber('bkash', e.target.value))}
                      placeholder="01712489021"
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0521] px-3 font-mono text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#D8CCF0]">
                      Rocket Number
                    </label>
                    <input
                      type="text"
                      value={rocketNumber}
                      onChange={(e) => setRocketNumber(cleanWalletNumber('rocket', e.target.value))}
                      placeholder="01911334455"
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0521] px-3 font-mono text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#D8CCF0]">
                      USDT TRC20 Address
                    </label>
                    <input
                      type="text"
                      value={usdtAddress}
                      onChange={(e) => setUsdtAddress(cleanWalletNumber('usdt', e.target.value))}
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0521] px-3 font-mono text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#D8CCF0]">
                    Telegram Support Link
                  </label>
                  <input
                    type="url"
                    value={telegramUrl}
                    onChange={(e) => setTelegramUrl(e.target.value)}
                    className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0521] px-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#D8CCF0]">
                      Min Deposit
                    </label>
                    <input
                      type="number"
                      value={minDeposit}
                      onChange={(e) => setMinDeposit(e.target.value)}
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0521] px-3 font-mono text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#D8CCF0]">
                      Max Deposit
                    </label>
                    <input
                      type="number"
                      value={maxDeposit}
                      onChange={(e) => setMaxDeposit(e.target.value)}
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0521] px-3 font-mono text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#D8CCF0]">
                      Min Withdraw
                    </label>
                    <input
                      type="number"
                      value={minWithdraw}
                      onChange={(e) => setMinWithdraw(e.target.value)}
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0521] px-3 font-mono text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#D8CCF0]">
                      Max Withdraw
                    </label>
                    <input
                      type="number"
                      value={maxWithdraw}
                      onChange={(e) => setMaxWithdraw(e.target.value)}
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0521] px-3 font-mono text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#F5C542] px-5 text-xs font-extrabold text-[#170930] hover:bg-[#FDE047] disabled:opacity-60"
                >
                  {savingSettings && <IconSpinner className="h-4 w-4" />}
                  <span>Save Payment & Limit Settings</span>
                </button>
              </form>

              {/* Game Controls & Promo Gift Codes */}
              <div className="space-y-6">
                {/* Game Controls Card */}
                <div className="rounded-xl border border-white/12 bg-[#16082C] p-5 space-y-4">
                  <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                    <ShieldAlert className="h-4.5 w-4.5 text-[#F5C542]" aria-hidden="true" />
                    <div>
                      <h2 className="text-sm font-bold text-white">Game Controls & Maintenance</h2>
                      <p className="text-xs text-[#9D8EC4]">
                        Control game box tap message & site maintenance banner live
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#D8CCF0]">
                      Game Coming Soon Toast Message
                    </label>
                    <input
                      type="text"
                      value={gameControls.comingSoonMessage}
                      onChange={(e) =>
                        setGameControls((prev) => ({
                          ...prev,
                          comingSoonMessage: e.target.value,
                        }))
                      }
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0521] px-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    />
                  </div>

                  <label className="flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-[#100523] px-3.5 py-2.5 text-xs">
                    <div>
                      <p className="font-bold text-white">Site Maintenance Mode</p>
                      <p className="text-[11px] text-[#9D8EC4]">
                        Shows maintenance warning above the game lobby
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={gameControls.maintenanceMode}
                      onChange={(e) =>
                        setGameControls((prev) => ({
                          ...prev,
                          maintenanceMode: e.target.checked,
                        }))
                      }
                      className="h-5 w-5 accent-[#F5C542]"
                    />
                  </label>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#D8CCF0]">
                      Maintenance Banner Message
                    </label>
                    <input
                      type="text"
                      value={gameControls.maintenanceMessage}
                      onChange={(e) =>
                        setGameControls((prev) => ({
                          ...prev,
                          maintenanceMessage: e.target.value,
                        }))
                      }
                      className="h-10 w-full rounded-xl border border-white/15 bg-[#0F0521] px-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() => void persistAllSettings('Game Controls saved live.')}
                    className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#F5C542] px-5 text-xs font-extrabold text-[#170930] hover:bg-[#FDE047] disabled:opacity-60"
                  >
                    {savingSettings && <IconSpinner className="h-4 w-4" />}
                    <span>Save Game Controls</span>
                  </button>
                </div>

                {/* Promo Gift Codes */}
                <div className="rounded-xl border border-white/12 bg-[#16082C] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <div>
                      <h2 className="text-sm font-bold text-white">Promo Gift Codes</h2>
                      <p className="text-xs text-[#9D8EC4]">
                        Synced live to both Google & Phone players
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingGift}
                      onClick={() => void handleSeedStarterGiftCodes()}
                      className="rounded-lg border border-[#F5C542]/40 bg-[#251048] px-3 py-1.5 text-[11px] font-bold text-[#F5C542] hover:bg-[#321761] disabled:opacity-60"
                    >
                      Seed Starter Codes
                    </button>
                  </div>

                  <form onSubmit={handleAddGiftCode} className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={newGiftCode}
                      onChange={(e) => setNewGiftCode(e.target.value.toUpperCase())}
                      placeholder="CODE (e.g. EIDBONUS)"
                      className="h-10 flex-1 min-w-[140px] rounded-xl border border-white/15 bg-[#0F0521] px-3 font-mono text-xs uppercase text-white focus:border-[#F5C542] focus:outline-none"
                    />
                    <input
                      type="number"
                      value={newGiftBonus}
                      onChange={(e) => setNewGiftBonus(e.target.value)}
                      placeholder="Bonus ৳"
                      className="h-10 w-28 rounded-xl border border-white/15 bg-[#0F0521] px-3 font-mono text-xs text-white focus:border-[#F5C542] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={savingGift}
                      className="h-10 rounded-xl bg-[#F5C542] px-4 text-xs font-extrabold text-[#170930] hover:bg-[#FDE047] disabled:opacity-60"
                    >
                      Add / Update
                    </button>
                  </form>

                  <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#110523]">
                    {Object.entries(dashboard?.settings.giftCodes || {}).length === 0 ? (
                      <p className="px-3.5 py-4 text-center text-xs text-[#8E7EB5]">
                        No active gift codes. Click "Seed Starter Codes" or create one above.
                      </p>
                    ) : (
                      Object.entries(dashboard?.settings.giftCodes || {}).map(([code, bonus]) => (
                        <div
                          key={code}
                          className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                        >
                          <div className="flex items-center gap-3">
                            <span className="font-mono font-bold text-white">{code}</span>
                            <span className="font-mono font-bold text-[#F5C542] tabular-nums">
                              {formatMoney(bonus)}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={actionBusyId === `gift:${code}`}
                            onClick={() => void handleDeleteGiftCode(code)}
                            className="rounded-lg border border-rose-500/35 bg-rose-500/12 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20"
                          >
                            Delete
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Official Notices Manager */}
              <section className="xl:col-span-2 rounded-xl border border-white/12 bg-[#16082C] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <Megaphone className="h-4.5 w-4.5 text-[#F5C542]" aria-hidden="true" />
                    <div>
                      <h2 className="text-sm font-bold text-white">
                        Official Notices & Home Marquee Manager
                      </h2>
                      <p className="text-xs text-[#9D8EC4]">
                        Controls the scrolling marquee & Official Notice modal on the Home screen
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setNoticesList(DEFAULT_NOTICES)}
                      className="h-9 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-[#D8CCF0] hover:bg-white/10"
                    >
                      Reset Default
                    </button>
                    <button
                      type="button"
                      disabled={savingSettings}
                      onClick={() => void persistAllSettings('Official Notices updated live.')}
                      className="flex h-9 items-center gap-1.5 rounded-lg bg-[#F5C542] px-4 text-xs font-extrabold text-[#170930] hover:bg-[#FDE047] disabled:opacity-60"
                    >
                      {savingSettings && <IconSpinner className="h-3.5 w-3.5" />}
                      <span>Publish Notices Live</span>
                    </button>
                  </div>
                </div>

                {/* Add New Notice */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 rounded-xl border border-white/10 bg-[#110523] p-3">
                  <input
                    type="text"
                    value={newNoticeTag}
                    onChange={(e) => setNewNoticeTag(e.target.value)}
                    placeholder="Tag (ঘোষণা)"
                    className="h-10 md:col-span-2 rounded-lg border border-white/15 bg-[#0B0418] px-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newNoticeTitle}
                    onChange={(e) => setNewNoticeTitle(e.target.value)}
                    placeholder="New notice title..."
                    className="h-10 md:col-span-4 rounded-lg border border-white/15 bg-[#0B0418] px-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={newNoticeBody}
                    onChange={(e) => setNewNoticeBody(e.target.value)}
                    placeholder="New notice message..."
                    className="h-10 md:col-span-4 rounded-lg border border-white/15 bg-[#0B0418] px-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddNotice}
                    className="flex h-10 md:col-span-2 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add Notice</span>
                  </button>
                </div>

                {/* Existing Editable Notices */}
                <div className="space-y-2.5">
                  {noticesList.map((notice, idx) => (
                    <div
                      key={notice.id}
                      className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center rounded-xl border border-white/10 bg-[#100523] p-3"
                    >
                      <input
                        type="text"
                        value={notice.tag}
                        onChange={(e) => handleUpdateNoticeField(idx, 'tag', e.target.value)}
                        className="h-9 md:col-span-2 rounded-lg border border-white/15 bg-[#0B0418] px-2.5 text-xs font-bold text-[#F5C542] focus:border-[#F5C542] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={notice.title}
                        onChange={(e) => handleUpdateNoticeField(idx, 'title', e.target.value)}
                        className="h-9 md:col-span-3 rounded-lg border border-white/15 bg-[#0B0418] px-2.5 text-xs font-semibold text-white focus:border-[#F5C542] focus:outline-none"
                      />
                      <input
                        type="text"
                        value={notice.body}
                        onChange={(e) => handleUpdateNoticeField(idx, 'body', e.target.value)}
                        className="h-9 md:col-span-6 rounded-lg border border-white/15 bg-[#0B0418] px-2.5 text-xs text-[#E9D5FF] focus:border-[#F5C542] focus:outline-none"
                      />
                      <div className="md:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleDeleteNotice(idx)}
                          aria-label="Delete notice"
                          className="flex h-9 w-9 items-center justify-center rounded-lg border border-rose-500/35 bg-rose-500/12 text-rose-300 hover:bg-rose-500/25"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Firebase Admin Access Control + Audit Log */}
              <div className="rounded-xl border border-white/12 bg-[#16082C] p-5 space-y-3">
                <h2 className="text-sm font-bold text-white">Verified Admin Session</h2>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5">
                    <span className="text-emerald-200">Active Admin Session</span>
                    <span className="font-mono font-bold text-emerald-300 truncate">
                      {adminUser.email || adminUser.uid}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#110523] px-3.5 py-2.5">
                    <span className="text-[#B5A6D6]">Primary Owner Email</span>
                    <span className="font-mono font-bold text-[#F5C542] truncate">
                      {PRIMARY_ADMIN_EMAIL}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#9D8EC4]">
                    Admin access controls both Google (Firestore Rules) and Phone/Password (RS256 verified Express API) accounts simultaneously.
                  </p>
                </div>
              </div>

              <section className="rounded-xl border border-white/12 bg-[#16082C] overflow-hidden">
                <div className="border-b border-white/10 px-4 py-3">
                  <h2 className="text-sm font-bold text-white">Recent Admin Audit Log</h2>
                </div>
                {(dashboard?.auditLogs || []).length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-[#9D8EC4]">
                    No admin actions recorded yet.
                  </p>
                ) : (
                  <div className="max-h-64 overflow-y-auto divide-y divide-white/10">
                    {(dashboard?.auditLogs || []).map((log) => (
                      <div
                        key={log.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                      >
                        <div className="space-y-0.5">
                          <span className="font-mono text-[11px] font-bold uppercase text-[#F5C542]">
                            {log.action.replace(/_/g, ' ')}
                          </span>
                          <p className="text-[#E9D5FF]">{log.note}</p>
                        </div>
                        <span className="font-mono text-[11px] text-[#9D8EC4] tabular-nums">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </main>
      </div>

      {/* User Full Inspect, Profile Editor, Notifications & Ledger Modal */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setSelectedUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92dvh] w-full max-w-[600px] overflow-y-auto rounded-2xl border border-[#F5C542]/35 bg-[#170930] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base font-bold text-white">
                    {selectedUser.nickname} ·{' '}
                    <span className="font-mono text-[#F5C542]">UID {selectedUser.uid}</span>
                  </h2>
                  {authSourceBadge(selectedUser.authSource)}
                  {permissionBadge(selectedUser.notificationPermission)}
                </div>
                <p className="mt-0.5 font-mono text-xs text-[#C4B5FD]">
                  {selectedUser.fullPhone || selectedUser.email || '—'} · Invite{' '}
                  {selectedUser.inviteCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                aria-label="Close"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#C4B5FD] hover:bg-white/10 hover:text-white"
              >
                <IconClose className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-white/10 bg-[#100523] p-2.5">
                <p className="text-[10px] text-[#9D8EC4]">Balance</p>
                <p className="font-mono text-sm font-bold text-[#F5C542] tabular-nums">
                  {formatMoney(selectedUser.balance)}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#100523] p-2.5">
                <p className="text-[10px] text-[#9D8EC4]">Wager Lock</p>
                <p className="font-mono text-sm font-bold text-amber-300 tabular-nums">
                  {formatMoney(selectedUser.wagerRequired || 0)}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#100523] p-2.5">
                <p className="text-[10px] text-[#9D8EC4]">Turnover</p>
                <p className="font-mono text-sm font-bold text-white tabular-nums">
                  {formatMoney(selectedUser.turnover || 0)}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-[#100523] p-2.5">
                <p className="text-[10px] text-[#9D8EC4]">Rounds</p>
                <p className="font-mono text-sm font-bold text-emerald-300 tabular-nums">
                  {selectedUser.gameHistoryCount}
                </p>
              </div>
            </div>

            {/* Balance Adjustment Form */}
            <form
              onSubmit={handleAdjustBalance}
              className="rounded-xl border border-white/12 bg-[#120627] p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white">Manual Balance Adjustment</span>
                <div className="flex rounded-lg border border-white/12 bg-[#0B0418] p-0.5">
                  <button
                    type="button"
                    onClick={() => setAdjustMode('credit')}
                    className={`rounded-md px-3 py-1 text-xs font-bold ${
                      adjustMode === 'credit'
                        ? 'bg-emerald-600 text-white'
                        : 'text-[#C4B5FD] hover:text-white'
                    }`}
                  >
                    + Credit
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdjustMode('debit')}
                    className={`rounded-md px-3 py-1 text-xs font-bold ${
                      adjustMode === 'debit'
                        ? 'bg-rose-600 text-white'
                        : 'text-[#C4B5FD] hover:text-white'
                    }`}
                  >
                    - Debit
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="number"
                  step="0.01"
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  placeholder="Amount (৳)"
                  className="h-10 rounded-xl border border-white/15 bg-[#0B0418] px-3 font-mono text-xs text-white focus:border-[#F5C542] focus:outline-none"
                />
                <input
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder="Reason / Note (optional)"
                  className="h-10 rounded-xl border border-white/15 bg-[#0B0418] px-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                />
              </div>

              {adjustMode === 'credit' && (
                <label className="flex items-center gap-2 text-xs text-[#D8CCF0]">
                  <input
                    type="checkbox"
                    checked={adjustAddWager}
                    onChange={(e) => setAdjustAddWager(e.target.checked)}
                    className="h-4 w-4 accent-[#F5C542]"
                  />
                  <span>Also add 1x credited amount to Wager Required</span>
                </label>
              )}

              <button
                type="submit"
                disabled={adjustSubmitting}
                className={`flex h-10 w-full items-center justify-center gap-2 rounded-xl text-xs font-extrabold text-white disabled:opacity-60 ${
                  adjustMode === 'credit'
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {adjustSubmitting && <IconSpinner className="h-4 w-4" />}
                <span>
                  {adjustMode === 'credit' ? 'Credit User Balance' : 'Debit User Balance'}
                </span>
              </button>
            </form>

            {/* Edit Player Profile, VIP & Stats Form */}
            <form
              onSubmit={handleSaveUserProfileFields}
              className="rounded-xl border border-white/12 bg-[#120627] p-4 space-y-3"
            >
              <p className="text-xs font-bold text-white">Edit Player Profile, VIP & Turnover</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[10px] text-[#B5A6D6]">Nickname</label>
                  <input
                    type="text"
                    value={editNickname}
                    onChange={(e) => setEditNickname(e.target.value)}
                    className="h-9 w-full rounded-lg border border-white/15 bg-[#0B0418] px-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-[#B5A6D6]">VIP Tier</label>
                  <select
                    value={editTier}
                    onChange={(e) => setEditTier(e.target.value as 'VIP0' | 'VIP1' | 'VIP2')}
                    className="h-9 w-full rounded-lg border border-white/15 bg-[#0B0418] px-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                  >
                    <option value="VIP0">VIP0</option>
                    <option value="VIP1">VIP1</option>
                    <option value="VIP2">VIP2</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="mb-1 block text-[10px] text-[#B5A6D6]">Turnover (৳)</label>
                  <input
                    type="number"
                    value={editTurnover}
                    onChange={(e) => setEditTurnover(e.target.value)}
                    className="h-9 w-full rounded-lg border border-white/15 bg-[#0B0418] px-2.5 font-mono text-xs text-white focus:border-[#F5C542] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-[#B5A6D6]">Wager Lock (৳)</label>
                  <input
                    type="number"
                    value={editWagerRequired}
                    onChange={(e) => setEditWagerRequired(e.target.value)}
                    className="h-9 w-full rounded-lg border border-white/15 bg-[#0B0418] px-2.5 font-mono text-xs text-white focus:border-[#F5C542] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] text-[#B5A6D6]">Qualified Refs</label>
                  <input
                    type="number"
                    value={editQualifiedRefs}
                    onChange={(e) => setEditQualifiedRefs(e.target.value)}
                    className="h-9 w-full rounded-lg border border-white/15 bg-[#0B0418] px-2.5 font-mono text-xs text-white focus:border-[#F5C542] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingUserProfile}
                className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#F5C542]/45 bg-[#251048] text-xs font-bold text-[#F5C542] hover:bg-[#321761] disabled:opacity-60"
              >
                {savingUserProfile && <IconSpinner className="h-3.5 w-3.5" />}
                <span>Save Player Profile Changes</span>
              </button>
            </form>

            {/* User Live Mobile Notifications & Quick Send */}
            <div className="rounded-xl border border-white/12 bg-[#120627] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-white">
                  User Mobile OS Notifications ({selectedUserNotifications.length})
                </p>
                {permissionBadge(selectedUser.notificationPermission)}
              </div>

              <form onSubmit={handleSendQuickUserMessage} className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={quickMsgTitle}
                    onChange={(e) => setQuickMsgTitle(e.target.value)}
                    placeholder="Title (e.g. Deposit Verified)"
                    className="h-9 sm:col-span-2 rounded-lg border border-white/15 bg-[#0B0418] px-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                  />
                  <select
                    value={quickMsgType}
                    onChange={(e) =>
                      setQuickMsgType(e.target.value as UserNotificationRecord['type'])
                    }
                    className="h-9 rounded-lg border border-white/15 bg-[#0B0418] px-2 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                  >
                    <option value="admin_message">Admin</option>
                    <option value="bonus">Bonus</option>
                    <option value="deposit">Deposit</option>
                    <option value="withdraw">Withdraw</option>
                    <option value="system">System</option>
                  </select>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={quickMsgBody}
                    onChange={(e) => setQuickMsgBody(e.target.value)}
                    placeholder="Send direct phone notification to this user..."
                    className="h-9 flex-1 rounded-lg border border-white/15 bg-[#0B0418] px-3 text-xs text-white focus:border-[#F5C542] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingQuickMsg}
                    className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-[#F5C542] px-3 text-xs font-extrabold text-[#170930] hover:bg-[#FDE047] disabled:opacity-60"
                  >
                    {sendingQuickMsg ? (
                      <IconSpinner className="h-3.5 w-3.5" />
                    ) : (
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Send</span>
                  </button>
                </div>
              </form>

              {selectedUserNotifications.length === 0 ? (
                <p className="rounded-lg border border-white/10 bg-[#0B0418] px-3 py-3 text-center text-[11px] text-[#8E7EB5]">
                  No mobile notifications recorded for this player yet.
                </p>
              ) : (
                <div className="max-h-40 overflow-y-auto divide-y divide-white/10 rounded-lg border border-white/10 bg-[#0B0418]">
                  {selectedUserNotifications.slice(0, 12).map((n) => (
                    <div key={n.id} className="px-3 py-2 text-[11px] space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white">{n.title}</span>
                        <span
                          className={`font-mono text-[10px] font-bold ${
                            n.deliveredToDevice ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                        >
                          {n.deliveredToDevice ? '✓ Mobile' : 'Queued'}
                        </span>
                      </div>
                      <p className="text-[#D8CCF0]">{n.body}</p>
                      <p className="font-mono text-[10px] text-[#8E7EB5]">
                        {formatDateTime(n.createdAt)} · {n.permissionState}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Ledger */}
            <div>
              <h3 className="mb-2 text-xs font-bold text-[#D8CCF0]">Recent Balance Ledger</h3>
              {selectedUser.recentLedger.length === 0 ? (
                <p className="rounded-xl border border-white/10 bg-[#100523] px-3 py-5 text-center text-xs text-[#8E7EB5]">
                  No balance events recorded yet.
                </p>
              ) : (
                <div className="max-h-56 overflow-y-auto divide-y divide-white/10 rounded-xl border border-white/10 bg-[#100523]">
                  {selectedUser.recentLedger.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">{entry.note}</p>
                        <p className="font-mono text-[#9D8EC4] tabular-nums">
                          {formatDateTime(entry.createdAt)} · {entry.referenceId}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <p
                          className={`font-bold ${
                            entry.amount > 0
                              ? 'text-emerald-400'
                              : entry.amount < 0
                                ? 'text-rose-400'
                                : 'text-[#F5C542]'
                          }`}
                        >
                          {entry.amount > 0 ? '+' : ''}
                          {formatMoney(entry.amount)}
                        </p>
                        <p className="text-[10px] text-[#B5A6D6]">
                          Bal: {formatMoney(entry.balanceAfter)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reject Reason Modal */}
      {rejectModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setRejectModal(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleConfirmReject}
            className="w-full max-w-[400px] rounded-2xl border border-rose-500/35 bg-[#170930] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-white">
                {rejectModal.kind === 'deposit'
                  ? 'Reject Deposit Request'
                  : 'Reject & Refund Withdrawal'}
              </h2>
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#C4B5FD] hover:bg-white/10"
              >
                <IconClose className="h-4 w-4" />
              </button>
            </div>

            <p className="text-xs text-[#D8CCF0]">
              UID <span className="font-mono font-bold text-[#F5C542]">{rejectModal.item.uid}</span>{' '}
              ·{' '}
              <span className="font-mono font-bold text-white">
                {formatMoney(rejectModal.item.amount)}
              </span>
              {rejectModal.kind === 'withdraw' &&
                ' — Held funds will automatically be returned to the player wallet.'}
            </p>

            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={
                rejectModal.kind === 'deposit'
                  ? 'Reason (e.g. Invalid TrxID)'
                  : 'Reason (e.g. Account limit exceeded)'
              }
              className="h-11 w-full rounded-xl border border-white/15 bg-[#0B0418] px-3 text-xs text-white focus:border-rose-400 focus:outline-none"
            />

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="h-10 rounded-xl border border-white/15 px-4 text-xs font-semibold text-[#D8CCF0]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={actionBusyId === rejectModal.item.id}
                className="h-10 rounded-xl bg-rose-600 px-4 text-xs font-extrabold text-white hover:bg-rose-500 disabled:opacity-60"
              >
                Confirm Reject
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
