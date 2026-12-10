import { useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

const AVATAR_WOMAN_SRC = '/assets/aistudio/1-BpxbCNk8_93dbb979.webp';
const AVATAR_MAN_SRC = '/assets/aistudio/7-CF7G8FnS_f71065ed.webp';

interface WinFeedEntry {
  id: number;
  memberName: string;
  vipTag: 'V1' | 'V2' | 'V3';
  amount: number;
  avatar: string;
}

const WINGO_PAYOUT_POOL: number[] = [
  196, 245, 294, 392, 490, 525, 665, 784, 900, 980, 1176, 1372, 1470, 1764, 1960,
  2352, 2450, 2940, 3430, 3920, 4410, 4900, 5880, 6860, 8820,
];

const MASK_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function createMaskedMemberName(seed?: number): string {
  if (typeof seed === 'number') {
    const presets = ['Mem***NX7', 'Mem***KX2', 'Mem***PGP', 'Mem***ORC', 'Mem***RZC'];
    return presets[seed % presets.length];
  }
  let suffix = '';
  for (let i = 0; i < 3; i++) {
    suffix += MASK_CHARS[Math.floor(Math.random() * MASK_CHARS.length)];
  }
  return `Mem***${suffix}`;
}

function createRandomWinEntry(id: number, prevNames: Set<string>, prevWasWoman: boolean): WinFeedEntry {
  let memberName = createMaskedMemberName();
  for (let attempt = 0; attempt < 6; attempt++) {
    if (!prevNames.has(memberName)) break;
    memberName = createMaskedMemberName();
  }

  const amount =
    WINGO_PAYOUT_POOL[Math.floor(Math.random() * WINGO_PAYOUT_POOL.length)];
  const vipRoll = Math.random();
  const vipTag: 'V1' | 'V2' | 'V3' = vipRoll > 0.84 ? 'V3' : vipRoll > 0.45 ? 'V2' : 'V1';
  const avatar = prevWasWoman ? AVATAR_MAN_SRC : AVATAR_WOMAN_SRC;

  return {
    id,
    memberName,
    vipTag,
    amount,
    avatar,
  };
}

const INITIAL_ENTRIES: WinFeedEntry[] = [
  { id: 105, memberName: 'Mem***RZC', vipTag: 'V2', amount: 3920, avatar: AVATAR_WOMAN_SRC },
  { id: 104, memberName: 'Mem***ORC', vipTag: 'V1', amount: 900, avatar: AVATAR_MAN_SRC },
  { id: 103, memberName: 'Mem***PGP', vipTag: 'V1', amount: 525, avatar: AVATAR_WOMAN_SRC },
  { id: 102, memberName: 'Mem***KX2', vipTag: 'V3', amount: 1470, avatar: AVATAR_MAN_SRC },
  { id: 101, memberName: 'Mem***NX7', vipTag: 'V1', amount: 665, avatar: AVATAR_WOMAN_SRC },
];

function WingoGameBadge() {
  return (
    <div className="relative h-[50px] w-[50px] sm:h-[54px] sm:w-[54px] shrink-0 overflow-hidden rounded-[12px] border border-[#34D399]/70 border-b-[3px] border-b-[#064E3B] bg-[linear-gradient(155deg,#22C55E_0%,#15803D_55%,#065F46_100%)] shadow-[0_8px_16px_-3px_rgba(6,95,70,0.38),inset_0_1.5px_0_rgba(255,255,255,0.65)] select-none">
      {/* Crisp Diagonal Gloss Highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-3 -left-3 h-10 w-14 rotate-[-24deg] rounded-full bg-[linear-gradient(180deg,rgba(255,255,255,0.36)_0%,rgba(255,255,255,0.04)_100%)]"
      />

      {/* 3D Glossy Numbered Lottery Balls (9 Red, 4 Green, 0 Violet) + WINGO Label */}
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className="relative z-10 h-full w-full"
        aria-label="WINGO"
      >
        <defs>
          <radialGradient id="wingo-ball-red" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FCA5A5" />
            <stop offset="45%" stopColor="#EF4444" />
            <stop offset="100%" stopColor="#991B1B" />
          </radialGradient>
          <radialGradient id="wingo-ball-green" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#A7F3D0" />
            <stop offset="45%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#047857" />
          </radialGradient>
          <radialGradient id="wingo-ball-purple" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#E9D5FF" />
            <stop offset="45%" stopColor="#9333EA" />
            <stop offset="100%" stopColor="#4C1D95" />
          </radialGradient>
        </defs>

        {/* Soft Ball Shadows */}
        <ellipse cx="40" cy="34" rx="11" ry="3.5" fill="#022C22" fillOpacity="0.35" />
        <ellipse cx="18" cy="40" rx="8" ry="2.5" fill="#022C22" fillOpacity="0.32" />
        <ellipse cx="38" cy="42" rx="9" ry="2.8" fill="#022C22" fillOpacity="0.38" />

        {/* Ball 9 (Top Right - Crimson) */}
        <g>
          <circle cx="40" cy="21" r="12" fill="url(#wingo-ball-red)" />
          <circle cx="40" cy="21" r="6.4" fill="#FFFFFF" fillOpacity="0.96" />
          <text
            x="40"
            y="24.2"
            textAnchor="middle"
            fill="#B91C1C"
            fontSize="9.5"
            fontWeight="900"
            fontFamily="sans-serif"
          >
            9
          </text>
          <ellipse cx="35.5" cy="14.5" rx="3" ry="1.6" fill="#FFFFFF" fillOpacity="0.55" />
        </g>

        {/* Ball 4 (Bottom Left - Emerald Mint) */}
        <g>
          <circle cx="17.5" cy="33" r="8.2" fill="url(#wingo-ball-green)" />
          <circle cx="17.5" cy="33" r="4.5" fill="#FFFFFF" fillOpacity="0.96" />
          <text
            x="17.5"
            y="35.5"
            textAnchor="middle"
            fill="#047857"
            fontSize="7"
            fontWeight="900"
            fontFamily="sans-serif"
          >
            4
          </text>
          <ellipse cx="14.5" cy="28.5" rx="2.2" ry="1.1" fill="#FFFFFF" fillOpacity="0.6" />
        </g>

        {/* Ball 0 (Bottom Right Front - Royal Violet) */}
        <g>
          <circle cx="38" cy="33.5" r="9.4" fill="url(#wingo-ball-purple)" />
          <circle cx="38" cy="33.5" r="5" fill="#FFFFFF" fillOpacity="0.96" />
          <text
            x="38"
            y="36.2"
            textAnchor="middle"
            fill="#6D28D9"
            fontSize="7.8"
            fontWeight="900"
            fontFamily="sans-serif"
          >
            0
          </text>
          <ellipse cx="34.5" cy="28.3" rx="2.5" ry="1.2" fill="#FFFFFF" fillOpacity="0.55" />
        </g>

        {/* Crisp WINGO Wordmark */}
        <text
          x="32"
          y="55.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="10.2"
          fontWeight="900"
          letterSpacing="0.9"
          fontFamily="Outfit, sans-serif"
        >
          WINGO
        </text>
      </svg>
    </div>
  );
}

export default function WinningInfoSection() {
  const [entries, setEntries] = useState<WinFeedEntry[]>(INITIAL_ENTRIES);
  const nextIdRef = useRef<number>(106);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (prefersReducedMotion) return;

    let timeoutId: number | null = null;
    let cancelled = false;

    const scheduleNext = () => {
      const delayMs = 2100 + Math.floor(Math.random() * 900);
      timeoutId = window.setTimeout(() => {
        if (cancelled) return;
        if (typeof document === 'undefined' || document.visibilityState === 'visible') {
          setEntries((prev) => {
            const nextId = nextIdRef.current++;
            const existingNames = new Set(prev.map((e) => e.memberName));
            const prevWasWoman = prev[0]?.avatar === AVATAR_WOMAN_SRC;
            const incoming = createRandomWinEntry(nextId, existingNames, prevWasWoman);
            return [incoming, ...prev.slice(0, 4)];
          });
        }
        scheduleNext();
      }, delayMs);
    };

    scheduleNext();

    return () => {
      cancelled = true;
      if (timeoutId !== null) {
        window.clearTimeout(timeoutId);
      }
    };
  }, [prefersReducedMotion]);

  return (
    <section
      aria-label="Winning information"
      className="mx-auto w-full max-w-[620px] px-3 pt-6 sm:px-6 sm:pt-7"
    >
      {/* Header Row matching 3D Pearl-Gold Site Theme */}
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#B8860B]/55 border-b-[2px] border-b-[#8F6003] bg-[linear-gradient(180deg,#FFF3B5_0%,#F5C33B_52%,#CC8B08_100%)] text-[#261803] shadow-[0_4px_10px_rgba(184,134,11,0.28),inset_0_1px_0_rgba(255,255,255,0.9)]">
            <Trophy className="h-4 w-4" strokeWidth={2.3} aria-hidden="true" />
          </div>
          <h2 className="font-display text-[19px] sm:text-[21px] font-bold tracking-tight text-[#1A140B]">
            Winning information
          </h2>
        </div>

        <div
          aria-hidden="true"
          className="h-[1.5px] flex-1 bg-gradient-to-r from-[#D4AF37]/50 via-[#D4AF37]/20 to-transparent"
        />
      </div>

      {/* 5-Row Real-Time Animated 3D Pearl-Gold Winning Stream (WINGO Only + Leaderboard Avatars) */}
      <div className="relative overflow-hidden py-1 space-y-2.5 [contain:layout_style]">
        <AnimatePresence initial={false} mode="popLayout">
          {entries.map((entry) => (
            <motion.div
              key={entry.id}
              layout={!prefersReducedMotion}
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, y: -26, scale: 0.96 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: 20, scale: 0.96 }
              }
              transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
              className="group relative flex items-center rounded-[18px] border border-[#D4AF37]/65 border-b-[3.5px] border-b-[#B8860B]/65 bg-[linear-gradient(155deg,#FFFFFF_0%,#FFF7DF_42%,#F7DE95_100%)] px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-[0_12px_22px_-8px_rgba(140,104,24,0.22),0_3px_8px_rgba(212,175,55,0.12),inset_0_2px_0_rgba(255,255,255,0.98),inset_0_-2px_5px_rgba(184,134,11,0.15)] will-change-transform gpu-layer"
            >
              {/* Soft Top Specular Sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-3 top-0.5 h-3 rounded-full bg-[linear-gradient(180deg,rgba(255,255,255,0.75)_0%,transparent_100%)]"
              />

              {/* Left: Circular Leaderboard Avatar + Sculpted 3D Gold VIP Pill (V1/V2/V3) */}
              <div className="relative flex shrink-0 items-center">
                <div className="relative rounded-full border-2 border-white bg-white p-[1.5px] shadow-[0_5px_12px_rgba(120,88,16,0.26)]">
                  <img
                    src={entry.avatar}
                    alt={entry.memberName}
                    decoding="async"
                    className="h-11 w-11 sm:h-12 sm:w-12 rounded-full object-cover select-none"
                  />
                  <span className="absolute -bottom-0.5 -right-1.5 flex h-[20px] min-w-[24px] items-center justify-center rounded-full border border-white border-b-[1.5px] border-b-[#8F6003] bg-[linear-gradient(180deg,#FFF3B5_0%,#F5C33B_55%,#CC8B08_100%)] px-1 font-display text-[10px] font-black tracking-tight text-[#261803] shadow-[0_2px_5px_rgba(120,88,16,0.3)]">
                    {entry.vipTag}
                  </span>
                </div>
              </div>

              {/* Left-Middle: Masked Member ID */}
              <div className="ml-3 min-w-0 flex-1 pr-2">
                <p className="truncate font-display text-[13.5px] sm:text-[15px] font-bold italic tracking-wide text-[#2A1D06]">
                  {entry.memberName}
                </p>
              </div>

              {/* Center: Crisp 3D WINGO Game Tile */}
              <div className="mx-1.5 sm:mx-3 flex shrink-0 items-center justify-center">
                <WingoGameBadge />
              </div>

              {/* Right: Winning Payout Amount + Label */}
              <div className="min-w-[104px] sm:min-w-[126px] flex-1 text-right leading-tight">
                <p className="font-display text-[15px] sm:text-[17px] font-black italic tracking-tight text-[#7A4B00] tabular-nums drop-shadow-[0_1px_0_rgba(255,255,255,0.85)]">
                  ৳
                  {entry.amount.toLocaleString('en-US', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </p>
                <p className="mt-0.5 font-sans text-[11px] sm:text-xs font-semibold italic text-[#8C6820]">
                  Winning amount
                </p>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </section>
  );
}
