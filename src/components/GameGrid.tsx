import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Search } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Language } from '../i18n/translations';
import type { GameControlsConfig, GameRoundRecord, PublicUser } from '../types/auth';
import { buildProxiedImageUrl } from '../utils/safeFetch';
import { IconClose } from './PremiumIcons';

type GameCategoryId = 'hot' | 'popular' | 'crash' | 'jackpot' | 'slots';

export interface GameSlotItem {
  id: number;
  code: string;
  name: string;
  provider: string;
  category: Exclude<GameCategoryId, 'popular'>;
  hot?: boolean;
  jackpot?: boolean;
  imageUrl: string;
  fallbackUrl: string;
}

const GAME_CATALOG_META: Array<{
  name: string;
  provider: string;
  category: Exclude<GameCategoryId, 'popular'>;
  hot?: boolean;
  jackpot?: boolean;
}> = [
  { name: 'Super Ace', provider: 'JILI', category: 'slots', hot: true },
  { name: 'Aviator X', provider: 'SPRIBE', category: 'crash', hot: true },
  { name: 'Fortune Gems', provider: 'JILI', category: 'slots', hot: true, jackpot: true },
  { name: 'Money Coming', provider: 'JILI', category: 'slots', hot: true },
  { name: 'Golden Empire', provider: 'JILI', category: 'slots', jackpot: true },
  { name: 'Boxing King', provider: 'JILI', category: 'slots' },
  { name: 'Mega Ace', provider: 'JILI', category: 'slots' },
  { name: 'Wild Bounty', provider: 'PG', category: 'slots' },
  { name: 'Mahjong Ways 2', provider: 'PG', category: 'slots', hot: true },
  { name: 'Gates of Olympus', provider: 'PP', category: 'slots', hot: true },
  { name: 'Sugar Rush', provider: 'PP', category: 'slots' },
  { name: 'Chicken Road 2', provider: 'INOUT', category: 'crash', hot: true },
  { name: 'Crazy Time', provider: 'EVO', category: 'jackpot', hot: true, jackpot: true },
  { name: 'Fortune Tiger', provider: 'PG', category: 'slots', hot: true },
  { name: 'Fortune Ox', provider: 'PG', category: 'slots' },
  { name: 'Sweet Bonanza', provider: 'PP', category: 'slots', hot: true },
  { name: 'Starlight Princess', provider: 'PP', category: 'slots', hot: true },
  { name: 'Crash Royale', provider: 'SPRIBE', category: 'crash' },
  { name: 'Mines Pro', provider: 'SPRIBE', category: 'crash', hot: true },
  { name: 'Plinko Turbo', provider: 'SPRIBE', category: 'crash' },
  { name: 'Dragon Tiger', provider: 'EVO', category: 'jackpot', hot: true, jackpot: true },
  { name: 'Lightning Roulette', provider: 'EVO', category: 'jackpot', jackpot: true },
  { name: 'Bounty Hunters', provider: 'PP', category: 'slots' },
  { name: 'Zeus Rush', provider: 'PP', category: 'slots' },
  { name: 'Lucky Neko', provider: 'PG', category: 'slots' },
  { name: 'Treasures of Aztec', provider: 'PG', category: 'slots', hot: true, jackpot: true },
  { name: 'Baccarat Live', provider: 'EVO', category: 'jackpot', jackpot: true },
  { name: 'Andar Bahar', provider: 'EVO', category: 'jackpot', jackpot: true },
  { name: 'Teen Patti Gold', provider: 'EVO', category: 'jackpot', jackpot: true },
  { name: 'Limbo Rush', provider: 'SPRIBE', category: 'crash' },
  { name: 'Dice Master', provider: 'SPRIBE', category: 'crash' },
  { name: 'Charge Buffalo', provider: 'JILI', category: 'slots' },
  { name: 'Roma X', provider: 'JILI', category: 'slots' },
  { name: 'Crazy 777', provider: 'JILI', category: 'slots', hot: true },
  { name: 'Pharaoh Treasure', provider: 'JILI', category: 'slots', jackpot: true },
  { name: 'Ali Baba', provider: 'JILI', category: 'slots' },
  { name: 'Jackpot 1320', provider: 'JILI', category: 'jackpot', hot: true, jackpot: true },
  { name: 'Baccarat Deluxe', provider: 'PG', category: 'jackpot', jackpot: true },
  { name: 'Bounty Showdown', provider: 'PG', category: 'slots' },
];

const GAME_IMAGE_URLS: string[] = [
  'https://i.postimg.cc/6pjfZKgs/042526948-29712-file-20260404042526910.webp',
  'https://i.postimg.cc/1RkW46fR/010452781-345237-file-20261130130452666.webp',
  'https://i.postimg.cc/8k2ysWjD/043131296-22628-file-20260114043131261.webp',
  'https://i.postimg.cc/RC6sMGC7/043300184-22935-file-20260114043300150.webp',
  'https://i.postimg.cc/05TtrmbP/052518924-334765-file-20261128052518892.webp',
  'https://i.postimg.cc/jqp8CNCg/114714802-331303-file-20261127114714799.webp',
  'https://i.postimg.cc/qBhbkQB5/114715431-331307-file-20261127114715427.webp',
  'https://i.postimg.cc/VsrGY4s3/114715501-331315-file-20261127114715499.webp',
  'https://i.postimg.cc/zDsd3W3P/114716856-331337-file-20261127114716853.webp',
  'https://i.postimg.cc/HWcZp3WP/114719011-331380-file-20261127114719008.webp',
  'https://i.postimg.cc/wxCW3J3S/114719544-331393-file-20261127114719541.webp',
  'https://i.postimg.cc/dQkHqnQm/125327066-12043-chicken-road-two.webp',
  'https://i.postimg.cc/8kJK1wP8/Crazy-Time0000001.png',
  'https://i.postimg.cc/PqvY8w1m/052500452-334400-file-20261128052500418.webp',
  'https://i.postimg.cc/xdNMbzLM/052500588-334404-file-20261128052500551.webp',
  'https://i.postimg.cc/rpRxtr55/052507567-334541-file-20261128052507534.webp',
  'https://i.postimg.cc/7LJ0T2S3/052514598-334679-file-20261128052514564.webp',
  'https://i.postimg.cc/R0JKnHwt/052530756-335011-file-20261128052530721.webp',
  'https://i.postimg.cc/XYz9J8BM/070223577-358774-file-20261203070223540.webp',
  'https://i.postimg.cc/pL6KTZ5b/070224725-358796-file-20261203070224696.webp',
  'https://i.postimg.cc/bwB1JTD4/070225134-358798-file-20261203070225105.webp',
  'https://i.postimg.cc/s2G7Zh5G/085939352-159343-file-20261003085939215-(1).webp',
  'https://i.postimg.cc/KY3BgMtz/091600333-13598-vs20bhunter.webp',
  'https://i.postimg.cc/RZDwFRJ4/094650119-344182-file-20261130094650116.webp',
  'https://i.postimg.cc/YCsQ93LW/094651066-344199-file-20261130094651062.webp',
  'https://i.postimg.cc/NjzRM42G/094651556-344211-file-20261130094651554.webp',
  'https://i.postimg.cc/52R803QY/094652021-344217-file-20261130094652017.webp',
  'https://i.postimg.cc/CxQb1Nnw/094652114-344223-file-20261130094652112.webp',
  'https://i.postimg.cc/Gm5v2QTT/094652519-344229-file-20261130094652515.webp',
  'https://i.postimg.cc/CxQb1Nnx/094652534-344231-file-20261130094652528.webp',
  'https://i.postimg.cc/6pmC3049/094654957-344283-file-20261130094654954.webp',
  'https://i.postimg.cc/wBRLsmDs/105208782-27261-file-20260318105208772.webp',
  'https://i.postimg.cc/8z0L5Hfg/114714789-331299-file-20261127114714785.webp',
  'https://i.postimg.cc/pL6KTZ5H/114717391-331347-file-20261127114717388.webp',
  'https://i.postimg.cc/Z5M6Rcvh/114718106-331363-file-20261127114718104.webp',
  'https://i.postimg.cc/rwP5mJRT/114718831-331375-file-20261127114718828.webp',
  'https://i.postimg.cc/FKk3JL0d/1320.png',
  'https://i.postimg.cc/pd5znFKy/bca.png',
  'https://i.postimg.cc/zfHKRgTg/bountyhunters000.png',
];

export const GAME_SLOTS: GameSlotItem[] = GAME_IMAGE_URLS.map((remoteUrl, index) => {
  const num = index + 1;
  const code = String(num).padStart(2, '0');
  const ext = remoteUrl.toLowerCase().endsWith('.png') ? 'png' : 'webp';
  const meta = GAME_CATALOG_META[index] || {
    name: `Game #${code}`,
    provider: 'MAX WIN',
    category: 'slots' as const,
  };
  return {
    id: num,
    code,
    name: meta.name,
    provider: meta.provider,
    category: meta.category,
    hot: meta.hot,
    jackpot: meta.jackpot,
    imageUrl: `/assets/games/game_${code}.${ext}`,
    fallbackUrl: buildProxiedImageUrl(remoteUrl),
  };
});

interface GameCategoryOption {
  id: GameCategoryId;
  label: string;
  iconUrl: string;
  fallbackIcon: string;
}

const CATEGORY_OPTIONS: GameCategoryOption[] = [
  {
    id: 'hot',
    label: 'Hot',
    iconUrl: '/assets/aistudio/icon_hot-6qxNp00U_38f8b775.webp',
    fallbackIcon: buildProxiedImageUrl('https://i.postimg.cc/PLC3g7Yp/icon-hot-6qx-Np00U.webp'),
  },
  {
    id: 'popular',
    label: 'Popular',
    iconUrl: '/assets/aistudio/icon_popular-BMxNIBIq_c8b7df93.webp',
    fallbackIcon: buildProxiedImageUrl('https://i.postimg.cc/yJ2QsTyk/icon-popular-BMx-NIBIq.webp'),
  },
  {
    id: 'crash',
    label: 'Crash',
    iconUrl: '/assets/aistudio/014823257-43158-file_20260522134823255_27d85144.webp',
    fallbackIcon: buildProxiedImageUrl('https://i.postimg.cc/mcKXBSyH/014823257-43158-file-20260522134823255.webp'),
  },
  {
    id: 'jackpot',
    label: 'Jackpot',
    iconUrl: '/assets/aistudio/014357094-43149-file_20260522134357092_72f7c483.webp',
    fallbackIcon: buildProxiedImageUrl('https://i.postimg.cc/KKCqx5DT/014357094-43149-file-20260522134357092.webp'),
  },
  {
    id: 'slots',
    label: 'Slots',
    iconUrl: '/assets/aistudio/014636653-43156-file_20260522134636650_5ea643b9.webp',
    fallbackIcon: buildProxiedImageUrl('https://i.postimg.cc/McgPqYmV/014636653-43156-file-20260522134636650.webp'),
  },
];

interface GameGridProps {
  lang: Language;
  balance?: number;
  authToken?: string | null;
  gameControls?: GameControlsConfig;
  onOpenDeposit?: () => void;
  onRoundCompleted?: (
    nextBalance: number,
    round: GameRoundRecord,
    nextHistory: GameRoundRecord[],
    updatedUser?: PublicUser,
  ) => void;
}

export default function GameGrid({ lang, gameControls }: GameGridProps) {
  const [activeCategory, setActiveCategory] = useState<GameCategoryId>('hot');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryIconSrcs, setCategoryIconSrcs] = useState<Record<string, string>>(() =>
    Object.fromEntries(CATEGORY_OPTIONS.map((c) => [c.id, c.iconUrl])),
  );
  const [comingSoonVisible, setComingSoonVisible] = useState(false);
  const [comingSoonPulseKey, setComingSoonPulseKey] = useState(0);
  const comingSoonTimer = useRef<number | null>(null);
  const [fallbackImages, setFallbackImages] = useState<Record<number, boolean>>({});
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  const toastMessage = gameControls?.maintenanceMode
    ? gameControls.maintenanceMessage || 'Maintenance in progress'
    : gameControls?.comingSoonMessage || 'Coming Soon';

  const triggerComingSoonToast = () => {
    if (comingSoonTimer.current !== null) {
      window.clearTimeout(comingSoonTimer.current);
    }
    setComingSoonPulseKey((k) => k + 1);
    setComingSoonVisible(true);
    comingSoonTimer.current = window.setTimeout(() => {
      setComingSoonVisible(false);
      comingSoonTimer.current = null;
    }, 1800);
  };

  useEffect(() => {
    return () => {
      if (comingSoonTimer.current !== null) {
        window.clearTimeout(comingSoonTimer.current);
      }
    };
  }, []);

  const filteredGames = useMemo(() => {
    const cleanSearch = searchQuery.trim().toLowerCase();
    if (cleanSearch) {
      return GAME_SLOTS.filter(
        (g) =>
          g.name.toLowerCase().includes(cleanSearch) ||
          g.provider.toLowerCase().includes(cleanSearch),
      );
    }

    if (activeCategory === 'hot') {
      return GAME_SLOTS.filter((g) => g.hot);
    }
    if (activeCategory === 'popular') {
      return GAME_SLOTS;
    }
    if (activeCategory === 'crash') {
      return GAME_SLOTS.filter((g) => g.category === 'crash');
    }
    if (activeCategory === 'jackpot') {
      return GAME_SLOTS.filter((g) => g.jackpot || g.category === 'jackpot');
    }
    return GAME_SLOTS.filter((g) => g.category === 'slots');
  }, [activeCategory, searchQuery]);

  return (
    <>
      <section
        id="all-game"
        aria-label="Game Selector and Catalog"
        className="mx-auto w-full max-w-[620px] scroll-mt-20 px-3 pt-4 sm:px-6 sm:pt-5"
      >
        {gameControls?.maintenanceMode && (
          <div className="mb-3 flex items-center gap-2.5 rounded-2xl border border-amber-500/45 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-900 shadow-xs">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>{gameControls.maintenanceMessage}</span>
          </div>
        )}

        {/* 3D Sculpted Pearl-White Search Games Input Model */}
        <div className="relative mb-3">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-[#A66E04]"
            strokeWidth={2.1}
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Games"
            aria-label="Search Games"
            className="h-11 w-full rounded-full border border-[#D4AF37]/50 border-b-[2.5px] border-b-[#B8860B]/42 bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF4E4_100%)] pl-10 pr-9 text-[13.5px] font-medium text-[#1A140B] placeholder-[#8F7D60] shadow-[0_8px_18px_-6px_rgba(120,88,16,0.14),inset_0_2px_0_rgba(255,255,255,0.98)] transition-colors focus:border-[#B8860B] focus:bg-white focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-[#7A6748] hover:bg-[#FAF5E8] hover:text-[#1A140B]"
            >
              <IconClose className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* 5-Option 3D Extruded Category Selector Tabs */}
        <div
          role="tablist"
          aria-label="Game Categories"
          className="mb-3.5 flex items-center gap-2.5 overflow-x-auto pb-2 pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {CATEGORY_OPTIONS.map((cat) => {
            const active = activeCategory === cat.id && !searchQuery.trim();
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setSearchQuery('');
                  setActiveCategory(cat.id);
                }}
                className={`relative flex h-[45px] shrink-0 items-center gap-2.5 rounded-full px-4 font-display text-[13.5px] sm:text-sm font-extrabold tracking-wide whitespace-nowrap transition-transform duration-150 active:translate-y-[2px] active:scale-[0.98] ${
                  active ? 'tab-3d-active' : 'tab-3d-idle hover:brightness-[1.02]'
                }`}
              >
                <img
                  src={categoryIconSrcs[cat.id] || cat.fallbackIcon}
                  alt={cat.label}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  onError={() =>
                    setCategoryIconSrcs((prev) =>
                      prev[cat.id] === cat.fallbackIcon
                        ? prev
                        : { ...prev, [cat.id]: cat.fallbackIcon },
                    )
                  }
                  className="h-7 w-7 sm:h-[30px] sm:w-[30px] shrink-0 object-contain drop-shadow-[0_2px_4px_rgba(120,88,16,0.22)] select-none"
                />
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* 4-Column 2D 4K Game Boxes */}
        {filteredGames.length === 0 ? (
          <div className="glass-3d-card flex flex-col items-center justify-center rounded-2xl px-4 py-10 text-center">
            <p className="text-sm font-medium text-[#64543B]">
              {lang === 'bn' ? 'কোনো গেম পাওয়া যায়নি' : 'No matching games found'}
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="mt-3 rounded-full glass-3d-btn px-4 py-1.5 text-xs font-bold text-[#261803]"
            >
              {lang === 'bn' ? 'সব দেখুন' : 'Reset Search'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-4 gap-2.5 sm:gap-3.5 [contain:layout_style]">
            {filteredGames.map((slot, index) => {
              const isFailed = Boolean(failedImages[slot.id]);
              const swayClass = `game-card-sway-${index % 4}`;

              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={triggerComingSoonToast}
                  aria-label={slot.name}
                  className={`game-card-2d ${swayClass} group relative block aspect-square w-full overflow-hidden rounded-[14px] sm:rounded-[16px] border border-[#D4AF37]/60 bg-[#FFFDF7] focus-visible:outline-2 focus-visible:outline-[#C59526] [contain:layout_paint]`}
                >
                  {isFailed ? (
                    <div className="flex h-full w-full items-center justify-center bg-[#FAF3E0]">
                      <span className="font-mono text-xs font-semibold text-[#A66E04] tabular-nums">
                        {slot.code}
                      </span>
                    </div>
                  ) : (
                    <img
                      src={fallbackImages[slot.id] ? slot.fallbackUrl : slot.imageUrl}
                      alt={slot.name}
                      loading={index < 20 ? 'eager' : 'lazy'}
                      decoding="async"
                      onError={() => {
                        if (!fallbackImages[slot.id]) {
                          setFallbackImages((prev) => ({ ...prev, [slot.id]: true }));
                        } else {
                          setFailedImages((prev) => ({ ...prev, [slot.id]: true }));
                        }
                      }}
                      className="block h-full w-full object-cover object-top select-none"
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-white/50"
                  />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Centered Wide Rounded Dynamic Coming Soon / Maintenance Toast Box */}
      <AnimatePresence>
        {comingSoonVisible && (
          <motion.div
            key={comingSoonPulseKey}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.94 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed inset-0 z-[95] flex items-center justify-center px-4"
          >
            <div className="max-w-[320px] min-w-[230px] rounded-2xl border border-[#D4AF37]/55 bg-white/96 px-6 py-3.5 text-center shadow-[0_18px_48px_rgba(120,88,16,0.22),inset_0_1.5px_0_rgba(255,255,255,0.98)]">
              <span className="text-sm sm:text-[15px] font-bold tracking-wide text-[#1A140B]">
                {toastMessage}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
