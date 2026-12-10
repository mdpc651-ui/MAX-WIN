import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import type { Language } from '../i18n/translations';
import { loadMergedSitePublicConfig } from '../services/appApi';

export const TELEGRAM_SUPPORT_URL = 'https://t.me/+1f0qPNTHZAg4Yzll';

interface FloatingSupportWidgetProps {
  lang: Language;
}

export default function FloatingSupportWidget({ lang }: FloatingSupportWidgetProps) {
  const dragBoundsRef = useRef<HTMLDivElement | null>(null);
  const didDragRef = useRef(false);
  const pointerDownPosRef = useRef<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [telegramUrl, setTelegramUrl] = useState<string>(TELEGRAM_SUPPORT_URL);

  useEffect(() => {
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
  }, []);

  return (
    <div ref={dragBoundsRef} className="pointer-events-none fixed inset-3 z-[85]">
      <motion.a
        href={telegramUrl}
        target="_blank"
        rel="noopener noreferrer"
        drag
        dragConstraints={dragBoundsRef}
        dragElastic={0.04}
        dragMomentum={false}
        whileDrag={{ scale: 1.08 }}
        whileTap={{ scale: 0.94 }}
        onPointerDown={(e) => {
          didDragRef.current = false;
          pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
        }}
        onDragStart={() => {
          didDragRef.current = true;
          setDragging(true);
        }}
        onDragEnd={() => {
          setDragging(false);
          window.setTimeout(() => {
            didDragRef.current = false;
          }, 80);
        }}
        onPointerUp={(e) => {
          const start = pointerDownPosRef.current;
          if (start) {
            const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
            if (dist > 6) {
              didDragRef.current = true;
            }
          }
          pointerDownPosRef.current = null;
        }}
        onClick={(e) => {
          if (didDragRef.current || dragging) {
            e.preventDefault();
            didDragRef.current = false;
          }
        }}
        aria-label={
          lang === 'bn'
            ? 'অফিশিয়াল টেলিগ্রাম সাপোর্ট চ্যানেল'
            : 'Official Telegram Support Channel'
        }
        className="pointer-events-auto absolute bottom-[66px] right-1 flex h-14 w-14 cursor-grab active:cursor-grabbing items-center justify-center rounded-full border-2 border-[#F5C542]/90 bg-[radial-gradient(circle_at_30%_22%,#E9D5FF_0%,#9333EA_36%,#581C87_72%,#240A46_100%)] text-[#FFE270] shadow-[0_12px_28px_rgba(59,7,100,0.74),0_4px_14px_rgba(245,197,66,0.44),inset_0_3px_6px_rgba(255,255,255,0.55),inset_0_-4px_8px_rgba(245,197,66,0.42)] touch-none select-none focus-visible:outline-2 focus-visible:outline-[#F5C542]"
      >
        {/* 3D Specular Glass Highlight */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 top-1 h-4 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,255,255,0.52)_0%,transparent_72%)]"
        />

        {/* Crisp Telegram Paper-Plane Emblem */}
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="relative z-10 h-6 w-6 -ml-0.5 drop-shadow-[0_2px_4px_rgba(17,6,34,0.75)]"
          aria-hidden="true"
        >
          <path
            d="M21.4 4.6L2.9 11.7c-1.2.5-1.2 1.2-.2 1.5l4.7 1.5 11-6.9c.5-.3 1-.1.6.2l-8.9 8-.3 4.9c.5 0 .7-.2 1-.5l2.3-2.2 4.8 3.5c.9.5 1.5.2 1.7-.8l3.1-14.6c.3-1.3-.5-1.9-1.3-1.7z"
            fill="currentColor"
          />
        </svg>

        {/* Gold Accent Ring Dot */}
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-[#1B0936] bg-[linear-gradient(135deg,#FFE270_0%,#F59E0B_100%)] text-[8px] font-black text-[#1B0936]"
        >
          TG
        </span>
      </motion.a>
    </div>
  );
}
