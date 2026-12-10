import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import AdminPanel from './components/AdminPanel';
import AuthForm, { type AuthTab } from './components/AuthForm';
import Dashboard from './components/Dashboard';
import { TELEGRAM_SUPPORT_URL } from './components/FloatingSupportWidget';
import LuxuryBackdrop2D from './components/LuxuryBackdrop2D';
import MaxWinArtwork from './components/MaxWinArtwork';
import { OfflineIndicator } from './components/OfflineIndicator';
import { IconChevronBack, IconFlag, IconHeadset } from './components/PremiumIcons';
import SupportModal, { type ModalType } from './components/SupportModal';
import { auth } from './firebase';
import { TRANSLATIONS, type Language } from './i18n/translations';
import {
  isPhoneSessionToken,
  loadMergedSitePublicConfig,
  logoutPhoneSession,
  probePhoneSession,
} from './services/appApi';
import { ensureUserProfile, getFriendlyFirebaseError } from './services/firestoreService';
import type { AuthResponse, PublicUser } from './types/auth';
import { buildProxiedImageUrl } from './utils/safeFetch';

const LAUNCH_SPLASH_LOCAL = '/assets/aistudio/1796812238222_9866e963.jpg';
const LAUNCH_SPLASH_REMOTE = buildProxiedImageUrl('https://i.postimg.cc/sDDTktf3/1796812238222.jpg');

function parseRouteFromLocation(): { tab: AuthTab; inviteCode: string; isAdmin: boolean } {
  if (typeof window === 'undefined') {
    return { tab: 'register', inviteCode: '', isAdmin: false };
  }

  const hash = window.location.hash || '';
  const search = window.location.search || '';
  const pathname = window.location.pathname || '';

  let hashRoute = '';
  let hashQuery = '';
  if (hash.startsWith('#')) {
    const clean = hash.slice(1);
    const qIdx = clean.indexOf('?');
    if (qIdx !== -1) {
      hashRoute = clean.slice(0, qIdx).toLowerCase();
      hashQuery = clean.slice(qIdx + 1);
    } else {
      hashRoute = clean.toLowerCase();
    }
  }

  const hashParams = new URLSearchParams(hashQuery);
  const searchParams = new URLSearchParams(search);
  const codeFromUrl =
    hashParams.get('invitationCode') ||
    hashParams.get('inviteCode') ||
    searchParams.get('invitationCode') ||
    searchParams.get('inviteCode');

  const isAdmin =
    hashRoute === '/admin' ||
    hashRoute === 'admin' ||
    pathname.toLowerCase() === '/admin' ||
    searchParams.get('admin') === '1';

  const isLoginRoute = hashRoute === '/login' || hashRoute === 'login';
  const tab: AuthTab = isLoginRoute ? 'login' : 'register';
  const inviteCode = codeFromUrl !== null ? codeFromUrl : '';

  return { tab, inviteCode, isAdmin };
}

export default function App() {
  const initialRoute = useMemo(() => parseRouteFromLocation(), []);

  const [showLaunchSplash, setShowLaunchSplash] = useState<boolean>(() => !initialRoute.isAdmin);
  const [splashSrc, setSplashSrc] = useState<string>(LAUNCH_SPLASH_LOCAL);

  const [lang, setLang] = useState<Language>(() => {
    if (typeof window === 'undefined') return 'bn';
    const saved = window.localStorage.getItem('maxwin_lang');
    return saved === 'en' ? 'en' : 'bn';
  });
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(initialRoute.isAdmin);
  const [activeTab, setActiveTab] = useState<AuthTab>(initialRoute.tab);
  const [initialInviteCode, setInitialInviteCode] = useState<string>(initialRoute.inviteCode);
  const [rememberedCountryCode, setRememberedCountryCode] = useState<string>('+880');
  const [rememberedPhone, setRememberedPhone] = useState<string>('');
  const [telegramUrl, setTelegramUrl] = useState<string>(TELEGRAM_SUPPORT_URL);

  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<PublicUser | null>(null);
  const [restoringSession, setRestoringSession] = useState<boolean>(true);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [modalType, setModalType] = useState<ModalType>(null);

  // Prevents Firebase Gmail verification popups inside Dashboard from overwriting active Phone logins
  const authModeRef = useRef<'phone' | 'firebase' | null>(null);
  const phoneProbeSettledRef = useRef<boolean>(false);
  const firebaseSettledRef = useRef<boolean>(false);

  const pendingProfileMetaRef = useRef<{
    inviteCode?: string;
    countryCode?: string;
    phoneNumber?: string;
  }>({
    inviteCode: initialRoute.inviteCode || undefined,
  });

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    if (!showLaunchSplash) return;
    const timer = window.setTimeout(() => {
      setShowLaunchSplash(false);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [showLaunchSplash]);

  useEffect(() => {
    let cancelled = false;
    void loadMergedSitePublicConfig().then((cfg) => {
      if (!cancelled && cfg.telegramUrl) {
        setTelegramUrl(cfg.telegramUrl);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let mounted = true;

    const finishRestoreIfReady = () => {
      if (!mounted) return;
      if (phoneProbeSettledRef.current && firebaseSettledRef.current) {
        setRestoringSession(false);
      }
    };

    void probePhoneSession().then((phoneUser) => {
      if (!mounted) return;
      phoneProbeSettledRef.current = true;
      if (phoneUser && authModeRef.current !== 'firebase') {
        authModeRef.current = 'phone';
        setAuthToken('phone_cookie_session');
        setCurrentUser(phoneUser);
        setSessionError(null);
        setRestoringSession(false);
        return;
      }
      finishRestoreIfReady();
    });

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!mounted) return;

      // Never clobber an active Phone+Password session (e.g. during Header Gmail Admin Verification)
      if (authModeRef.current === 'phone') {
        firebaseSettledRef.current = true;
        setRestoringSession(false);
        return;
      }

      if (!firebaseUser || !firebaseUser.emailVerified) {
        if (authModeRef.current === 'firebase') {
          authModeRef.current = null;
          setAuthToken(null);
          setCurrentUser(null);
        }
        firebaseSettledRef.current = true;
        finishRestoreIfReady();
        return;
      }

      authModeRef.current = 'firebase';
      setAuthToken(firebaseUser.uid);
      try {
        const profile = await ensureUserProfile(firebaseUser, pendingProfileMetaRef.current);
        if (!mounted || authModeRef.current !== 'firebase') return;
        setCurrentUser(profile);
        setSessionError(null);
      } catch (err) {
        if (!mounted || authModeRef.current !== 'firebase') return;
        setSessionError(
          getFriendlyFirebaseError(err, 'Unable to load your member profile. Please try again.'),
        );
      } finally {
        firebaseSettledRef.current = true;
        if (mounted) {
          setRestoringSession(false);
        }
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const next = parseRouteFromLocation();
      setIsAdminRoute(next.isAdmin);
      setActiveTab(next.tab);
      setInitialInviteCode(next.inviteCode);
      if (next.inviteCode) {
        pendingProfileMetaRef.current = {
          ...pendingProfileMetaRef.current,
          inviteCode: next.inviteCode,
        };
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleExitAdmin = useCallback(() => {
    setIsAdminRoute(false);
    window.history.replaceState(null, '', currentUser ? '#/home' : '#/login');
  }, [currentUser]);

  const handleTabChange = useCallback(
    (nextTab: AuthTab) => {
      setActiveTab(nextTab);
      const nextHash =
        nextTab === 'register'
          ? initialInviteCode
            ? `#/register?invitationCode=${encodeURIComponent(initialInviteCode)}`
            : '#/register'
          : '#/login';
      window.history.replaceState(null, '', nextHash);
    },
    [initialInviteCode],
  );

  const handleRememberPreference = useCallback(
    (remember: boolean, countryCode: string, phone: string) => {
      pendingProfileMetaRef.current = {
        ...pendingProfileMetaRef.current,
        countryCode,
        phoneNumber: phone,
      };
      if (remember) {
        setRememberedCountryCode(countryCode);
        setRememberedPhone(phone);
      } else {
        setRememberedPhone('');
      }
    },
    [],
  );

  const handlePendingInviteChange = useCallback((code: string) => {
    pendingProfileMetaRef.current = {
      ...pendingProfileMetaRef.current,
      inviteCode: code || undefined,
    };
  }, []);

  const handleAuthSuccess = useCallback((data: AuthResponse) => {
    authModeRef.current = isPhoneSessionToken(data.token) ? 'phone' : 'firebase';
    setAuthToken(data.token);
    setCurrentUser(data.user);
    setRestoringSession(false);
    setSessionError(null);
  }, []);

  const toggleLanguage = () => {
    setLang((prev) => {
      const next = prev === 'bn' ? 'en' : 'bn';
      window.localStorage.setItem('maxwin_lang', next);
      return next;
    });
  };

  const handleLogout = useCallback(async () => {
    const activeToken = authToken;
    authModeRef.current = null;
    try {
      if (isPhoneSessionToken(activeToken)) {
        await logoutPhoneSession(activeToken);
      }
    } catch {
      // Proceed
    }
    try {
      await signOut(auth);
    } catch {
      // Proceed with local cleanup
    }
    setAuthToken(null);
    setCurrentUser(null);
    setActiveTab('login');
    window.history.replaceState(null, '', '#/login');
  }, [authToken]);

  if (isAdminRoute) {
    return (
      <>
        <AdminPanel onExitAdmin={handleExitAdmin} />
        <OfflineIndicator />
      </>
    );
  }

  const launchSplashOverlay = (
    <AnimatePresence>
      {showLaunchSplash && (
        <motion.div
          key="launch-splash"
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35 }}
          className="fixed inset-0 z-[100] h-dvh w-screen overflow-hidden bg-[#F7F1E1]"
          aria-label="MAX WIN"
        >
          <img
            src={splashSrc}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="hidden md:block absolute inset-0 h-full w-full scale-110 object-cover opacity-55 blur-2xl select-none"
          />
          <img
            src={splashSrc}
            alt="MAX WIN"
            referrerPolicy="no-referrer"
            loading="eager"
            decoding="sync"
            onError={() => {
              if (splashSrc !== LAUNCH_SPLASH_REMOTE) {
                setSplashSrc(LAUNCH_SPLASH_REMOTE);
              }
            }}
            className="relative z-10 h-full w-full object-cover object-center md:object-contain select-none"
          />
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (restoringSession) {
    return (
      <>
        {launchSplashOverlay}
        <OfflineIndicator />
        <div className="relative flex min-h-dvh w-full items-center justify-center bg-[#FAF8F2] text-[#1A140B]">
          <LuxuryBackdrop2D />
          <div className="glass-3d-card relative z-10 flex flex-col items-center gap-3 rounded-2xl px-8 py-6">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#D4AF37]/30 border-t-[#B8860B]" />
            <span className="font-display text-sm font-extrabold tracking-widest text-[#A66E04]">
              MAX WIN
            </span>
          </div>
        </div>
      </>
    );
  }

  if (currentUser) {
    return (
      <>
        {launchSplashOverlay}
        <OfflineIndicator />
        <Dashboard
          lang={lang}
          authToken={authToken}
          user={currentUser}
          onUserUpdate={setCurrentUser}
          onToggleLanguage={toggleLanguage}
          onLogout={handleLogout}
        />
      </>
    );
  }

  return (
    <>
      {launchSplashOverlay}
      <OfflineIndicator />
      <div className="relative flex min-h-dvh w-full items-center justify-center overflow-x-hidden bg-[#FAF8F2] sm:py-6 sm:px-4">
        <LuxuryBackdrop2D />

        <main className="relative z-10 flex min-h-dvh w-full flex-col bg-[linear-gradient(170deg,#FFFFFF_0%,#FDF9EE_100%)] sm:min-h-0 sm:max-w-[420px] sm:overflow-hidden sm:rounded-[28px] sm:border sm:border-[#D4AF37]/50 sm:border-b-[3.5px] sm:border-b-[#B8860B]/45 sm:shadow-[0_24px_70px_rgba(120,88,16,0.18),inset_0_2px_0_rgba(255,255,255,0.98)]">
          {/* Top Bar with Sculpted 3D White-Gold Buttons */}
          <header className="absolute top-0 left-0 right-0 z-20 flex h-14 items-center justify-between px-3">
            <button
              type="button"
              onClick={() => handleTabChange(activeTab === 'register' ? 'login' : 'register')}
              aria-label={activeTab === 'register' ? t.goToLoginBtn : t.goToRegisterBtn}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D4AF37]/55 border-b-[2.5px] border-b-[#B8860B]/48 bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF3DF_100%)] text-[#8C5B04] shadow-[0_6px_14px_rgba(120,88,16,0.14),inset_0_1.5px_0_rgba(255,255,255,0.98)] transition-transform active:translate-y-[1px] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#C59526]"
            >
              <IconChevronBack className="h-6 w-6" />
            </button>

            <div className="flex items-center gap-1.5">
              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={t.supportTitle}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-[#D4AF37]/55 border-b-[2.5px] border-b-[#B8860B]/48 bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF3DF_100%)] text-[#8C5B04] shadow-[0_6px_14px_rgba(120,88,16,0.14),inset_0_1.5px_0_rgba(255,255,255,0.98)] transition-transform active:translate-y-[1px] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#C59526]"
              >
                <IconHeadset className="h-[22px] w-[22px]" />
              </a>

              <button
                type="button"
                onClick={toggleLanguage}
                aria-label="Toggle language"
                className="flex h-10 items-center gap-2 rounded-full border border-[#D4AF37]/55 border-b-[2.5px] border-b-[#B8860B]/48 bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF3DF_100%)] px-2.5 text-[15px] font-semibold text-[#1A140B] shadow-[0_6px_14px_rgba(120,88,16,0.14),inset_0_1.5px_0_rgba(255,255,255,0.98)] transition-transform active:translate-y-[1px] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#C59526] whitespace-nowrap shrink-0"
              >
                <IconFlag lang={lang} />
                <span>{lang === 'bn' ? 'BN' : 'EN'}</span>
              </button>
            </div>
          </header>

          {/* Hero MAX WIN Artwork */}
          <MaxWinArtwork className="h-[275px] sm:h-[268px] shrink-0" />

          {/* Auth Form Body */}
          <div className="relative z-10 -mt-8 flex-1 px-4 pb-9">
            {sessionError && (
              <p className="mb-3 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-center text-xs font-semibold text-rose-700">
                {sessionError}
              </p>
            )}
            <AuthForm
              lang={lang}
              activeTab={activeTab}
              onTabChange={handleTabChange}
              initialInviteCode={initialInviteCode}
              rememberedCountryCode={rememberedCountryCode}
              rememberedPhone={rememberedPhone}
              telegramUrl={telegramUrl}
              onRememberPreference={handleRememberPreference}
              onInviteCodeChange={handlePendingInviteChange}
              onAuthSuccess={handleAuthSuccess}
              onOpenModal={setModalType}
            />
          </div>
        </main>

        <SupportModal lang={lang} openType={modalType} onClose={() => setModalType(null)} />
      </div>
    </>
  );
}
