import { FileText } from 'lucide-react';
import type { Language } from '../i18n/translations';
import { WalletPageHeader } from './WalletShared';

interface CouponsPageProps {
  lang: Language;
  onBack: () => void;
}

export default function CouponsPage({ lang, onBack }: CouponsPageProps) {
  return (
    <div className="relative min-h-dvh w-full flex flex-col">
      <WalletPageHeader title="Coupons" onBack={onBack} showRightActions={false} />

      <main className="relative z-10 mx-auto flex w-full max-w-[620px] flex-1 flex-col items-center px-4 pt-20 pb-4 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-2xl border border-[#D4AF37]/30 bg-[#FAF5E8]/85 text-[#C8B282]">
          <FileText className="h-10 w-10" strokeWidth={1.6} aria-hidden="true" />
        </div>

        <p className="mt-3 text-sm font-medium text-[#7A6748]">
          {lang === 'bn' ? 'আপনার কোনো টিকিট নেই' : 'You have no tickets'}
        </p>
      </main>
    </div>
  );
}
