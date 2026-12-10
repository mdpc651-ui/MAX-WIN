import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BellRing, FileText, Lock, Smartphone, UserPlus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Language } from '../i18n/translations';
import type {
  BalanceLedgerRecord,
  DepositRecord,
  GameRoundRecord,
  GiftRedemptionRecord,
  NotificationPermissionState,
  PublicUser,
  UserNotificationRecord,
  WalletPageRoute,
  WithdrawRecord,
} from '../types/auth';
import {
  changePhonePassword,
  claimVipBonusUnified,
  isPhoneSessionToken,
  loadMergedSitePublicConfig,
  markMemberNotificationsReadUnified,
  syncDeviceNotificationStateUnified,
  updateMemberNicknameUnified,
  updateMemberPhoneUnified,
} from '../services/appApi';
import { getFriendlyFirebaseError } from '../services/firestoreService';
import {
  getNotificationPermissionState,
  requestMobileNotificationPermission,
  showMobileNotification,
} from '../services/notificationService';
import PWAInstallButton from './PWAInstallButton';
import {
  IconBell,
  IconCheck,
  IconChevronForward,
  IconClose,
  IconCopy,
  IconCoupon,
  IconEdit,
  IconGamepadClock,
  IconGamepadStats,
  IconGift,
  IconHeadset,
  IconRefresh,
  IconSettings,
  IconShieldCode,
  IconSpinner,
  IconTranslate,
} from './PremiumIcons';
import { TELEGRAM_SUPPORT_URL } from './FloatingSupportWidget';
import type { ModalType } from './SupportModal';

const AVATAR_LOCAL_SRC = '/assets/aistudio/1-BpxbCNk8_93dbb979.webp';
const VIP0_LOCAL_SRC = '/assets/aistudio/icon_VIP0-e96f7a12_e96f7a12.webp';
const DEPOSIT_ICON_SRC = '/assets/aistudio/icon_mine_dep-193644b5_193644b5.webp';
const WITHDRAW_ICON_SRC = '/assets/aistudio/icon_mine_with-50d501ce_50d501ce.webp';

type ProfilePanelType =
  | 'nickname'
  | 'vipInfo'
  | 'notifications'
  | 'gameHistory'
  | 'gameStats'
  | 'security'
  | 'settings'
  | null;

interface ProfileViewProps {
  lang: Language;
  user: PublicUser | null;
  balance: number;
  deposits: DepositRecord[];
  withdrawals: WithdrawRecord[];
  gameHistory?: GameRoundRecord[];
  giftRedemptions?: GiftRedemptionRecord[];
  balanceLedger?: BalanceLedgerRecord[];
  notifications?: UserNotificationRecord[];
  authToken: string | null;
  refreshingWallet: boolean;
  onRefreshWallet: () => void;
  onRefreshNotifications?: () => void;
  onOpenWallet: (tab: WalletPageRoute) => void;
  onOpenGift?: (prefillCode?: string) => void;
  onGoHome?: () => void;
  onOpenSupport: (type: ModalType) => void;
  onToggleLanguage: () => void;
  onUserUpdate?: (user: PublicUser) => void;
  onLogout: () => void;
}

export default function ProfileView({
  lang,
  user,
  balance,
  deposits,
  withdrawals,
  gameHistory = [],
  giftRedemptions = [],
  balanceLedger = [],
  notifications = [],
  authToken,
  refreshingWallet,
  onRefreshWallet,
  onRefreshNotifications,
  onOpenWallet,
  onOpenGift,
  onGoHome,
  onOpenSupport,
  onToggleLanguage,
  onUserUpdate,
  onLogout,
}: ProfileViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [localReadAtMs, setLocalReadAtMs] = useState<number>(0);
  const [activePanel, setActivePanel] = useState<ProfilePanelType>(null);

  // Nickname edit state
  const [nicknameInput, setNicknameInput] = useState(
    user?.nickname || (user?.uid ? `Member${user.uid}` : 'Member'),
  );
  const [savingNickname, setSavingNickname] = useState(false);
  const [nicknameError, setNicknameError] = useState<string | null>(null);

  // Phone update state inside Account & Security (Google Auth accounts)
  const [phoneCountry, setPhoneCountry] = useState(user?.countryCode || '+880');
  const [phoneInput, setPhoneInput] = useState(user?.phoneNumber || '');
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [phoneSuccess, setPhoneSuccess] = useState<string | null>(null);
  const [liveTelegramUrl, setLiveTelegramUrl] = useState(TELEGRAM_SUPPORT_URL);

  // Phone password change state
  const [curPassword, setCurPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Real Mobile OS Notification state
  const [notifPermState, setNotifPermState] = useState<NotificationPermissionState>(() =>
    getNotificationPermissionState(),
  );
  const [requestingNotifPerm, setRequestingNotifPerm] = useState(false);

  // VIP bonus claim state
  const [claimingVipKey, setClaimingVipKey] = useState<string | null>(null);
  const [vipFeedback, setVipFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null,
  );

  // Logout confirmation modal state
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const config = await loadMergedSitePublicConfig();
        if (!cancelled && config.telegramUrl) {
          setLiveTelegramUrl(config.telegramUrl);
        }
      } catch {
        // Keep fallback URL
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (user?.countryCode) setPhoneCountry(user.countryCode);
    setPhoneInput(user?.phoneNumber || '');
  }, [user?.countryCode, user?.phoneNumber]);

  const displayNickname =
    user?.nickname || (user?.uid ? `Member${user.uid}` : 'MAX WIN Member');

  const totalDepositAmount =
    user?.stats?.totalDeposited ??
    deposits
      .filter((item) => item.status === 'completed')
      .reduce((sum, item) => sum + item.amount, 0);
  const totalWithdrawAmount =
    user?.stats?.totalWithdrawn ?? withdrawals.reduce((sum, item) => sum + item.amount, 0);
  const totalGiftBonus =
    user?.stats?.totalBonus ?? giftRedemptions.reduce((sum, item) => sum + item.bonusAmount, 0);
  const totalRoundsPlayed = user?.stats?.roundsPlayed ?? gameHistory.length;

  // Real activity + push notifications built from persisted notifications, transactions & rewards
  const notificationItems = useMemo(() => {
    const items: Array<{
      id: string;
      tag: string;
      title: string;
      body: string;
      time: string;
      createdAtMs: number;
      delivered?: boolean;
    }> = [];

    notifications.forEach((n) => {
      const tagMap: Record<UserNotificationRecord['type'], string> = {
        deposit: lang === 'bn' ? 'ডিপোজিট' : 'Deposit',
        withdraw: lang === 'bn' ? 'উইথড্র' : 'Withdraw',
        bonus: lang === 'bn' ? 'বোনাস' : 'Bonus',
        system: lang === 'bn' ? 'সিস্টেম' : 'System',
        admin_message: lang === 'bn' ? 'এডমিন বার্তা' : 'Admin Alert',
      };
      items.push({
        id: `push-${n.id}`,
        tag: tagMap[n.type] || 'MAX WIN',
        title: n.title,
        body: n.body,
        time: new Date(n.createdAt).toLocaleString([], {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        createdAtMs: new Date(n.createdAt).getTime() || 0,
        delivered: n.deliveredToDevice,
      });
    });

    giftRedemptions.slice(0, 5).forEach((gift) => {
      items.push({
        id: `gift-${gift.id}`,
        tag: lang === 'bn' ? 'গিফট বোনাস' : 'Gift Bonus',
        title: `${gift.code} (+৳${gift.bonusAmount.toLocaleString('en-US')})`,
        body:
          lang === 'bn'
            ? 'গিফট কোড রিডিম বোনাস আপনার ওয়ালেটে সফলভাবে যোগ হয়েছে।'
            : 'Your reward redemption code bonus was credited directly to your wallet.',
        time: new Date(gift.createdAt).toLocaleString([], {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        createdAtMs: new Date(gift.createdAt).getTime() || 0,
      });
    });

    balanceLedger
      .filter(
        (entry) =>
          entry.type === 'vip_level_bonus' ||
          entry.type === 'vip_monthly_bonus' ||
          entry.type === 'referral_chest',
      )
      .slice(0, 6)
      .forEach((entry) => {
        items.push({
          id: `ledger-${entry.id}`,
          tag: entry.type === 'referral_chest' ? (lang === 'bn' ? 'রেফার বোনাস' : 'Referral Bonus') : 'VIP Bonus',
          title: `+৳${entry.amount.toLocaleString('en-US')}`,
          body: entry.note,
          time: new Date(entry.createdAt).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }),
          createdAtMs: new Date(entry.createdAt).getTime() || 0,
        });
      });

    deposits.slice(0, 5).forEach((dep) => {
      const statusText =
        dep.status === 'completed'
          ? lang === 'bn'
            ? `ট্রানজেকশন ${dep.txId || dep.orderId} সফলভাবে ব্যালেন্সে যোগ হয়েছে।`
            : `Deposit ${dep.txId || dep.orderId} verified and credited to your balance.`
          : dep.status === 'pending'
            ? lang === 'bn'
              ? `রিসিপ্ট (${dep.txId}) জমা হয়েছে — যাচাই চলছে।`
              : `Receipt (${dep.txId}) submitted — verification pending.`
            : lang === 'bn'
              ? `অর্ডার ${dep.orderId || ''} তৈরি হয়েছে — রিসিপ্ট জমা দিন।`
              : `Order ${dep.orderId || ''} created — submit receipt to verify.`;

      items.push({
        id: `dep-${dep.id}`,
        tag: lang === 'bn' ? 'ডিপোজিট' : 'Deposit',
        title: `৳${dep.amount.toLocaleString('en-US')} (${dep.method.toUpperCase()})`,
        body: statusText,
        time: new Date(dep.createdAt).toLocaleString([], {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        createdAtMs: new Date(dep.createdAt).getTime() || 0,
      });
    });

    withdrawals.slice(0, 5).forEach((wd) => {
      const wdBody =
        wd.status === 'completed'
          ? lang === 'bn'
            ? 'আপনার উইথড্র রিকোয়েস্ট সফলভাবে সম্পন্ন হয়েছে।'
            : 'Your withdrawal has been completed.'
          : lang === 'bn'
            ? 'আপনার উইথড্র রিকোয়েস্ট পেন্ডিংয়ে আছে — যাচাই শেষে পাঠানো হবে।'
            : 'Your withdrawal request is pending processing.';

      items.push({
        id: `wd-${wd.id}`,
        tag: lang === 'bn' ? 'উইথড্র' : 'Withdraw',
        title: `৳${wd.amount.toLocaleString('en-US')} (${wd.method.toUpperCase()})`,
        body: wdBody,
        time: new Date(wd.createdAt).toLocaleString([], {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }),
        createdAtMs: new Date(wd.createdAt).getTime() || 0,
      });
    });

    return items.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [balanceLedger, deposits, giftRedemptions, lang, notifications, withdrawals]);

  const serverReadAtMs = user?.notificationsReadAt
    ? new Date(user.notificationsReadAt).getTime() || 0
    : 0;
  const effectiveReadAtMs = Math.max(serverReadAtMs, localReadAtMs);
  const unreadCount = Math.min(
    notificationItems.filter((item) => item.createdAtMs > effectiveReadAtMs).length,
    9,
  );

  const handleOpenNotifications = async () => {
    setLocalReadAtMs(Date.now());
    setNotifPermState(getNotificationPermissionState());
    setActivePanel('notifications');
    onRefreshNotifications?.();
    if (!authToken || !user?.id) return;
    try {
      const updatedUser = await markMemberNotificationsReadUnified(user.id, authToken);
      onUserUpdate?.(updatedUser);
    } catch {
      // Non-blocking sync
    }
  };

  const handleEnableMobileNotifications = async () => {
    setRequestingNotifPerm(true);
    try {
      const state = await requestMobileNotificationPermission();
      setNotifPermState(state);
      if (state === 'granted') {
        await showMobileNotification({
          title: 'MAX WIN নোটিফিকেশন চালু হয়েছে',
          body: 'ডিপোজিট, উইথড্র ও বোনাস আপডেট সরাসরি ফোনে পাবেন।',
          tag: 'maxwin-welcome-notif',
        });
      }
      if (user?.id) {
        const updatedUser = await syncDeviceNotificationStateUnified(user.id, authToken, state, []);
        if (updatedUser) {
          onUserUpdate?.(updatedUser);
        }
      }
    } finally {
      setRequestingNotifPerm(false);
    }
  };

  useEffect(() => {
    setNicknameInput(displayNickname);
  }, [displayNickname]);

  useEffect(() => {
    if (!activePanel) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActivePanel(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePanel]);

  const copyValue = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setCopiedKey(null);
    }
  };

  const handleSaveNickname = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = nicknameInput.trim();
    if (!/^[a-zA-Z0-9_\-. ]{2,24}$/.test(cleaned)) {
      setNicknameError(
        lang === 'bn'
          ? 'নিকনেম ২ থেকে ২৪ অক্ষরের মধ্যে হতে হবে।'
          : 'Nickname must be 2 to 24 valid characters.',
      );
      return;
    }

    if (!authToken || !user?.id) {
      setNicknameError(
        lang === 'bn' ? 'সেশন পাওয়া যায়নি। পুনরায় লগইন করুন।' : 'Session expired. Please sign in again.',
      );
      return;
    }

    setSavingNickname(true);
    setNicknameError(null);
    try {
      const updatedUser = await updateMemberNicknameUnified(user.id, authToken, cleaned);
      onUserUpdate?.(updatedUser);
      setActivePanel(null);
    } catch (err) {
      setNicknameError(
        getFriendlyFirebaseError(
          err,
          lang === 'bn' ? 'নিকনেম আপডেট করা যায়নি।' : 'Could not update nickname.',
        ),
      );
    } finally {
      setSavingNickname(false);
    }
  };

  const handleUpdatePhone = async (e: FormEvent) => {
    e.preventDefault();
    setPhoneError(null);
    setPhoneSuccess(null);

    const digits = phoneInput.replace(/[^\d]/g, '').replace(/^0+/, '');
    if (digits.length > 0 && digits.length < 7) {
      setPhoneError(
        lang === 'bn'
          ? 'সঠিক মোবাইল নম্বর লিখুন (কমপক্ষে ৭ ডিজিট)।'
          : 'Enter a valid phone number (at least 7 digits).',
      );
      return;
    }

    if (!authToken || !user?.id) {
      setPhoneError(
        lang === 'bn' ? 'সেশন পাওয়া যায়নি। আবার লগইন করুন।' : 'Session expired.',
      );
      return;
    }

    setSavingPhone(true);
    try {
      const updatedUser = await updateMemberPhoneUnified(user.id, authToken, phoneCountry, digits);
      onUserUpdate?.(updatedUser);
      setPhoneSuccess(
        lang === 'bn' ? 'যোগাযোগের নম্বর আপডেট হয়েছে।' : 'Phone number updated successfully.',
      );
    } catch (err) {
      setPhoneError(
        getFriendlyFirebaseError(
          err,
          lang === 'bn' ? 'নম্বর আপডেট করা যায়নি।' : 'Could not update phone number.',
        ),
      );
    } finally {
      setSavingPhone(false);
    }
  };

  const handleChangePhonePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);

    if (!curPassword) {
      setPasswordFeedback({
        type: 'error',
        text: lang === 'bn' ? 'বর্তমান পাসওয়ার্ড লিখুন।' : 'Enter current password.',
      });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 72) {
      setPasswordFeedback({
        type: 'error',
        text: lang === 'bn' ? 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : 'New password must be 6-72 chars.',
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordFeedback({
        type: 'error',
        text: lang === 'bn' ? 'নতুন পাসওয়ার্ড দুটি মিলছে না।' : 'New passwords do not match.',
      });
      return;
    }

    setSavingPassword(true);
    try {
      const updatedUser = await changePhonePassword(authToken, {
        currentPassword: curPassword,
        newPassword,
        confirmNewPassword,
      });
      onUserUpdate?.(updatedUser);
      setCurPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPasswordFeedback({
        type: 'success',
        text: lang === 'bn' ? 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে!' : 'Password changed successfully!',
      });
    } catch (err) {
      setPasswordFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Password change failed.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleClaimVipBonus = async (level: 1 | 2, kind: 'level' | 'monthly') => {
    if (!authToken || !user?.id) {
      setVipFeedback({
        type: 'error',
        text: lang === 'bn' ? 'সেশন পাওয়া যায়নি। পুনরায় লগইন করুন।' : 'Session expired.',
      });
      return;
    }

    const opKey = `${level}-${kind}`;
    setClaimingVipKey(opKey);
    setVipFeedback(null);
    try {
      const result = await claimVipBonusUnified(user.id, authToken, level, kind);
      onUserUpdate?.(result.user);
      setVipFeedback({
        type: 'success',
        text:
          lang === 'bn'
            ? `VIP${level} বোনাস +৳${result.bonusAmount} ব্যালেন্সে যোগ হয়েছে!`
            : `VIP${level} bonus +৳${result.bonusAmount} credited!`,
      });
    } catch (err) {
      setVipFeedback({
        type: 'error',
        text: getFriendlyFirebaseError(err, lang === 'bn' ? 'বোনাস নেওয়া যায়নি।' : 'Claim failed.'),
      });
    } finally {
      setClaimingVipKey(null);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await Promise.resolve(onLogout());
    } finally {
      setSigningOut(false);
      setLogoutModalOpen(false);
    }
  };

  const openGiftDashboard = (prefillCode?: string) => {
    setActivePanel(null);
    if (onOpenGift) {
      onOpenGift(prefillCode);
    } else {
      onOpenWallet('gift');
    }
  };

  const menuRows = [
    {
      id: 'notifications',
      label: lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications',
      icon: <IconBell className="h-[20px] w-[20px] text-[#B8860B]" />,
      badge: unreadCount > 0 ? String(unreadCount) : null,
      rightText: null,
      onClick: () => {
        void handleOpenNotifications();
      },
    },
    {
      id: 'coupons',
      label: lang === 'bn' ? 'কুপন' : 'Coupons',
      icon: <IconCoupon className="h-[20px] w-[20px] text-[#B8860B]" />,
      badge: null,
      rightText: null,
      onClick: () => onOpenWallet('coupons'),
    },
    {
      id: 'referEarn',
      label: lang === 'bn' ? 'রেফার সিস্টেম' : 'Refer & Earn',
      icon: <UserPlus className="h-[20px] w-[20px] text-[#B8860B]" strokeWidth={2} aria-hidden="true" />,
      badge: null,
      rightText: user?.referralCount ? String(user.referralCount) : null,
      onClick: () => onOpenWallet('refer'),
    },
    {
      id: 'gameHistory',
      label: lang === 'bn' ? 'গেম হিস্ট্রি' : 'Game History',
      icon: <IconGamepadClock className="h-[20px] w-[20px] text-[#B8860B]" />,
      badge: null,
      rightText: totalRoundsPlayed > 0 ? String(totalRoundsPlayed) : null,
      onClick: () => setActivePanel('gameHistory'),
    },
    {
      id: 'gameStatistics',
      label: lang === 'bn' ? 'গেম স্ট্যাটিস্টিকস' : 'Game Statistics',
      icon: <IconGamepadStats className="h-[20px] w-[20px] text-[#B8860B]" />,
      badge: null,
      rightText: null,
      onClick: () => setActivePanel('gameStats'),
    },
    {
      id: 'security',
      label: lang === 'bn' ? 'অ্যাকাউন্ট ও নিরাপত্তা' : 'Account & Security',
      icon: <IconShieldCode className="h-[20px] w-[20px] text-[#B8860B]" />,
      badge: null,
      rightText: null,
      onClick: () => {
        setPhoneError(null);
        setPhoneSuccess(null);
        setActivePanel('security');
      },
    },
    {
      id: 'support',
      label: lang === 'bn' ? 'টেলিগ্রাম সাপোর্ট' : 'Live Support',
      icon: <IconHeadset className="h-[20px] w-[20px] text-[#B8860B]" />,
      badge: null,
      rightText: null,
      href: liveTelegramUrl,
      onClick: () => onOpenSupport('support'),
    },
    {
      id: 'gifts',
      label: lang === 'bn' ? 'গিফট' : 'Gifts',
      icon: <IconGift className="h-[20px] w-[20px] text-[#B8860B]" />,
      badge: null,
      rightText: giftRedemptions.length > 0 ? String(giftRedemptions.length) : null,
      onClick: () => openGiftDashboard(),
    },
    {
      id: 'language',
      label: lang === 'bn' ? 'ভাষা' : 'Language',
      icon: <IconTranslate className="h-[20px] w-[20px] text-[#B8860B]" />,
      badge: null,
      rightText: lang === 'bn' ? 'BN' : 'EN',
      onClick: onToggleLanguage,
    },
    {
      id: 'settings',
      label: lang === 'bn' ? 'সেটিংস' : 'Settings',
      icon: <IconSettings className="h-[20px] w-[20px] text-[#B8860B]" />,
      badge: null,
      rightText: null,
      onClick: () => setActivePanel('settings'),
    },
  ];

  const turnoverValue = user?.turnover ?? 0;
  const computedVipTier = turnoverValue >= 20000 ? 'VIP2' : turnoverValue >= 5000 ? 'VIP1' : 'VIP0';
  const currentMonthKey = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }, []);
  const claimedVipLevelBonuses = user?.claimedVipLevelBonuses ?? [];
  const claimedVipMonthlyBonuses = user?.claimedVipMonthlyBonuses ?? [];
  const nextVipTarget = turnoverValue >= 5000 ? 20000 : 5000;
  const nextVipLabel = turnoverValue >= 20000 ? 'VIP2 MAX' : turnoverValue >= 5000 ? 'VIP2' : 'VIP1';
  const vipProgressPct = Math.min(100, Math.round((turnoverValue / nextVipTarget) * 100));

  return (
    <>
      <section
        aria-label="Member Profile"
        className="mx-auto w-full max-w-[620px] pb-2"
      >
        {/* Top Curved 3D Pearl Ivory & Champagne Gold Header */}
        <div className="relative overflow-hidden rounded-b-[28px] border-b-[3px] border-[#C99B2B]/65 bg-[linear-gradient(155deg,#FFF9E6_0%,#F6DF9A_52%,#E5B94C_100%)] px-4 pt-5 pb-12 sm:px-6 shadow-[0_14px_34px_rgba(140,104,24,0.20),inset_0_2px_0_rgba(255,255,255,0.95)]">
          {/* 2D Filigree Crest Overlay */}
          <svg
            viewBox="0 0 600 180"
            fill="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full opacity-45"
          >
            <path
              d="M-30 140C120 70 280 155 440 70C510 35 565 25 630 55"
              stroke="#FFFFFF"
              strokeWidth="1.6"
            />
            <path
              d="M-20 45C110 115 260 35 420 110C500 145 560 130 620 95"
              stroke="#B8860B"
              strokeOpacity="0.28"
              strokeWidth="1.2"
            />
          </svg>

          <div className="relative z-10 flex items-center justify-between gap-3">
            {/* Avatar + UID + Nickname */}
            <div className="flex min-w-0 items-center gap-3.5">
              <img
                src={AVATAR_LOCAL_SRC}
                alt={displayNickname}
                decoding="async"
                className="h-[62px] w-[62px] shrink-0 rounded-full object-cover ring-2 ring-white shadow-[0_6px_18px_rgba(140,104,24,0.28)] select-none"
              />

              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-sans text-[15px] font-semibold tracking-wide text-[#1A140B] tabular-nums">
                    UID:&nbsp;&nbsp;{user?.uid || '--------'}
                  </span>
                  {user?.uid && (
                    <button
                      type="button"
                      onClick={() => copyValue('uid', user.uid)}
                      aria-label="Copy UID"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#7A5103] transition-transform duration-150 hover:bg-white/45 active:scale-95"
                    >
                      {copiedKey === 'uid' ? (
                        <IconCheck className="h-4 w-4 text-emerald-700" />
                      ) : (
                        <IconCopy className="h-4 w-4" />
                      )}
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="truncate font-sans text-[15px] font-semibold text-[#1A140B] max-w-[180px] sm:max-w-[260px]">
                    {displayNickname}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setNicknameInput(displayNickname);
                      setNicknameError(null);
                      setActivePanel('nickname');
                    }}
                    aria-label="Edit nickname"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#7A5103] transition-transform duration-150 hover:bg-white/45 active:scale-95"
                  >
                    <IconEdit className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Right Interactive VIP Badge */}
            <button
              type="button"
              onClick={() => {
                setVipFeedback(null);
                setActivePanel('vipInfo');
              }}
              aria-label="View VIP level progress"
              className="flex shrink-0 flex-col items-center rounded-xl p-1 transition-transform duration-150 hover:bg-white/35 active:scale-95"
            >
              <img
                src={VIP0_LOCAL_SRC}
                alt={computedVipTier}
                decoding="async"
                className="h-11 w-11 object-contain select-none drop-shadow-[0_4px_10px_rgba(140,104,24,0.28)]"
              />
              <span className="mt-1 rounded-full border border-[#B8860B]/45 bg-white/88 px-3 py-0.5 text-[11px] font-bold tracking-wide text-[#8C5B04]">
                {computedVipTier}
              </span>
            </button>
          </div>
        </div>

        {/* Overlapping 3D Frosted Pearl-Gold Wallet Card */}
        <div className="glass-3d-card relative z-10 mx-3.5 -mt-7 rounded-[18px] px-4 py-3.5">
          <div className="flex items-center justify-between gap-3">
            {/* Balance + Refresh */}
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="truncate font-sans text-[23px] sm:text-[25px] font-bold tracking-tight text-[#A66E04] tabular-nums">
                ৳{balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <button
                type="button"
                onClick={onRefreshWallet}
                aria-label="Refresh balance"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#7A6748] transition-colors duration-150 hover:bg-[#F5C542]/15 hover:text-[#1A140B] active:scale-95"
              >
                <IconRefresh className={`h-[17px] w-[17px] ${refreshingWallet ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Deposit & Withdraw Shortcuts */}
            <div className="flex shrink-0 items-center gap-5 sm:gap-6">
              <button
                type="button"
                onClick={() => onOpenWallet('deposit')}
                className="flex flex-col items-center gap-1 text-center transition-transform duration-150 active:scale-95"
              >
                <img
                  src={DEPOSIT_ICON_SRC}
                  alt="Deposit"
                  decoding="async"
                  className="h-7 w-7 object-contain select-none"
                />
                <span className="text-[12px] font-semibold text-[#1A140B] leading-none">
                  Deposit
                </span>
              </button>

              <button
                type="button"
                onClick={() => onOpenWallet('withdraw')}
                className="flex flex-col items-center gap-1 text-center transition-transform duration-150 active:scale-95"
              >
                <img
                  src={WITHDRAW_ICON_SRC}
                  alt="Withdraw"
                  decoding="async"
                  className="h-7 w-7 object-contain select-none"
                />
                <span className="text-[12px] font-semibold text-[#1A140B] leading-none">
                  Withdraw
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* 3D Frosted 10-Row Menu Card */}
        <div className="glass-3d-card mx-3.5 mt-3.5 overflow-hidden rounded-[18px]">
          {menuRows.map((row, idx) => {
            const rowInner = (
              <>
                <div className="flex min-w-0 items-center gap-3.5">
                  <span className="shrink-0">{row.icon}</span>
                  <span className="truncate text-[14px] sm:text-[14.5px] font-medium text-[#1A140B]">
                    {row.label}
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {row.badge && (
                    <span className="inline-flex min-w-[26px] items-center justify-center rounded-full bg-[linear-gradient(90deg,#FFF0B3_0%,#F5C542_100%)] px-2 py-[1px] text-[11px] font-extrabold text-[#261803] tabular-nums">
                      {row.badge}
                    </span>
                  )}
                  {row.rightText && (
                    <span className="text-[13px] font-semibold text-[#A66E04] tabular-nums">
                      {row.rightText}
                    </span>
                  )}
                  <IconChevronForward className="h-[15px] w-[15px] text-[#8F7D60]" />
                </div>
              </>
            );
            const rowClass =
              'flex min-h-[51px] w-full items-center justify-between gap-3 px-4 text-left transition-colors duration-150 hover:bg-[#FEF8E7]/75 active:bg-[#FDF0CC]/80';
            return (
              <div key={row.id}>
                {'href' in row && row.href ? (
                  <a
                    href={row.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={rowClass}
                  >
                    {rowInner}
                  </a>
                ) : (
                  <button type="button" onClick={row.onClick} className={rowClass}>
                    {rowInner}
                  </button>
                )}
                {idx < menuRows.length - 1 && (
                  <div className="mx-4 h-px bg-[#D4AF37]/20" aria-hidden="true" />
                )}
              </div>
            );
          })}
        </div>

        {/* Bottom 3D Sculpted Log out Pill Button */}
        <div className="mx-3.5 mt-4">
          <button
            type="button"
            onClick={() => setLogoutModalOpen(true)}
            disabled={signingOut}
            className="flex h-[46px] w-full items-center justify-center gap-2 rounded-full tab-3d-idle text-[15px] font-semibold text-[#A66E04] transition-transform duration-150 hover:border-[#B8860B] active:translate-y-[1.5px] disabled:opacity-60"
          >
            <span>Log out</span>
          </button>
        </div>
      </section>

      {/* Interactive Frosted Profile Action Modals */}
      <AnimatePresence>
        {activePanel && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A140B]/35 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setActivePanel(null)}
          >
            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[420px] overflow-hidden rounded-[22px] border border-[#D4AF37]/48 bg-[#FFFDF8]/95 backdrop-blur-2xl p-5 shadow-[0_24px_70px_rgba(120,88,16,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] will-change-[transform,opacity] gpu-layer"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#D4AF37]/25 pb-3.5">
                <h2 className="font-display text-base sm:text-lg font-bold text-[#1A140B]">
                  {activePanel === 'nickname' && (lang === 'bn' ? 'নিকনেম পরিবর্তন' : 'Edit Nickname')}
                  {activePanel === 'vipInfo' && (lang === 'bn' ? 'ভিআইপি স্ট্যাটাস ও টার্নওভার' : 'VIP Level & Progress')}
                  {activePanel === 'notifications' && (lang === 'bn' ? 'নোটিফিকেশন' : 'Notifications')}
                  {activePanel === 'gameHistory' && (lang === 'bn' ? 'গেম হিস্ট্রি' : 'Game History')}
                  {activePanel === 'gameStats' && (lang === 'bn' ? 'গেম স্ট্যাটিস্টিকস' : 'Game Statistics')}
                  {activePanel === 'security' && (lang === 'bn' ? 'অ্যাকাউন্ট ও নিরাপত্তা' : 'Account & Security')}
                  {activePanel === 'settings' && (lang === 'bn' ? 'সেটিংস' : 'Settings')}
                </h2>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  aria-label="Close"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-[#7A6748] hover:bg-[#F5C542]/15 hover:text-[#1A140B]"
                >
                  <IconClose className="h-5 w-5" />
                </button>
              </div>

              {activePanel === 'nickname' && (
                <form onSubmit={handleSaveNickname} className="mt-4 space-y-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-[#5C4B32]">
                      {lang === 'bn' ? 'নতুন নিকনেম লিখুন' : 'Enter new nickname'}
                    </label>
                    <input
                      type="text"
                      value={nicknameInput}
                      onChange={(e) => {
                        setNicknameInput(e.target.value);
                        setNicknameError(null);
                      }}
                      maxLength={24}
                      className="h-11 w-full rounded-xl border border-[#D4AF37]/42 bg-white/88 px-3.5 text-sm text-[#1A140B] focus:border-[#B8860B] focus:bg-white focus:outline-none"
                    />
                  </div>
                  {nicknameError && (
                    <p className="text-xs font-medium text-rose-600">{nicknameError}</p>
                  )}
                  <button
                    type="submit"
                    disabled={savingNickname}
                    className="flex h-11 w-full items-center justify-center gap-2 rounded-full glass-3d-btn text-sm font-extrabold text-[#261803] disabled:opacity-60"
                  >
                    {savingNickname && <IconSpinner className="h-4 w-4" />}
                    <span>{lang === 'bn' ? 'সেভ করুন' : 'Save Nickname'}</span>
                  </button>
                </form>
              )}

              {activePanel === 'vipInfo' && (
                <div className="mt-4 max-h-[68vh] space-y-3.5 overflow-y-auto pr-1">
                  {/* Top Current VIP Status Card */}
                  <div className="rounded-2xl border border-[#D4AF37]/45 bg-[linear-gradient(145deg,#FFF9E6,#F7E4A6)] p-3.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <img
                          src={VIP0_LOCAL_SRC}
                          alt={computedVipTier}
                          className="h-11 w-11 object-contain"
                        />
                        <div>
                          <p className="text-[11px] text-[#64543B]">
                            {lang === 'bn' ? 'বর্তমান ভিআইপি লেভেল' : 'Current VIP Level'}
                          </p>
                          <p className="font-display text-lg font-extrabold text-[#8C5B04]">
                            {computedVipTier}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-[11px] text-[#64543B]">
                          {lang === 'bn' ? 'মোট টার্নওভার' : 'Total Turnover'}
                        </p>
                        <p className="font-mono text-sm font-bold text-[#1A140B] tabular-nums">
                          ৳{turnoverValue.toLocaleString('en-US')} / ৳{nextVipTarget.toLocaleString('en-US')}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3">
                      <div className="mb-1 flex justify-between text-[11px] text-[#5C4B32]">
                        <span>
                          {nextVipLabel}{' '}
                          {lang === 'bn' ? 'টার্নওভার প্রোগ্রেস' : 'Turnover Progress'}
                        </span>
                        <span className="font-mono font-bold text-[#8C5B04]">{vipProgressPct}%</span>
                      </div>
                      <progress
                        value={vipProgressPct}
                        max={100}
                        aria-label="VIP Turnover Progress"
                        className="block h-2 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-[#EFE6D2] [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-gradient-to-r [&::-webkit-progress-value]:from-[#D4AF37] [&::-webkit-progress-value]:to-[#F5C542] [&::-moz-progress-bar]:bg-[#D4AF37]"
                      />
                    </div>
                  </div>

                  {vipFeedback && (
                    <p
                      className={`rounded-xl px-3 py-2 text-center text-xs font-semibold ${
                        vipFeedback.type === 'error'
                          ? 'border border-rose-500/35 bg-rose-500/10 text-rose-700'
                          : 'border border-emerald-500/35 bg-emerald-500/12 text-emerald-700'
                      }`}
                    >
                      {vipFeedback.text}
                    </p>
                  )}

                  {/* 2 VIP Levels: VIP1 (5,000 -> 30 / 80) & VIP2 (20,000 -> 100 / 150) */}
                  {[
                    {
                      level: 1 as const,
                      turnoverReq: 5000,
                      levelBonus: 30,
                      monthlyBonus: 80,
                    },
                    {
                      level: 2 as const,
                      turnoverReq: 20000,
                      levelBonus: 100,
                      monthlyBonus: 150,
                    },
                  ].map((vip) => {
                    const unlocked = turnoverValue >= vip.turnoverReq;
                    const levelPct = Math.min(100, Math.round((turnoverValue / vip.turnoverReq) * 100));
                    const levelClaimed = claimedVipLevelBonuses.includes(vip.level);
                    const monthlyClaimed =
                      claimedVipMonthlyBonuses.includes(`VIP${vip.level}-${currentMonthKey}`) ||
                      claimedVipMonthlyBonuses.includes(`${vip.level}:${currentMonthKey}`);

                    return (
                      <div
                        key={vip.level}
                        className={`rounded-2xl border p-3.5 space-y-3 ${
                          unlocked
                            ? 'border-[#D4AF37]/55 bg-[#FEF7E0]/85'
                            : 'border-[#D4AF37]/25 bg-white/80'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-[#D4AF37]/20 pb-2.5">
                          <div className="flex items-center gap-2">
                            <span className="rounded-lg bg-[linear-gradient(135deg,#FFE270_0%,#F59E0B_100%)] px-2.5 py-0.5 font-display text-xs font-black text-[#261803]">
                              VIP{vip.level}
                            </span>
                            <span className="text-xs font-semibold text-[#1A140B]">
                              {lang === 'bn'
                                ? `টার্নওভার ৳${vip.turnoverReq.toLocaleString('en-US')}`
                                : `Turnover ৳${vip.turnoverReq.toLocaleString('en-US')}`}
                            </span>
                          </div>
                          <span
                            className={`text-[11px] font-bold ${
                              unlocked ? 'text-emerald-700' : 'text-[#64543B]'
                            }`}
                          >
                            {unlocked
                              ? lang === 'bn'
                                ? 'আনলকড'
                                : 'Unlocked'
                              : `${levelPct}%`}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          {/* Level Completion Bonus */}
                          <div className="flex flex-col justify-between rounded-xl border border-[#D4AF37]/25 bg-white/85 p-2.5">
                            <div>
                              <p className="text-[11px] text-[#64543B]">
                                {lang === 'bn' ? 'লেভেল পূরণ বোনাস' : 'Level Bonus'}
                              </p>
                              <p className="mt-0.5 font-mono text-base font-extrabold text-[#A66E04]">
                                ৳{vip.levelBonus}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={!unlocked || levelClaimed || claimingVipKey !== null}
                              onClick={() => void handleClaimVipBonus(vip.level, 'level')}
                              className={`mt-2 flex h-8 w-full items-center justify-center rounded-full text-[11.5px] font-bold transition-all ${
                                levelClaimed
                                  ? 'bg-emerald-500/15 text-emerald-700'
                                  : unlocked
                                    ? 'glass-3d-btn text-[#261803] active:scale-[0.97]'
                                    : 'bg-[#EDE6D6] text-[#8F7D60]'
                              }`}
                            >
                              {claimingVipKey === `${vip.level}-level` ? (
                                <IconSpinner className="h-3.5 w-3.5" />
                              ) : levelClaimed ? (
                                lang === 'bn' ? 'নেওয়া হয়েছে' : 'Claimed'
                              ) : unlocked ? (
                                lang === 'bn' ? 'বোনাস নিন' : 'Claim'
                              ) : (
                                lang === 'bn' ? 'লকড' : 'Locked'
                              )}
                            </button>
                          </div>

                          {/* Monthly Bonus */}
                          <div className="flex flex-col justify-between rounded-xl border border-[#D4AF37]/25 bg-white/85 p-2.5">
                            <div>
                              <p className="text-[11px] text-[#64543B]">
                                {lang === 'bn' ? 'মাসিক বোনাস' : 'Monthly Bonus'}
                              </p>
                              <p className="mt-0.5 font-mono text-base font-extrabold text-[#A66E04]">
                                ৳{vip.monthlyBonus}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={!unlocked || monthlyClaimed || claimingVipKey !== null}
                              onClick={() => void handleClaimVipBonus(vip.level, 'monthly')}
                              className={`mt-2 flex h-8 w-full items-center justify-center rounded-full text-[11.5px] font-bold transition-all ${
                                monthlyClaimed
                                  ? 'bg-emerald-500/15 text-emerald-700'
                                  : unlocked
                                    ? 'border border-[#B8860B] bg-white text-[#8C5B04] hover:bg-[#FEF7E0] active:scale-[0.97]'
                                    : 'bg-[#EDE6D6] text-[#8F7D60]'
                              }`}
                            >
                              {claimingVipKey === `${vip.level}-monthly` ? (
                                <IconSpinner className="h-3.5 w-3.5" />
                              ) : monthlyClaimed ? (
                                lang === 'bn' ? 'এই মাসে নেওয়া' : 'Claimed'
                              ) : unlocked ? (
                                lang === 'bn' ? 'মাসিক বোনাস' : 'Claim'
                              ) : (
                                lang === 'bn' ? 'লকড' : 'Locked'
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {activePanel === 'notifications' && (
                <div className="mt-4 space-y-3">
                  {/* Real Native Mobile OS Notification Permission Card */}
                  <div className="rounded-2xl border border-[#D4AF37]/45 bg-[linear-gradient(155deg,#FFF9E6_0%,#FAF1D4_100%)] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-[#8C5B04]">
                        <BellRing className="h-4.5 w-4.5 shrink-0" />
                        <span className="text-xs font-extrabold">
                          {lang === 'bn' ? 'মোবাইল রিয়েল নোটিফিকেশন' : 'Mobile Push Alerts'}
                        </span>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                          notifPermState === 'granted'
                            ? 'bg-emerald-500/15 text-emerald-700'
                            : notifPermState === 'denied'
                              ? 'bg-rose-500/15 text-rose-700'
                              : 'bg-amber-500/20 text-amber-800'
                        }`}
                      >
                        {notifPermState === 'granted'
                          ? lang === 'bn'
                            ? 'চালু আছে'
                            : 'Enabled'
                          : notifPermState === 'denied'
                            ? lang === 'bn'
                              ? 'বন্ধ করা'
                              : 'Blocked'
                            : notifPermState === 'unsupported'
                              ? lang === 'bn'
                                ? 'সাপোর্ট নেই'
                                : 'Unsupported'
                              : lang === 'bn'
                                ? 'অনুরোধ বাকি'
                                : 'Off'}
                      </span>
                    </div>

                    {notifPermState !== 'granted' && notifPermState !== 'unsupported' && (
                      <button
                        type="button"
                        disabled={requestingNotifPerm}
                        onClick={() => void handleEnableMobileNotifications()}
                        className="mt-2.5 flex h-9 w-full items-center justify-center gap-2 rounded-full glass-3d-btn text-xs font-extrabold text-[#261803] disabled:opacity-60"
                      >
                        {requestingNotifPerm ? (
                          <IconSpinner className="h-3.5 w-3.5" />
                        ) : (
                          <Smartphone className="h-3.5 w-3.5" />
                        )}
                        <span>
                          {notifPermState === 'denied'
                            ? lang === 'bn'
                              ? 'ব্রাউজার সেটিংস থেকে চালু করুন'
                              : 'Enable in Browser Settings'
                            : lang === 'bn'
                              ? 'মোবাইলে নোটিফিকেশন চালু করুন'
                              : 'Enable Mobile Notifications'}
                        </span>
                      </button>
                    )}
                  </div>

                  {notificationItems.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-xl border border-[#D4AF37]/25 bg-white/75 px-4 py-8 text-center">
                      <p className="text-xs font-medium text-[#7A6748]">
                        {lang === 'bn' ? 'এখনো কোনো নোটিফিকেশন নেই' : 'No Notifications'}
                      </p>
                    </div>
                  ) : (
                    <div className="max-h-[48vh] space-y-2.5 overflow-y-auto pr-1">
                      {notificationItems.map((note) => (
                        <div
                          key={note.id}
                          className="rounded-xl border border-[#D4AF37]/30 bg-white/85 p-3.5"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-semibold text-[#A66E04]">{note.tag}</span>
                            <div className="flex items-center gap-2">
                              {note.delivered && (
                                <span className="text-[10px] font-bold text-emerald-700">✓ Mobile</span>
                              )}
                              <span className="text-[#7A6748] tabular-nums">{note.time}</span>
                            </div>
                          </div>
                          <p className="mt-1 text-sm font-semibold text-[#1A140B]">{note.title}</p>
                          <p className="mt-1 text-xs leading-relaxed text-[#5C4B32]">{note.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activePanel === 'gameHistory' && (
                gameHistory.length === 0 ? (
                  <div className="mt-4 flex flex-col items-center justify-center rounded-xl border border-[#D4AF37]/25 bg-white/75 px-4 py-8 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#D4AF37]/30 bg-[#FAF5E8]/85 text-[#C8B282]">
                      <FileText className="h-8 w-8" strokeWidth={1.6} aria-hidden="true" />
                    </div>
                    <p className="mt-2 text-xs font-medium text-[#7A6748]">
                      {lang === 'bn' ? 'কোনো রেকর্ড নেই' : 'No Records'}
                    </p>
                    {onGoHome && (
                      <button
                        type="button"
                        onClick={() => {
                          setActivePanel(null);
                          onGoHome();
                        }}
                        className="mt-3 inline-flex h-9 items-center justify-center rounded-full glass-3d-btn px-5 text-xs font-extrabold text-[#261803]"
                      >
                        {lang === 'bn' ? 'গেম খেলুন' : 'Explore Games'}
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="mt-4 max-h-[55vh] space-y-2.5 overflow-y-auto pr-1">
                    {gameHistory.map((round) => {
                      const isWin = round.payout > round.betAmount;
                      return (
                        <div
                          key={round.id}
                          className="flex items-center justify-between gap-3 rounded-xl border border-[#D4AF37]/28 bg-white/85 px-3.5 py-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-xs sm:text-sm font-bold text-[#1A140B]">
                                {round.gameName}
                              </p>
                              <span
                                className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                  isWin
                                    ? 'bg-emerald-500/15 text-emerald-700'
                                    : round.payout > 0
                                      ? 'bg-[#F5C542]/25 text-[#8C5B04]'
                                      : 'bg-rose-500/12 text-rose-600'
                                }`}
                              >
                                {round.multiplier.toFixed(2)}x
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-[#64543B] tabular-nums">
                              {lang === 'bn' ? 'বেট' : 'Bet'}: ৳{round.betAmount.toLocaleString('en-US')} •{' '}
                              {new Date(round.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>

                          <div className="shrink-0 text-right">
                            <p
                              className={`font-mono text-xs sm:text-sm font-bold tabular-nums ${
                                isWin
                                  ? 'text-emerald-700'
                                  : round.payout > 0
                                    ? 'text-[#A66E04]'
                                    : 'text-rose-600'
                              }`}
                            >
                              {round.profit >= 0 ? '+' : ''}৳{round.profit.toLocaleString('en-US', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </p>
                            <p className="font-mono text-[10px] text-[#5C4B32] tabular-nums">
                              {lang === 'bn' ? 'রিটার্ন' : 'Payout'}: ৳{round.payout.toLocaleString('en-US', {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              )}

              {activePanel === 'gameStats' && (
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-[#D4AF37]/28 bg-white/85 p-3">
                    <p className="text-[11px] text-[#64543B]">{lang === 'bn' ? 'মোট ডিপোজিট' : 'Total Deposits'}</p>
                    <p className="mt-1 font-mono text-base font-bold text-emerald-700 tabular-nums">
                      ৳{totalDepositAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#D4AF37]/28 bg-white/85 p-3">
                    <p className="text-[11px] text-[#64543B]">{lang === 'bn' ? 'মোট উইথড্র' : 'Total Withdrawals'}</p>
                    <p className="mt-1 font-mono text-base font-bold text-rose-600 tabular-nums">
                      ৳{totalWithdrawAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#D4AF37]/28 bg-white/85 p-3">
                    <p className="text-[11px] text-[#64543B]">{lang === 'bn' ? 'মোট টার্নওভার' : 'Total Turnover'}</p>
                    <p className="mt-1 font-mono text-base font-bold text-[#A66E04] tabular-nums">
                      ৳{turnoverValue.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#D4AF37]/28 bg-white/85 p-3">
                    <p className="text-[11px] text-[#64543B]">{lang === 'bn' ? 'মোট বোনাস' : 'Total Bonuses'}</p>
                    <p className="mt-1 font-mono text-base font-bold text-[#8C5B04] tabular-nums">
                      ৳{totalGiftBonus.toLocaleString('en-US', { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#D4AF37]/28 bg-white/85 p-3">
                    <p className="text-[11px] text-[#64543B]">{lang === 'bn' ? 'খেলা রাউন্ড' : 'Rounds Played'}</p>
                    <p className="mt-1 font-mono text-base font-bold text-[#1A140B] tabular-nums">
                      {totalRoundsPlayed}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#D4AF37]/28 bg-white/85 p-3">
                    <p className="text-[11px] text-[#64543B]">{lang === 'bn' ? 'ভিআইপি লেভেল' : 'VIP Level'}</p>
                    <p className="mt-1 font-mono text-base font-bold text-[#1A140B]">
                      {user?.tier || 'VIP0'}
                    </p>
                  </div>
                </div>
              )}

              {activePanel === 'security' && (
                <div className="mt-4 max-h-[65vh] space-y-3 overflow-y-auto pr-1 text-xs">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between rounded-xl border border-[#D4AF37]/28 bg-white/85 px-3.5 py-2.5">
                      <span className="text-[#64543B]">UID</span>
                      <span className="font-mono font-bold text-[#1A140B]">{user?.uid || '---'}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-[#D4AF37]/28 bg-white/85 px-3.5 py-2.5">
                      <span className="text-[#64543B] shrink-0">
                        {isPhoneSessionToken(authToken)
                          ? lang === 'bn'
                            ? 'লগইন ধরন'
                            : 'Login Method'
                          : lang === 'bn'
                            ? 'গুগল অ্যাকাউন্ট'
                            : 'Google Account'}
                      </span>
                      <span className="font-mono font-semibold text-emerald-700 truncate">
                        {isPhoneSessionToken(authToken)
                          ? lang === 'bn'
                            ? 'ফোন + পাসওয়ার্ড (সুরক্ষিত)'
                            : 'Phone + Password'
                          : user?.email || 'Verified'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-[#D4AF37]/28 bg-white/85 px-3.5 py-2.5">
                      <span className="text-[#64543B]">{lang === 'bn' ? 'ফোন নম্বর' : 'Phone'}</span>
                      <span className="font-mono font-semibold text-[#1A140B]">{user?.fullPhone || 'Not set'}</span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-[#D4AF37]/28 bg-white/85 px-3.5 py-2.5">
                      <span className="text-[#64543B]">{lang === 'bn' ? 'সেভ করা ওয়ালেট' : 'Bound Wallets'}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setActivePanel(null);
                          onOpenWallet('withdraw');
                        }}
                        className="font-semibold text-[#A66E04] hover:underline"
                      >
                        {user?.savedAccounts?.length ?? 0} {lang === 'bn' ? 'টি (ম্যানেজ)' : 'Saved (Manage)'}
                      </button>
                    </div>
                  </div>

                  {isPhoneSessionToken(authToken) ? (
                    <form
                      onSubmit={handleChangePhonePassword}
                      className="space-y-2.5 rounded-xl border border-[#D4AF37]/32 bg-[#FAF5E8]/85 p-3.5"
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#A66E04]">
                        <Lock className="h-3.5 w-3.5" />
                        <span>{lang === 'bn' ? 'পাসওয়ার্ড পরিবর্তন করুন' : 'Change Password'}</span>
                      </div>
                      <input
                        type="password"
                        value={curPassword}
                        onChange={(e) => {
                          setCurPassword(e.target.value);
                          setPasswordFeedback(null);
                        }}
                        placeholder={lang === 'bn' ? 'বর্তমান পাসওয়ার্ড' : 'Current password'}
                        className="h-10 w-full rounded-lg border border-[#D4AF37]/40 bg-white/90 px-3 text-xs text-[#1A140B] focus:border-[#B8860B] focus:outline-none"
                      />
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => {
                          setNewPassword(e.target.value);
                          setPasswordFeedback(null);
                        }}
                        placeholder={lang === 'bn' ? 'নতুন পাসওয়ার্ড (৬+ অক্ষর)' : 'New password (min 6)'}
                        className="h-10 w-full rounded-lg border border-[#D4AF37]/40 bg-white/90 px-3 text-xs text-[#1A140B] focus:border-[#B8860B] focus:outline-none"
                      />
                      <input
                        type="password"
                        value={confirmNewPassword}
                        onChange={(e) => {
                          setConfirmNewPassword(e.target.value);
                          setPasswordFeedback(null);
                        }}
                        placeholder={lang === 'bn' ? 'নতুন পাসওয়ার্ড আবার দিন' : 'Confirm new password'}
                        className="h-10 w-full rounded-lg border border-[#D4AF37]/40 bg-white/90 px-3 text-xs text-[#1A140B] focus:border-[#B8860B] focus:outline-none"
                      />
                      {passwordFeedback && (
                        <p
                          className={`text-[11px] font-semibold ${
                            passwordFeedback.type === 'error' ? 'text-rose-600' : 'text-emerald-700'
                          }`}
                        >
                          {passwordFeedback.text}
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={savingPassword}
                        className="flex h-10 w-full items-center justify-center gap-2 rounded-full glass-3d-btn text-xs font-extrabold text-[#261803] disabled:opacity-60"
                      >
                        {savingPassword && <IconSpinner className="h-3.5 w-3.5" />}
                        <span>{lang === 'bn' ? 'পাসওয়ার্ড আপডেট করুন' : 'Update Password'}</span>
                      </button>
                    </form>
                  ) : (
                    <form
                      onSubmit={handleUpdatePhone}
                      className="space-y-2.5 rounded-xl border border-[#D4AF37]/32 bg-[#FAF5E8]/85 p-3.5"
                    >
                      <p className="text-xs font-bold text-[#A66E04]">
                        {lang === 'bn' ? 'যোগাযোগের ফোন নম্বর আপডেট' : 'Update Contact Phone'}
                      </p>
                      <div className="flex gap-2">
                        <select
                          value={phoneCountry}
                          onChange={(e) => setPhoneCountry(e.target.value)}
                          aria-label="Country code"
                          className="h-10 rounded-lg border border-[#D4AF37]/40 bg-white/90 px-2 font-mono text-xs text-[#1A140B] focus:border-[#B8860B] focus:outline-none"
                        >
                          <option value="+880">+880</option>
                          <option value="+91">+91</option>
                          <option value="+1">+1</option>
                          <option value="+44">+44</option>
                        </select>
                        <input
                          type="tel"
                          inputMode="numeric"
                          value={phoneInput}
                          onChange={(e) => {
                            setPhoneInput(e.target.value);
                            setPhoneError(null);
                            setPhoneSuccess(null);
                          }}
                          placeholder={lang === 'bn' ? 'মোবাইল নম্বর লিখুন' : 'Phone number'}
                          className="h-10 flex-1 rounded-lg border border-[#D4AF37]/40 bg-white/90 px-3 text-xs text-[#1A140B] placeholder:text-[#8F7D60] focus:border-[#B8860B] focus:outline-none"
                        />
                      </div>
                      {phoneError && (
                        <p className="text-[11px] font-medium text-rose-600">{phoneError}</p>
                      )}
                      {phoneSuccess && (
                        <p className="text-[11px] font-medium text-emerald-700">{phoneSuccess}</p>
                      )}
                      <button
                        type="submit"
                        disabled={savingPhone}
                        className="flex h-10 w-full items-center justify-center gap-2 rounded-full glass-3d-btn text-xs font-extrabold text-[#261803] disabled:opacity-60"
                      >
                        {savingPhone && <IconSpinner className="h-3.5 w-3.5" />}
                        <span>{lang === 'bn' ? 'নম্বর সেভ করুন' : 'Save Contact Number'}</span>
                      </button>
                    </form>
                  )}
                </div>
              )}

              {activePanel === 'settings' && (
                <div className="mt-4 space-y-2.5">
                  <PWAInstallButton />

                  <button
                    type="button"
                    onClick={() => void handleEnableMobileNotifications()}
                    disabled={requestingNotifPerm}
                    className="flex h-11 w-full items-center justify-between rounded-xl border border-[#D4AF37]/28 bg-white/85 px-3.5 text-sm font-medium text-[#1A140B] hover:bg-[#FEF7E0]"
                  >
                    <span>{lang === 'bn' ? 'মোবাইল নোটিফিকেশন' : 'Mobile Push Alerts'}</span>
                    <span className="text-xs font-bold text-[#A66E04]">
                      {notifPermState === 'granted'
                        ? lang === 'bn'
                          ? 'চালু আছে'
                          : 'Enabled'
                        : lang === 'bn'
                          ? 'চালু করুন'
                          : 'Enable'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActivePanel('nickname')}
                    className="flex h-11 w-full items-center justify-between rounded-xl border border-[#D4AF37]/28 bg-white/85 px-3.5 text-sm font-medium text-[#1A140B] hover:bg-[#FEF7E0]"
                  >
                    <span>{lang === 'bn' ? 'নিকনেম পরিবর্তন' : 'Change Nickname'}</span>
                    <IconChevronForward className="h-4 w-4 text-[#8F7D60]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivePanel('security')}
                    className="flex h-11 w-full items-center justify-between rounded-xl border border-[#D4AF37]/28 bg-white/85 px-3.5 text-sm font-medium text-[#1A140B] hover:bg-[#FEF7E0]"
                  >
                    <span>{lang === 'bn' ? 'অ্যাকাউন্ট ও ফোন নিরাপত্তা' : 'Account & Phone Security'}</span>
                    <IconChevronForward className="h-4 w-4 text-[#8F7D60]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePanel(null);
                      onOpenWallet('history');
                    }}
                    className="flex h-11 w-full items-center justify-between rounded-xl border border-[#D4AF37]/28 bg-white/85 px-3.5 text-sm font-medium text-[#1A140B] hover:bg-[#FEF7E0]"
                  >
                    <span>{lang === 'bn' ? 'ডিপোজিট ও উইথড্র হিস্ট্রি' : 'Transaction History'}</span>
                    <IconChevronForward className="h-4 w-4 text-[#8F7D60]" />
                  </button>
                  <button
                    type="button"
                    onClick={onToggleLanguage}
                    className="flex h-11 w-full items-center justify-between rounded-xl border border-[#D4AF37]/28 bg-white/85 px-3.5 text-sm font-medium text-[#1A140B] hover:bg-[#FEF7E0]"
                  >
                    <span>{lang === 'bn' ? 'ভাষা পরিবর্তন' : 'Switch Language'}</span>
                    <span className="text-xs font-semibold text-[#A66E04]">
                      {lang === 'bn' ? 'বাংলা (BN)' : 'English (EN)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActivePanel(null);
                      onOpenSupport('privacy');
                    }}
                    className="flex h-11 w-full items-center justify-between rounded-xl border border-[#D4AF37]/28 bg-white/85 px-3.5 text-sm font-medium text-[#1A140B] hover:bg-[#FEF7E0]"
                  >
                    <span>{lang === 'bn' ? 'প্রাইভেসি পলিসি' : 'Privacy Agreement'}</span>
                    <IconChevronForward className="h-4 w-4 text-[#8F7D60]" />
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Logout Warning Confirmation Modal Matching Reference Screenshot */}
      <AnimatePresence>
        {logoutModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-warning-title"
            className="fixed inset-0 z-[70] flex items-center justify-center bg-[#1A140B]/35 backdrop-blur-sm p-5"
            onClick={() => !signingOut && setLogoutModalOpen(false)}
          >
            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { scale: 0.94, opacity: 0 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[340px] overflow-hidden rounded-[20px] border border-[#D4AF37]/48 bg-[#FFFDF8]/95 backdrop-blur-2xl shadow-[0_24px_60px_rgba(120,88,16,0.22)]"
            >
              <div className="border-b border-[#D4AF37]/25 py-4 text-center">
                <h2
                  id="logout-warning-title"
                  className="font-display text-[17px] font-bold tracking-wide text-[#1A140B]"
                >
                  Warning
                </h2>
              </div>

              <div className="px-5 pt-5 pb-6 text-center">
                <p className="text-[14.5px] font-normal text-[#4A3C28]">
                  Are you sure you want to logout
                </p>

                <div className="mt-6 grid grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => void handleSignOut()}
                    className="flex h-11 items-center justify-center gap-2 rounded-full bg-[linear-gradient(180deg,#F5924E_0%,#EC6F35_100%)] text-[14.5px] font-semibold text-white shadow-[0_6px_18px_rgba(236,111,53,0.34)] transition-transform active:scale-[0.97] disabled:opacity-60"
                  >
                    {signingOut && <IconSpinner className="h-4 w-4" />}
                    <span>Logout</span>
                  </button>

                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => setLogoutModalOpen(false)}
                    className="flex h-11 items-center justify-center rounded-full glass-3d-btn text-[14.5px] font-semibold text-[#261803] transition-transform active:scale-[0.97] disabled:opacity-60"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
