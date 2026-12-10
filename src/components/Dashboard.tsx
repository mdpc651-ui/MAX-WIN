import { useCallback, useEffect, useRef, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { CheckCircle2, ExternalLink, MailCheck, ShieldCheck } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  IconChevronBack,
  IconChevronForward,
  IconClose,
  IconCopy,
  IconHome,
  IconPlus,
  IconProfile,
  IconSpinner,
  IconWallet,
} from './PremiumIcons';
import CouponsPage from './CouponsPage';
import DepositPage from './DepositPage';
import GameGrid from './GameGrid';
import LuxuryBackdrop2D from './LuxuryBackdrop2D';
import ProfileView from './ProfileView';
import RankingsSection from './RankingsSection';
import ReferPage from './ReferPage';
import GiftPage from './GiftPage';
import SupportModal, { type ModalType } from './SupportModal';
import WalletHistoryPage, { type HistoryFilter } from './WalletHistoryPage';
import WinningInfoSection from './WinningInfoSection';
import WithdrawPage from './WithdrawPage';
import { auth, googleProvider } from '../firebase';
import type { Language } from '../i18n/translations';
import {
  loadMemberWalletSnapshotUnified,
  loadMergedSitePublicConfig,
  loadUserNotificationsUnified,
  syncDeviceNotificationStateUnified,
} from '../services/appApi';
import {
  DEFAULT_GAME_CONTROLS,
  PRIMARY_ADMIN_EMAIL,
  getFriendlyFirebaseError,
} from '../services/firestoreService';
import {
  dispatchPendingMobileAlerts,
  getNotificationPermissionState,
} from '../services/notificationService';
import type {
  BalanceLedgerRecord,
  DepositRecord,
  GameControlsConfig,
  GameRoundRecord,
  GiftRedemptionRecord,
  PublicUser,
  SavedWithdrawAccount,
  SiteNoticeItem,
  UserNotificationRecord,
  WalletPageRoute,
  WithdrawRecord,
} from '../types/auth';
import { buildProxiedImageUrl } from '../utils/safeFetch';

export const HEADER_NAME_LOGO_URL = '/assets/aistudio/maxwin_header_logo.png';
const HEADER_NAME_LOGO_PROXY_FALLBACK = buildProxiedImageUrl(
  'https://i.postimg.cc/rswrQqyt/slazzer-editor-52c17b1e-e572-4e14-a7d5-80cc7f7d95de.png',
);

export const NOTICE_HORN_ICON_URL =
  '/assets/aistudio/s17_horn-8b85d92c_8b85d92c.webp';
export const NOTICE_HORN_PROXY_FALLBACK = buildProxiedImageUrl(
  'https://i.postimg.cc/BvqcHnBz/s17-horn-8b85d92c.webp',
);

const BANNER_SLIDES = [
  {
    id: 'banner-1',
    localUrl: '/assets/aistudio/1796813585076_3e43a3a0.jpg',
    url: buildProxiedImageUrl('https://i.postimg.cc/1njqP4Qt/1796813585076.jpg'),
    alt: 'স্বাগতম MAX WIN — অনলাইন গেমিংয়ের সেরা অভিজ্ঞতা',
  },
  {
    id: 'banner-2',
    localUrl: '/assets/aistudio/1796813462895_c0d1da7c.jpg',
    url: buildProxiedImageUrl('https://i.postimg.cc/XBByv3jb/1796813462895.jpg'),
    alt: 'MAX WIN পরের দিনের ডিপোজিট রিওয়ার্ড',
  },
  {
    id: 'banner-3',
    localUrl: '/assets/aistudio/1796813429473_a4bf3365.jpg',
    url: buildProxiedImageUrl('https://i.postimg.cc/5YRC1jMk/1796813429473.jpg'),
    alt: 'MAX WIN সুপার জ্যাকপট',
  },
  {
    id: 'banner-4',
    localUrl: '/assets/aistudio/1796813448817_c9372403.jpg',
    url: buildProxiedImageUrl('https://i.postimg.cc/G85yr9Cm/1796813448817.jpg'),
    alt: 'সব গেম এক জায়গায় MAX WIN',
  },
];

interface NoticeItem {
  id: string;
  title: string;
  body: string;
  tag: string;
}

const DEFAULT_LOCALIZED_NOTICES: Record<Language, NoticeItem[]> = {
  bn: [
    {
      id: 'n1',
      tag: 'স্বাগতম',
      title: 'MAX WIN অফিসিয়াল প্ল্যাটফর্মে আপনাকে স্বাগতম',
      body: 'সুরক্ষিত অ্যাকাউন্ট ব্যবহার, দ্রুত লেনদেন এবং দৈনিক ও সাপ্তাহিক টাস্ক রিওয়ার্ড উপভোগ করতে আপনার অ্যাকাউন্ট তথ্য গোপন রাখুন।',
    },
    {
      id: 'n2',
      tag: 'বোনাস',
      title: 'দৈনিক ও সাপ্তাহিক টাস্ক এবং ভিআইপি বোনাস',
      body: 'প্রতিদিনের নির্ধারিত টাস্ক সম্পন্ন করে এবং বন্ধুদের ইনভাইট করে অতিরিক্ত রিওয়ার্ড অর্জন করুন।',
    },
    {
      id: 'n3',
      tag: 'নিরাপত্তা',
      title: '২৪/৭ নিরবচ্ছিন্ন গ্রাহক সহায়তা ও সুরক্ষা',
      body: 'আপনার পাসওয়ার্ড ও ইনভাইটেশন কোড কখনো অন্য কারো সাথে শেয়ার করবেন না। যেকোনো সহায়তার জন্য অফিসিয়াল সাপোর্টে যোগাযোগ করুন।',
    },
  ],
  en: [
    {
      id: 'n1',
      tag: 'Welcome',
      title: 'Welcome to the official MAX WIN platform',
      body: 'Enjoy protected member access, daily and weekly task rewards, and fast account services. Always keep your credentials private.',
    },
    {
      id: 'n2',
      tag: 'Rewards',
      title: 'Daily & Weekly Tasks and VIP Bonuses',
      body: 'Complete daily check-ins, active tasks, and member invitations to unlock extra bonus tiers.',
    },
    {
      id: 'n3',
      tag: 'Security',
      title: '24/7 Protected Access & Member Support',
      body: 'Never share your password or verification details with third parties. Contact official support anytime for assistance.',
    },
  ],
};

interface DashboardProps {
  lang?: Language;
  authToken?: string | null;
  user?: PublicUser | null;
  onUserUpdate?: (user: PublicUser) => void;
  onToggleLanguage?: () => void;
  onLogout?: () => void;
}

const SLIDE_TRACK_CLASSES = [
  'translate-x-0',
  '-translate-x-full',
  '-translate-x-[200%]',
  '-translate-x-[300%]',
] as const;

type ActiveAppPage = 'home' | 'profile' | WalletPageRoute;

export default function Dashboard({
  lang = 'bn',
  authToken = null,
  user = null,
  onUserUpdate,
  onToggleLanguage = () => {},
  onLogout = () => {},
}: DashboardProps) {
  const [activePage, setActivePage] = useState<ActiveAppPage>(() => {
    if (typeof window === 'undefined') return 'home';
    const hash = window.location.hash.toLowerCase();
    if (hash === '#/profile' || hash === '#profile') return 'profile';
    if (hash === '#/deposit' || hash === '#deposit') return 'deposit';
    if (hash === '#/withdraw' || hash === '#withdraw') return 'withdraw';
    if (hash === '#/history' || hash === '#history') return 'history';
    if (hash === '#/refer' || hash === '#refer') return 'refer';
    if (hash === '#/gift' || hash === '#gift') return 'gift';
    if (hash === '#/coupons' || hash === '#coupons') return 'coupons';
    return 'home';
  });
  const [returnPage, setReturnPage] = useState<'home' | 'profile'>('home');
  const [historyBackPage, setHistoryBackPage] = useState<'home' | 'profile' | 'deposit' | 'withdraw'>('profile');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [giftPrefillCode, setGiftPrefillCode] = useState<string>('');
  const [logoSrc, setLogoSrc] = useState(HEADER_NAME_LOGO_URL);
  const [logoFailed, setLogoFailed] = useState(false);
  const [hornSrc, setHornSrc] = useState(NOTICE_HORN_ICON_URL);
  const [activeIndex, setActiveIndex] = useState(0);
  const [fallbackSlides, setFallbackSlides] = useState<Record<string, boolean>>({});
  const [failedSlides, setFailedSlides] = useState<Record<string, boolean>>({});
  const [paused, setPaused] = useState(false);
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [supportModalType, setSupportModalType] = useState<ModalType>(null);

  // Header Brand Logo -> Gmail Verification & Admin Panel Gate Modal
  const [brandVerifyOpen, setBrandVerifyOpen] = useState(false);
  const [verifiedGmail, setVerifiedGmail] = useState<string | null>(() => {
    const cur = auth.currentUser;
    return cur?.emailVerified && cur.email ? cur.email : null;
  });
  const [verifyingGmail, setVerifyingGmail] = useState(false);
  const [gmailVerifyError, setGmailVerifyError] = useState<string | null>(null);
  const [copiedAdminLink, setCopiedAdminLink] = useState(false);

  // Admin-managed Live Site Config (Notices + Game Controls)
  const [remoteNotices, setRemoteNotices] = useState<SiteNoticeItem[] | null>(null);
  const [gameControls, setGameControls] = useState<GameControlsConfig>(DEFAULT_GAME_CONTROLS);

  const [balance, setBalance] = useState<number>(user?.balance ?? 0);
  const [wagerRequired, setWagerRequired] = useState<number>(user?.wagerRequired ?? 0);
  const [deposits, setDeposits] = useState<DepositRecord[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawRecord[]>([]);
  const [gameHistory, setGameHistory] = useState<GameRoundRecord[]>([]);
  const [giftRedemptions, setGiftRedemptions] = useState<GiftRedemptionRecord[]>([]);
  const [balanceLedger, setBalanceLedger] = useState<BalanceLedgerRecord[]>([]);
  const [userNotifications, setUserNotifications] = useState<UserNotificationRecord[]>([]);
  const [savedAccounts, setSavedAccounts] = useState<SavedWithdrawAccount[]>(
    user?.savedAccounts ?? [],
  );
  const [refreshingWallet, setRefreshingWallet] = useState(false);
  const [refreshToastVisible, setRefreshToastVisible] = useState(false);
  const refreshToastTimer = useRef<number | null>(null);
  const touchStartX = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();

  const isVerifiedAdminEmail =
    typeof verifiedGmail === 'string' &&
    verifiedGmail.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL.toLowerCase();

  const adminDirectUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/#/admin` : '/#/admin';

  const triggerRefreshToast = useCallback(() => {
    if (refreshToastTimer.current !== null) {
      window.clearTimeout(refreshToastTimer.current);
    }
    setRefreshToastVisible(true);
    refreshToastTimer.current = window.setTimeout(() => {
      setRefreshToastVisible(false);
      refreshToastTimer.current = null;
    }, 1600);
  }, []);

  useEffect(() => {
    return () => {
      if (refreshToastTimer.current !== null) {
        window.clearTimeout(refreshToastTimer.current);
      }
    };
  }, []);

  const syncNotifications = useCallback(async () => {
    if (!user?.id || !authToken) return;
    try {
      const notifs = await loadUserNotificationsUnified(user.id, authToken);
      setUserNotifications(notifs);
      const deliveredIds = await dispatchPendingMobileAlerts(user.id, notifs);
      const permState = getNotificationPermissionState();
      if (deliveredIds.length > 0 || (user.notificationPermission && user.notificationPermission !== permState)) {
        await syncDeviceNotificationStateUnified(user.id, authToken, permState, deliveredIds);
      }
    } catch {
      // Non-blocking notification sync
    }
  }, [authToken, user?.id, user?.notificationPermission]);

  const fetchSiteConfig = useCallback(async () => {
    try {
      const cfg = await loadMergedSitePublicConfig();
      if (Array.isArray(cfg.notices) && cfg.notices.length > 0) {
        setRemoteNotices(cfg.notices);
      }
      if (cfg.gameControls) {
        setGameControls(cfg.gameControls);
      }
    } catch {
      // Keep current config
    }
  }, []);

  const fetchWallet = useCallback(
    async (showToast = false) => {
      if (!authToken || !user?.id) return;
      setRefreshingWallet(true);
      try {
        const snapshot = await loadMemberWalletSnapshotUnified(user.id, authToken);
        setBalance(snapshot.balance);
        setWagerRequired(snapshot.wagerRequired);
        setDeposits(snapshot.deposits);
        setWithdrawals(snapshot.withdrawals);
        setGiftRedemptions(snapshot.giftRedemptions);
        setBalanceLedger(snapshot.balanceLedger);
        setSavedAccounts(snapshot.savedAccounts);
        if (snapshot.user && onUserUpdate) {
          onUserUpdate(snapshot.user);
        }
        if (showToast) {
          triggerRefreshToast();
        }
      } catch {
        // Keep current balance on transient network hiccup
      } finally {
        setRefreshingWallet(false);
      }
    },
    [authToken, onUserUpdate, triggerRefreshToast, user?.id],
  );

  useEffect(() => {
    if (typeof user?.balance === 'number') {
      setBalance(user.balance);
    }
    if (typeof user?.wagerRequired === 'number') {
      setWagerRequired(user.wagerRequired);
    }
  }, [user?.balance, user?.wagerRequired]);

  useEffect(() => {
    if (Array.isArray(user?.savedAccounts)) {
      setSavedAccounts(user.savedAccounts);
    }
  }, [user?.savedAccounts]);

  useEffect(() => {
    void fetchWallet(false);
    void fetchSiteConfig();
    void syncNotifications();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void syncNotifications();
        void fetchSiteConfig();
      }
    }, 25000);

    return () => window.clearInterval(intervalId);
  }, [fetchSiteConfig, fetchWallet, syncNotifications]);

  const noticeList: NoticeItem[] =
    remoteNotices && remoteNotices.length > 0
      ? remoteNotices.map((n) => ({
          id: n.id,
          tag: n.tag || 'বিজ্ঞপ্তি',
          title: n.title,
          body: n.body,
        }))
      : DEFAULT_LOCALIZED_NOTICES[lang];

  const marqueeText = noticeList.map((n) => n.title).join('   •   ');

  useEffect(() => {
    BANNER_SLIDES.forEach((slide) => {
      const preload = new Image();
      preload.referrerPolicy = 'no-referrer';
      preload.src = slide.localUrl;
      if (typeof preload.decode === 'function') {
        preload.decode().catch(() => {});
      }
    });
  }, []);

  useEffect(() => {
    if (paused || prefersReducedMotion) return;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % BANNER_SLIDES.length);
    }, 3800);

    return () => window.clearInterval(timer);
  }, [paused, prefersReducedMotion]);

  useEffect(() => {
    if (!noticeModalOpen && !brandVerifyOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNoticeModalOpen(false);
        setBrandVerifyOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [brandVerifyOpen, noticeModalOpen]);

  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash === '#/profile' || hash === '#profile') {
        setActivePage('profile');
        return;
      }
      if (hash === '#/deposit' || hash === '#deposit') {
        setActivePage('deposit');
        return;
      }
      if (hash === '#/withdraw' || hash === '#withdraw') {
        setActivePage('withdraw');
        return;
      }
      if (hash === '#/history' || hash === '#history') {
        setActivePage('history');
        return;
      }
      if (hash === '#/refer' || hash === '#refer') {
        setActivePage('refer');
        return;
      }
      if (hash === '#/gift' || hash === '#gift') {
        setActivePage('gift');
        return;
      }
      if (hash === '#/coupons' || hash === '#coupons') {
        setActivePage('coupons');
        return;
      }
      if (hash === '#/all-game' || hash === '#all-game') {
        setActivePage('home');
        window.requestAnimationFrame(() => {
          const el = document.getElementById('all-game');
          el?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
        });
      } else if (hash === '#/home' || hash === '#home') {
        setActivePage('home');
      }
    };
    syncFromHash();
    window.addEventListener('hashchange', syncFromHash);
    return () => window.removeEventListener('hashchange', syncFromHash);
  }, [prefersReducedMotion]);

  const handleOpenBrandVerifyModal = () => {
    const cur = auth.currentUser;
    setVerifiedGmail(cur?.emailVerified && cur.email ? cur.email : null);
    setGmailVerifyError(null);
    setCopiedAdminLink(false);
    setBrandVerifyOpen(true);
  };

  const handleVerifyGmail = async () => {
    setGmailVerifyError(null);
    setVerifyingGmail(true);
    try {
      googleProvider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, googleProvider);
      if (!result.user.email || !result.user.emailVerified) {
        setGmailVerifyError(
          lang === 'bn' ? 'ভেরিফায়েড জিমেল পাওয়া যায়নি।' : 'Verified Gmail not found.',
        );
        return;
      }
      setVerifiedGmail(result.user.email);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setGmailVerifyError(
          lang === 'bn' ? 'পপ-আপ বন্ধ করা হয়েছে। আবার চেষ্টা করুন।' : 'Verification popup closed.',
        );
      } else {
        setGmailVerifyError(
          getFriendlyFirebaseError(
            err,
            lang === 'bn' ? 'জিমেল ভেরিফিকেশন ব্যর্থ হয়েছে।' : 'Gmail verification failed.',
          ),
        );
      }
    } finally {
      setVerifyingGmail(false);
    }
  };

  const handleCopyAdminLink = async () => {
    if (!isVerifiedAdminEmail) return;
    try {
      await navigator.clipboard.writeText(adminDirectUrl);
      setCopiedAdminLink(true);
      window.setTimeout(() => setCopiedAdminLink(false), 1800);
    } catch {
      setCopiedAdminLink(false);
    }
  };

  const goPrev = () => {
    setActiveIndex((prev) => (prev - 1 + BANNER_SLIDES.length) % BANNER_SLIDES.length);
  };

  const goNext = () => {
    setActiveIndex((prev) => (prev + 1) % BANNER_SLIDES.length);
  };

  const goToIndex = (idx: number) => {
    setActiveIndex(idx);
  };

  const handleHornError = () => {
    if (hornSrc !== NOTICE_HORN_PROXY_FALLBACK) {
      setHornSrc(NOTICE_HORN_PROXY_FALLBACK);
    }
  };

  const navigateWalletPage = (
    target: WalletPageRoute,
    source?: 'home' | 'profile' | 'deposit' | 'withdraw',
    filterOverride?: HistoryFilter,
  ) => {
    const currentBase =
      activePage === 'profile' ? 'profile' : activePage === 'home' ? 'home' : returnPage;
    if (target === 'deposit' || target === 'withdraw') {
      setReturnPage(source === 'profile' ? 'profile' : currentBase);
    } else if (target === 'history') {
      const resolvedSource =
        source || (activePage === 'deposit' || activePage === 'withdraw' ? activePage : currentBase);
      setHistoryBackPage(resolvedSource);
      setHistoryFilter(
        filterOverride ??
          (resolvedSource === 'withdraw'
            ? 'withdraw'
            : resolvedSource === 'deposit'
              ? 'deposit'
              : 'all'),
      );
    }
    setActivePage(target);
    window.history.replaceState(null, '', `#/${target}`);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSwitchPage = (page: 'home' | 'profile') => {
    setActivePage(page);
    setReturnPage(page);
    window.history.replaceState(null, '', page === 'home' ? '#/home' : '#/profile');
    window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  };

  return (
    <div className="relative min-h-dvh w-full overflow-x-clip touch-pan-y bg-[#FAF8F2] text-[#1A140B]">
      {/* 2D Filigree + Sunlit Silk Champagne Gold 4K Ambient Backdrop */}
      <LuxuryBackdrop2D />

      {/* Compact 3D Blur Frosted White-Gold Header (Home Only): Left Interactive MAX WIN Logo & Right Balance UI + Deposit (+) */}
      {activePage === 'home' && (
        <header className="glass-3d-bar sticky top-0 z-30 w-full border-b border-[#D4AF37]/38 gpu-layer">
          <div
            aria-hidden="true"
            className="h-[2px] w-full bg-gradient-to-r from-[#D4AF37]/35 via-[#F5C542] to-[#D4AF37]/35"
          />
          <div className="mx-auto flex h-15 sm:h-[68px] w-full max-w-[620px] items-center justify-between gap-3 px-3 sm:px-6">
            <button
              type="button"
              onClick={handleOpenBrandVerifyModal}
              aria-label="MAX WIN"
              className="flex items-center min-w-0 rounded-xl py-1 pr-2 transition-transform active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#C59526]"
            >
              {logoFailed ? (
                <span className="font-display text-2xl sm:text-[26px] font-black tracking-wider bg-gradient-to-r from-[#9E6B06] via-[#D4AF37] to-[#8C5B04] bg-clip-text text-transparent whitespace-nowrap">
                  MAX WIN
                </span>
              ) : (
                <img
                  src={logoSrc}
                  alt="MAX WIN"
                  decoding="async"
                  onError={() => {
                    if (logoSrc !== HEADER_NAME_LOGO_PROXY_FALLBACK) {
                      setLogoSrc(HEADER_NAME_LOGO_PROXY_FALLBACK);
                    } else {
                      setLogoFailed(true);
                    }
                  }}
                  className="h-11 sm:h-[52px] w-auto max-w-[205px] sm:max-w-[245px] object-contain object-left drop-shadow-[0_2px_8px_rgba(184,134,11,0.3)] select-none"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => navigateWalletPage('deposit', 'home')}
              aria-label={lang === 'bn' ? 'ব্যালেন্স এবং ডিপোজিট' : 'Balance and Deposit'}
              className="flex h-10 sm:h-11 shrink-0 items-center gap-2 rounded-full border border-[#D4AF37]/60 border-b-[2.5px] border-b-[#B8860B]/50 bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF3DF_100%)] pl-3 pr-1.5 shadow-[0_8px_18px_-4px_rgba(184,134,11,0.22),inset_0_2px_0_rgba(255,255,255,0.98)] transition-transform duration-150 hover:border-[#B8860B] active:translate-y-[1px] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-[#C59526]"
            >
              <IconWallet className="h-4 w-4 text-[#B8860B] shrink-0" />
              <span className="font-mono text-[13px] sm:text-sm font-extrabold text-[#1A140B] tabular-nums whitespace-nowrap">
                ৳{balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              <span className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-full border border-[#B8860B]/50 border-b-[2px] border-b-[#8F6003] bg-[linear-gradient(180deg,#FFF3B5_0%,#F5C33B_50%,#CC8B08_100%)] text-[#261803] shadow-[inset_0_1.5px_1px_rgba(255,255,255,0.9),0_3px_8px_rgba(184,134,11,0.34)]">
                <IconPlus className="h-4 w-4" />
              </span>
            </button>
          </div>
        </header>
      )}

      {/* Main Workspace */}
      <main
        className={`relative z-10 w-full ${
          activePage === 'home' || activePage === 'profile' ? 'pb-[72px]' : ''
        }`}
      >
        {activePage === 'home' ? (
          <>
            {/* Promotional Banner Carousel */}
            <section
              aria-label="Promotional banner"
              className="mx-auto w-full max-w-[620px] px-3 pt-3.5 sm:px-6 sm:pt-5"
            >
              <div className="relative">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -inset-3 rounded-3xl gpu-layer bg-[radial-gradient(ellipse_at_center,rgba(245,197,66,0.28)_0%,rgba(255,255,255,0.65)_48%,transparent_78%)]"
                />

                <div
                  onMouseEnter={() => setPaused(true)}
                  onMouseLeave={() => setPaused(false)}
                  onTouchStart={(e) => {
                    setPaused(true);
                    touchStartX.current = e.touches[0]?.clientX ?? null;
                  }}
                  onTouchEnd={(e) => {
                    const startX = touchStartX.current;
                    const endX = e.changedTouches[0]?.clientX ?? null;
                    if (startX !== null && endX !== null) {
                      const diff = startX - endX;
                      if (diff > 36) goNext();
                      else if (diff < -36) goPrev();
                    }
                    touchStartX.current = null;
                    setPaused(false);
                  }}
                  className="group relative aspect-[2/1] w-full overflow-hidden rounded-[22px] border border-[#D4AF37]/60 border-b-[3.5px] border-b-[#B8860B]/55 bg-[#FFFDF8] shadow-[0_18px_36px_-8px_rgba(120,88,16,0.22),0_4px_12px_rgba(212,175,55,0.16),inset_0_2px_0_rgba(255,255,255,0.96)] [contain:layout_paint]"
                >
                  <div
                    className={`flex h-full w-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${SLIDE_TRACK_CLASSES[activeIndex]}`}
                  >
                    {BANNER_SLIDES.map((slide, idx) => (
                      <div key={slide.id} className="relative h-full w-full shrink-0">
                        {failedSlides[slide.id] ? (
                          <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_50%_40%,rgba(245,197,66,0.28),rgba(255,250,238,0.95)_75%)]">
                            <span className="font-display text-xl font-semibold tracking-wide text-[#A66E04]">
                              {slide.alt}
                            </span>
                          </div>
                        ) : (
                          <img
                            src={fallbackSlides[slide.id] ? slide.url : slide.localUrl}
                            alt={slide.alt}
                            referrerPolicy="no-referrer"
                            loading={idx === 0 ? 'eager' : 'lazy'}
                            decoding="async"
                            onError={() => {
                              if (!fallbackSlides[slide.id]) {
                                setFallbackSlides((prev) => ({ ...prev, [slide.id]: true }));
                              } else {
                                setFailedSlides((prev) => ({ ...prev, [slide.id]: true }));
                              }
                            }}
                            className="block h-full w-full object-cover object-center select-none"
                          />
                        )}
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Previous banner"
                    className="hidden sm:flex absolute left-2.5 top-1/2 z-20 -translate-y-1/2 h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/60 border-b-[2px] border-b-[#B8860B]/50 bg-white/95 text-[#8C5B04] shadow-md opacity-0 transition-opacity duration-150 hover:bg-white group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[#C59526]"
                  >
                    <IconChevronBack className="h-5 w-5" />
                  </button>

                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Next banner"
                    className="hidden sm:flex absolute right-2.5 top-1/2 z-20 -translate-y-1/2 h-9 w-9 items-center justify-center rounded-full border border-[#D4AF37]/60 border-b-[2px] border-b-[#B8860B]/50 bg-white/95 text-[#8C5B04] shadow-md opacity-0 transition-opacity duration-150 hover:bg-white group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-[#C59526]"
                  >
                    <IconChevronForward className="h-5 w-5" />
                  </button>
                </div>
              </div>

              <div className="mt-2.5 flex items-center justify-center gap-1.5">
                {BANNER_SLIDES.map((slide, idx) => (
                  <button
                    key={slide.id}
                    type="button"
                    onClick={() => goToIndex(idx)}
                    aria-label={`Show banner ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-[width,background-color] duration-200 ${
                      idx === activeIndex
                        ? 'w-7 bg-gradient-to-r from-[#F5C542] via-[#D4AF37] to-[#B8860B] shadow-[0_0_10px_rgba(212,175,55,0.5)]'
                        : 'w-2 bg-[#D4AF37]/30 hover:bg-[#D4AF37]/55'
                    }`}
                  />
                ))}
              </div>
            </section>

            {/* Notice Bar System Below Banner */}
            <section
              aria-label={lang === 'bn' ? 'অফিসিয়াল নোটিশ' : 'Official notice'}
              className="mx-auto w-full max-w-[620px] px-3 pt-3.5 sm:px-6 sm:pt-4"
            >
              <div className="notice-marquee-container glass-3d-card relative flex min-h-[54px] items-center gap-2.5 overflow-hidden rounded-[18px] px-3 py-2">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_40%_140%_at_92%_50%,rgba(245,197,66,0.22)_0%,rgba(255,255,255,0.45)_52%,transparent_78%)]"
                />

                <img
                  src={hornSrc}
                  alt={lang === 'bn' ? 'নোটিশ আইকন' : 'Notice'}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  onError={handleHornError}
                  className="relative z-10 h-7 w-7 sm:h-8 sm:w-8 shrink-0 object-contain select-none"
                />

                <button
                  type="button"
                  onClick={() => setNoticeModalOpen(true)}
                  className="relative z-10 flex-1 min-w-0 overflow-hidden text-left py-1 focus-visible:outline-2 focus-visible:outline-[#C59526] rounded-md"
                  aria-label={lang === 'bn' ? 'নোটিশ বিস্তারিত দেখুন' : 'View notice details'}
                >
                  <div className="w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_5%,black_95%,transparent)]">
                    <div className="animate-notice-marquee text-[13px] sm:text-sm font-semibold text-[#2A1F0D] whitespace-nowrap">
                      <span className="pr-10">{marqueeText}</span>
                      <span aria-hidden="true" className="pr-10">
                        {marqueeText}
                      </span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setNoticeModalOpen(true)}
                  className="relative z-10 shrink-0 rounded-full glass-3d-btn px-4 py-1.5 sm:px-5 sm:py-2 text-xs sm:text-[13px] font-extrabold tracking-wide text-[#261803] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#C59526]"
                >
                  {lang === 'bn' ? 'বিস্তারিত' : 'Details'}
                </button>
              </div>
            </section>

            {/* ALL GAME 2D 4K Boxes + Rankings Section */}
            <GameGrid
              lang={lang}
              balance={balance}
              authToken={authToken}
              gameControls={gameControls}
              onOpenDeposit={() => navigateWalletPage('deposit', 'home')}
              onRoundCompleted={(nextBalance, _round, nextHistory, updatedUser) => {
                setBalance(nextBalance);
                setGameHistory(nextHistory);
                void fetchWallet(false);
                if (updatedUser && onUserUpdate) {
                  onUserUpdate(updatedUser);
                }
              }}
            />
            <WinningInfoSection />
            <RankingsSection />
          </>
        ) : activePage === 'profile' ? (
          <ProfileView
            lang={lang}
            user={user}
            balance={balance}
            deposits={deposits}
            withdrawals={withdrawals}
            gameHistory={gameHistory}
            giftRedemptions={giftRedemptions}
            balanceLedger={balanceLedger}
            notifications={userNotifications}
            authToken={authToken}
            refreshingWallet={refreshingWallet}
            onRefreshWallet={() => void fetchWallet(true)}
            onRefreshNotifications={() => void syncNotifications()}
            onOpenWallet={(target) => navigateWalletPage(target, 'profile')}
            onOpenGift={(prefillCode) => {
              setGiftPrefillCode(prefillCode || '');
              navigateWalletPage('gift', 'profile');
            }}
            onGoHome={() => handleSwitchPage('home')}
            onOpenSupport={(type) => setSupportModalType(type)}
            onToggleLanguage={onToggleLanguage}
            onUserUpdate={(updatedUser) => {
              setBalance(updatedUser.balance);
              if (typeof updatedUser.wagerRequired === 'number') {
                setWagerRequired(updatedUser.wagerRequired);
              }
              void fetchWallet(false);
              onUserUpdate?.(updatedUser);
            }}
            onLogout={onLogout}
          />
        ) : activePage === 'deposit' ? (
          <DepositPage
            lang={lang}
            balance={balance}
            wagerRequired={wagerRequired}
            user={user}
            authToken={authToken}
            withdrawals={withdrawals}
            refreshingWallet={refreshingWallet}
            onRefreshWallet={() => void fetchWallet(true)}
            onBack={() => handleSwitchPage(returnPage)}
            onGoWithdraw={() => navigateWalletPage('withdraw', returnPage)}
            onOpenHistory={() => navigateWalletPage('history', 'deposit', 'deposit')}
            onOpenSupport={() => setSupportModalType('support')}
            onBalanceUpdated={(nextBalance, nextDeposits, nextWithdrawals, updatedUser) => {
              setBalance(nextBalance);
              setDeposits(nextDeposits);
              setWithdrawals(nextWithdrawals);
              if (typeof updatedUser?.wagerRequired === 'number') {
                setWagerRequired(updatedUser.wagerRequired);
              }
              if (updatedUser?.savedAccounts) {
                setSavedAccounts(updatedUser.savedAccounts);
              }
              if (updatedUser && onUserUpdate) {
                onUserUpdate(updatedUser);
              }
            }}
          />
        ) : activePage === 'withdraw' ? (
          <WithdrawPage
            lang={lang}
            balance={balance}
            wagerRequired={wagerRequired}
            user={user}
            authToken={authToken}
            deposits={deposits}
            withdrawals={withdrawals}
            savedAccounts={savedAccounts}
            refreshingWallet={refreshingWallet}
            onRefreshWallet={() => void fetchWallet(true)}
            onBack={() => handleSwitchPage(returnPage)}
            onOpenHistory={() => navigateWalletPage('history', 'withdraw', 'withdraw')}
            onOpenSupport={() => setSupportModalType('support')}
            onBalanceUpdated={(nextBalance, nextDeposits, nextWithdrawals, updatedUser) => {
              setBalance(nextBalance);
              setDeposits(nextDeposits);
              setWithdrawals(nextWithdrawals);
              if (typeof updatedUser?.wagerRequired === 'number') {
                setWagerRequired(updatedUser.wagerRequired);
              }
              if (updatedUser?.savedAccounts) {
                setSavedAccounts(updatedUser.savedAccounts);
              }
              if (updatedUser && onUserUpdate) {
                onUserUpdate(updatedUser);
              }
            }}
            onSavedAccountsUpdated={(nextAccounts, updatedUser) => {
              setSavedAccounts(nextAccounts);
              if (updatedUser && onUserUpdate) {
                onUserUpdate(updatedUser);
              }
            }}
          />
        ) : activePage === 'refer' ? (
          <ReferPage
            lang={lang}
            user={user}
            authToken={authToken}
            onBack={() => handleSwitchPage('profile')}
            onOpenSupport={() => setSupportModalType('support')}
            onUserUpdate={onUserUpdate}
            onBalanceUpdated={(nextBalance, updatedUser) => {
              setBalance(nextBalance);
              if (updatedUser && onUserUpdate) {
                onUserUpdate(updatedUser);
              }
            }}
          />
        ) : activePage === 'gift' ? (
          <GiftPage
            lang={lang}
            authToken={authToken}
            userId={user?.id}
            giftRedemptions={giftRedemptions}
            initialCode={giftPrefillCode}
            onBack={() => {
              setGiftPrefillCode('');
              handleSwitchPage('profile');
            }}
            onRedeemed={(nextBalance, nextRecords, updatedUser) => {
              setBalance(nextBalance);
              setGiftRedemptions(nextRecords);
              void fetchWallet(false);
              if (updatedUser && onUserUpdate) {
                onUserUpdate(updatedUser);
              }
            }}
          />
        ) : activePage === 'coupons' ? (
          <CouponsPage
            lang={lang}
            onBack={() => handleSwitchPage('profile')}
          />
        ) : (
          <WalletHistoryPage
            initialFilter={historyFilter}
            user={user}
            authToken={authToken}
            deposits={deposits}
            withdrawals={withdrawals}
            balanceLedger={balanceLedger}
            onDepositsUpdated={(nextBalance, nextDeposits, nextWithdrawals, updatedUser) => {
              setBalance(nextBalance);
              setDeposits(nextDeposits);
              setWithdrawals(nextWithdrawals);
              void fetchWallet(false);
              if (updatedUser && onUserUpdate) {
                onUserUpdate(updatedUser);
              }
            }}
            onBack={() => {
              if (historyBackPage === 'deposit' || historyBackPage === 'withdraw') {
                setActivePage(historyBackPage);
                window.history.replaceState(null, '', `#/${historyBackPage}`);
              } else {
                handleSwitchPage(historyBackPage);
              }
            }}
          />
        )}
      </main>

      {/* Fixed 3D Frosted White-Gold Bottom Navigation Bar */}
      {(activePage === 'home' || activePage === 'profile') && (
        <nav
          aria-label={lang === 'bn' ? 'প্রধান নেভিগেশন' : 'Primary navigation'}
          className="glass-3d-bar fixed bottom-0 left-0 right-0 z-30 border-t border-[#D4AF37]/38 gpu-layer"
        >
          <div className="mx-auto grid h-14 sm:h-15 w-full max-w-[620px] grid-cols-2 items-center px-4">
            <button
              type="button"
              onClick={() => handleSwitchPage('home')}
              aria-current={activePage === 'home' ? 'page' : undefined}
              className={`relative flex h-full w-full flex-col items-center justify-center gap-0.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#C59526] ${
                activePage === 'home' ? 'text-[#A66E04]' : 'text-[#7A6748] hover:text-[#1A140B]'
              }`}
            >
              {activePage === 'home' && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[3px] w-12 rounded-b-full bg-gradient-to-r from-[#F5C542] via-[#D4AF37] to-[#B8860B]"
                />
              )}
              <IconHome
                className={`h-[21px] w-[21px] ${activePage === 'home' ? 'text-[#B8860B]' : ''}`}
                filled={activePage === 'home'}
              />
              <span className="text-[10.5px] font-bold tracking-wider whitespace-nowrap">
                HOME
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchPage('profile')}
              aria-current={activePage === 'profile' ? 'page' : undefined}
              className={`relative flex h-full w-full flex-col items-center justify-center gap-0.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#C59526] ${
                activePage === 'profile' ? 'text-[#A66E04]' : 'text-[#7A6748] hover:text-[#1A140B]'
              }`}
            >
              {activePage === 'profile' && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 h-[3px] w-12 rounded-b-full bg-gradient-to-r from-[#F5C542] via-[#D4AF37] to-[#B8860B]"
                />
              )}
              <IconProfile
                className={`h-[21px] w-[21px] ${activePage === 'profile' ? 'text-[#B8860B]' : ''}`}
                filled={activePage === 'profile'}
              />
              <span className="text-[10.5px] font-bold tracking-wider whitespace-nowrap">
                PROFILE
              </span>
            </button>
          </div>
        </nav>
      )}

      {/* Header Logo Tap -> Gmail Verification Gate Modal */}
      <AnimatePresence>
        {brandVerifyOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A140B]/40 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="gmail-gate-title"
            onClick={() => setBrandVerifyOpen(false)}
          >
            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[400px] overflow-hidden rounded-[24px] border border-[#D4AF37]/55 bg-[#FFFDF8] p-5 shadow-[0_24px_70px_rgba(120,88,16,0.28),inset_0_1.5px_0_rgba(255,255,255,0.98)]"
            >
              <div className="flex items-center justify-between border-b border-[#D4AF37]/25 pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[linear-gradient(135deg,#FFF3B5,#F5C33B)] text-[#8C5B04]">
                    <MailCheck className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 id="gmail-gate-title" className="font-display text-base font-extrabold text-[#1A140B]">
                      {lang === 'bn' ? 'জিমেল ভেরিফিকেশন' : 'Gmail Verification'}
                    </h2>
                    <p className="text-[11px] text-[#7A6748]">MAX WIN Account Verification</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBrandVerifyOpen(false)}
                  aria-label="Close"
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[#7A6748] hover:bg-[#FAF5E8]"
                >
                  <IconClose className="h-4.5 w-4.5" />
                </button>
              </div>

              <div className="mt-4 space-y-3.5">
                {verifiedGmail ? (
                  <div className="rounded-2xl border border-emerald-500/35 bg-emerald-50/90 p-3.5">
                    <div className="flex items-center gap-2 text-emerald-700">
                      <CheckCircle2 className="h-4.5 w-4.5 shrink-0" />
                      <span className="text-xs font-extrabold uppercase tracking-wide">
                        {lang === 'bn' ? 'জিমেল ভেরিফায়েড সম্পন্ন' : 'Gmail Verified'}
                      </span>
                    </div>
                    <p className="mt-1.5 font-mono text-xs font-bold text-[#1A140B] break-all">
                      {verifiedGmail}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed text-[#5C4B32]">
                    {lang === 'bn'
                      ? 'আপনার জিমেল অ্যাকাউন্ট যাচাই করতে নিচের বাটনে ক্লিক করে গুগল দিয়ে ভেরিফাই করুন।'
                      : 'Sign in with Google below to verify your Gmail address.'}
                  </p>
                )}

                {gmailVerifyError && (
                  <p className="rounded-xl border border-rose-500/35 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                    {gmailVerifyError}
                  </p>
                )}

                {/* ONLY mdpc651@gmail.com receives Admin Panel Access & Separate Tab Link */}
                {isVerifiedAdminEmail && (
                  <div className="space-y-3 rounded-2xl border border-[#D4AF37]/60 bg-[linear-gradient(155deg,#FFF9E6_0%,#FBE8AA_100%)] p-4 shadow-sm">
                    <div className="flex items-center gap-2 text-[#8C5B04]">
                      <ShieldCheck className="h-4.5 w-4.5 shrink-0" />
                      <span className="text-xs font-extrabold uppercase tracking-wide">
                        Admin Verified
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setBrandVerifyOpen(false);
                        window.location.hash = '#/admin';
                      }}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-full glass-3d-btn text-xs sm:text-sm font-extrabold text-[#261803]"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      <span>{lang === 'bn' ? 'এডমিন প্যানেল খুলুন' : 'Open Admin Panel'}</span>
                    </button>

                    <div className="space-y-1.5 rounded-xl border border-[#D4AF37]/40 bg-white/85 p-2.5">
                      <p className="text-[10.5px] font-bold text-[#7A6748]">
                        {lang === 'bn' ? 'আলাদা ট্যাবের এডমিন লিংক:' : 'Separate Admin Panel Link:'}
                      </p>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 truncate font-mono text-[11px] font-semibold text-[#1A140B]">
                          {adminDirectUrl}
                        </code>
                        <button
                          type="button"
                          onClick={() => void handleCopyAdminLink()}
                          className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-[#FAF3DF] px-2.5 text-[11px] font-bold text-[#8C5B04] hover:bg-[#F5E5B8]"
                        >
                          <IconCopy className="h-3.5 w-3.5" />
                          <span>{copiedAdminLink ? 'Copied!' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>

                    <a
                      href="#/admin"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-full border border-[#B8860B]/60 bg-white text-xs font-extrabold text-[#8C5B04] shadow-xs hover:bg-[#FFFDF5]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>{lang === 'bn' ? 'আলাদা ট্যাবে ওপেন করুন' : 'Open in New Tab'}</span>
                    </a>
                  </div>
                )}

                <button
                  type="button"
                  disabled={verifyingGmail}
                  onClick={() => void handleVerifyGmail()}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[#D4AF37]/55 bg-white text-xs sm:text-sm font-bold text-[#1A140B] shadow-xs hover:bg-[#FAF5E8] disabled:opacity-60"
                >
                  {verifyingGmail && <IconSpinner className="h-4 w-4 text-[#8C5B04]" />}
                  <span>
                    {verifiedGmail
                      ? lang === 'bn'
                        ? 'অন্য জিমেল দিয়ে ভেরিফাই করুন'
                        : 'Verify Another Gmail'
                      : lang === 'bn'
                        ? 'গুগল জিমেল ভেরিফাই করুন'
                        : 'Verify with Gmail'}
                  </span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Notice Details Modal */}
      <AnimatePresence>
        {noticeModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A140B]/35 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="notice-modal-title"
            onClick={() => setNoticeModalOpen(false)}
          >
            <motion.div
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-[440px] overflow-hidden rounded-[24px] border border-[#D4AF37]/48 bg-[#FFFDF8]/92 backdrop-blur-2xl p-5 sm:p-6 shadow-[0_24px_70px_rgba(120,88,16,0.22),inset_0_1.5px_0_rgba(255,255,255,0.96)] will-change-[transform,opacity] gpu-layer"
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_36%_at_50%_0%,rgba(245,197,66,0.2)_0%,rgba(255,255,255,0.45)_52%,transparent_76%)]"
              />

              <div className="relative flex items-center justify-between gap-3 border-b border-[#D4AF37]/24 pb-4">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={hornSrc}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    decoding="async"
                    onError={handleHornError}
                    className="h-8 w-8 shrink-0 object-contain"
                  />
                  <h2
                    id="notice-modal-title"
                    className="font-display text-lg font-bold text-[#1A140B] truncate"
                  >
                    {lang === 'bn' ? 'অফিসিয়াল ঘোষণা ও নোটিশ' : 'Official Notices'}
                  </h2>
                </div>

                <button
                  type="button"
                  onClick={() => setNoticeModalOpen(false)}
                  aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#7A6748] transition-colors duration-150 hover:bg-[#FAF5E8] hover:text-[#1A140B] focus-visible:outline-2 focus-visible:outline-[#C59526]"
                >
                  <IconClose className="h-5 w-5" />
                </button>
              </div>

              <div className="relative mt-4 max-h-[58vh] space-y-4 overflow-y-auto pr-1">
                {noticeList.map((item, idx) => (
                  <article
                    key={item.id}
                    className={idx !== noticeList.length - 1 ? 'border-b border-[#D4AF37]/20 pb-4' : ''}
                  >
                    <p className="text-[11px] font-bold tracking-wide text-[#A66E04]">
                      {item.tag}
                    </p>
                    <h3 className="mt-1 text-sm sm:text-[15px] font-bold text-[#1A140B]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs sm:text-[13px] leading-relaxed text-[#5C4B32]">
                      {item.body}
                    </p>
                  </article>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setNoticeModalOpen(false)}
                className="relative mt-5 flex h-11 w-full items-center justify-center rounded-full bg-[linear-gradient(180deg,#FFF1A8_0%,#F5C33B_50%,#CC8B08_100%)] text-sm font-extrabold text-[#261803] shadow-[inset_0_2px_4px_rgba(255,255,255,0.85),0_6px_18px_rgba(184,134,11,0.34)] transition-transform duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#C59526] gpu-layer"
              >
                {lang === 'bn' ? 'ঠিক আছে' : 'Got it'}
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Support / Privacy Modal */}
      <SupportModal
        lang={lang}
        openType={supportModalType}
        userUid={user?.uid}
        onClose={() => setSupportModalType(null)}
      />

      {/* Centered Wide Rounded Balance Refresh Success Box */}
      <AnimatePresence>
        {refreshToastVisible && (
          <motion.div
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed inset-0 z-[95] flex items-center justify-center px-4"
          >
            <div className="min-w-[230px] sm:min-w-[270px] rounded-2xl border border-[#D4AF37]/55 bg-white/96 px-8 py-3.5 text-center shadow-[0_18px_48px_rgba(120,88,16,0.22),inset_0_1.5px_0_rgba(255,255,255,0.98)]">
              <span className="text-sm sm:text-[15px] font-bold tracking-wide text-[#1A140B]">
                refresh success
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
