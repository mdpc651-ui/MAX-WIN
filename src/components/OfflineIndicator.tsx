import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-1/2 z-[120] flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-500/50 bg-[linear-gradient(135deg,#FFF9EB_0%,#FEF3C7_100%)] px-4 py-2 text-xs font-bold text-[#92400E] shadow-[0_10px_28px_rgba(146,64,14,0.22)]"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-600" />
      <span>অফলাইন মোড — ক্যাশড ডেটা দেখানো হচ্ছে</span>
    </div>
  );
}
