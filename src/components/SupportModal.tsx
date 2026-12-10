import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { TRANSLATIONS, type Language } from '../i18n/translations';
import { loadMergedSitePublicConfig } from '../services/appApi';
import { TELEGRAM_SUPPORT_URL } from './FloatingSupportWidget';
import { IconClose, IconHeadset, IconShieldCode } from './PremiumIcons';

export type ModalType = 'privacy' | 'forgot' | 'support' | null;

interface SupportModalProps {
  lang: Language;
  openType: ModalType;
  userUid?: string;
  onClose: () => void;
}

export default function SupportModal({ lang, openType, onClose }: SupportModalProps) {
  const [telegramUrl, setTelegramUrl] = useState(TELEGRAM_SUPPORT_URL);

  useEffect(() => {
    if (!openType || openType === 'privacy') return;
    let cancelled = false;
    void (async () => {
      try {
        const config = await loadMergedSitePublicConfig();
        if (!cancelled && config.telegramUrl) {
          setTelegramUrl(config.telegramUrl);
        }
      } catch {
        // Keep fallback URL
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [openType]);

  if (!openType) return null;

  const t = TRANSLATIONS[lang];
  const isPrivacy = openType === 'privacy';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A140B]/35 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-heading"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md rounded-2xl border border-[#D4AF37]/45 bg-[#FFFDF8]/92 backdrop-blur-2xl p-6 shadow-[0_24px_64px_rgba(120,88,16,0.22),inset_0_1.5px_0_rgba(255,255,255,0.96)]"
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#D4AF37]/45 bg-[#FEF7E0] text-[#B8860B]">
              {isPrivacy ? (
                <IconShieldCode className="h-5 w-5" />
              ) : (
                <IconHeadset className="h-5 w-5" />
              )}
            </div>
            <div>
              <h2 id="modal-heading" className="font-display text-lg font-bold text-[#1A140B]">
                {isPrivacy
                  ? t.privacyTitle
                  : lang === 'bn'
                    ? 'অফিশিয়াল টেলিগ্রাম সাপোর্ট'
                    : 'Official Telegram Support'}
              </h2>
              <p className="text-xs text-[#64543B]">
                {isPrivacy ? t.privacySubtitle : t.supportSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#D4AF37]/25 bg-white/80 text-[#7A6748] transition-colors hover:bg-[#FAF5E8] hover:text-[#1A140B]"
          >
            <IconClose className="h-4 w-4" />
          </button>
        </div>

        {isPrivacy ? (
          <div className="space-y-3 text-sm leading-relaxed text-[#4A3C28]">
            <p>{t.privacyBody1}</p>
            <p>{t.privacyBody2}</p>
          </div>
        ) : (
          <div className="space-y-4 text-sm leading-relaxed text-[#4A3C28]">
            <p className="text-xs sm:text-sm">
              {lang === 'bn'
                ? 'ডিপোজিট, উইথড্র বা যেকোনো সহায়তার জন্য নিচের বাটনে চাপ দিয়ে সরাসরি আমাদের অফিশিয়াল টেলিগ্রাম চ্যানেলে জয়েন করুন।'
                : 'Tap below to open our official Telegram channel for fast support with deposits, withdrawals, and bonuses.'}
            </p>
            <a
              href={telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-[linear-gradient(180deg,#FFF1A8_0%,#F5C33B_48%,#CC8B08_100%)] px-5 text-sm font-extrabold text-[#261803] shadow-[0_10px_24px_rgba(184,134,11,0.3),inset_0_1.5px_1px_rgba(255,255,255,0.82)] transition-transform active:scale-[0.98]"
            >
              <Send className="h-4.5 w-4.5 shrink-0" strokeWidth={2.1} aria-hidden="true" />
              <span>
                {lang === 'bn' ? 'টেলিগ্রাম চ্যানেলে যান' : 'Open Telegram Channel'}
              </span>
            </a>
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-full border border-[#D4AF37]/50 bg-white/90 px-6 text-sm font-bold text-[#8C5B04] shadow-sm transition-transform duration-150 hover:bg-[#FEF7E0] active:scale-[0.98] whitespace-nowrap gpu-layer"
          >
            {t.modalClose}
          </button>
        </div>
      </div>
    </div>
  );
}
