import { useEffect, useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [isIOS, setIsIOS] = useState<boolean>(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export default function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState<boolean>(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={
          compact
            ? 'flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/50 bg-[linear-gradient(135deg,#FFFDF7_0%,#F6E39C_100%)] px-3 py-1.5 text-xs font-extrabold text-[#1A140B] shadow-sm transition active:scale-95'
            : 'flex w-full items-center justify-center gap-2 rounded-2xl border border-[#D4AF37]/60 bg-[linear-gradient(135deg,#FFF8DE_0%,#F5C542_100%)] px-4 py-3 text-sm font-extrabold text-[#1A140B] shadow-[0_8px_20px_rgba(184,134,11,0.22)] transition active:scale-[0.98]'
        }
      >
        <Download className="h-4 w-4 text-[#8C5B04]" />
        <span>অ্যাপ ইনস্টল করুন (PWA)</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            compact
              ? 'flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/45 bg-white px-3 py-1.5 text-xs font-bold text-[#8C5B04] shadow-xs transition active:scale-95'
              : 'flex w-full items-center justify-center gap-2 rounded-2xl border border-[#D4AF37]/55 bg-white px-4 py-3 text-sm font-bold text-[#8C5B04] shadow-sm transition active:scale-[0.98]'
          }
        >
          <Smartphone className="h-4 w-4" />
          <span>iPhone / iPad এ ইনস্টল করুন</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="w-full max-w-sm rounded-3xl border border-[#D4AF37]/45 bg-[#FFFDF8] p-5 shadow-2xl">
              <div className="flex items-center justify-between border-b border-[#D4AF37]/20 pb-3">
                <h3 className="text-base font-extrabold text-[#1A140B]">হোম স্ক্রিনে ইনস্টল</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="rounded-full p-1 text-[#7D6C4A] hover:bg-[#FAF5E8]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 space-y-2.5 text-sm text-[#4A3C22]">
                <p className="flex items-center gap-2">
                  <Share className="h-4 w-4 shrink-0 text-[#B8860B]" />
                  <span>১. Safari-এর নিচে Share বাটনে ট্যাপ করুন।</span>
                </p>
                <p>২. নিচে স্ক্রল করে &ldquo;Add to Home Screen&rdquo; নির্বাচন করুন।</p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[linear-gradient(135deg,#F5C542_0%,#D4AF37_100%)] py-2.5 text-sm font-extrabold text-[#1A140B]"
              >
                বুঝেছি
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
