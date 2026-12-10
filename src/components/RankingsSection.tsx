import { IconCrownGold } from './PremiumIcons';

const RANK_TITLE_ICON_SRC = '/assets/aistudio/s17_title_rank-ce4b615d_ce4b615d.webp';
const RANK_TROPHY_SRC = '/assets/aistudio/s17_rank_trophy-b98b3555_b98b3555.webp';
const AVATAR_WOMAN_SRC = '/assets/aistudio/1-BpxbCNk8_93dbb979.webp';
const AVATAR_MAN_SRC = '/assets/aistudio/7-CF7G8FnS_f71065ed.webp';

interface RankRow {
  rank: string;
  name: string;
  amount: string;
  avatar: string;
  faded?: boolean;
}

const LEADERBOARD_ROWS: RankRow[] = [
  { rank: '04.', name: 'PAPA_X', amount: '৳2,354,450.00', avatar: AVATAR_WOMAN_SRC },
  { rank: '05.', name: 'TKSOwner', amount: '৳1,398,090.38', avatar: AVATAR_WOMAN_SRC },
  { rank: '06.', name: 'Memb...YHFW', amount: '৳332,220.00', avatar: AVATAR_WOMAN_SRC },
  { rank: '07.', name: 'Memb...UZSL', amount: '৳304,239.55', avatar: AVATAR_WOMAN_SRC },
  { rank: '08.', name: 'Memb...PVZN', amount: '৳281,802.40', avatar: AVATAR_WOMAN_SRC, faded: true },
];

export default function RankingsSection() {
  return (
    <section
      aria-label="Rankings"
      className="perf-section mx-auto w-full max-w-[620px] px-3 pt-6 sm:px-6 sm:pt-7"
    >
      {/* Header Row with 2D Ornamental Gold Hairline Accent */}
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <img
            src={RANK_TITLE_ICON_SRC}
            alt=""
            aria-hidden="true"
            decoding="async"
            className="h-6 w-6 shrink-0 object-contain drop-shadow-[0_2px_8px_rgba(184,134,11,0.38)] select-none"
          />
          <h2 className="font-display text-[19px] sm:text-[21px] font-bold tracking-tight text-[#1A140B]">
            Rankings
          </h2>
        </div>
        <div
          aria-hidden="true"
          className="h-[1.5px] flex-1 bg-gradient-to-r from-[#D4AF37]/50 via-[#D4AF37]/20 to-transparent"
        />
      </div>

      {/* Top 3 Marble-Ivory & Brushed Champagne Gold Podium Stage */}
      <div className="relative grid grid-cols-3 items-end gap-1.5 sm:gap-2.5 pt-3">
        {/* Rank 02 - Left */}
        <div className="flex flex-col items-center">
          <div className="mb-2.5 flex flex-col items-center text-center">
            <img
              src={AVATAR_MAN_SRC}
              alt="RAJ"
              decoding="async"
              className="h-[60px] w-[60px] sm:h-[70px] sm:w-[70px] rounded-full object-cover ring-[2.5px] ring-[#94A3B8] shadow-[0_6px_18px_rgba(100,116,139,0.28)] select-none"
            />
            <span className="mt-2 font-display text-[13px] sm:text-sm font-extrabold tracking-wide text-[#1A140B]">
              RAJ
            </span>
            <span className="mt-0.5 font-sans text-[11px] sm:text-xs font-bold text-[#A66E04] tabular-nums">
              ৳171,696,000.00
            </span>
          </div>

          <div className="pedestal-3d-ivory relative flex h-[112px] sm:h-[124px] w-full flex-col items-center justify-center rounded-t-[14px]">
            <span className="font-display text-[36px] sm:text-[42px] font-black tracking-tight text-[#B8860B]/30 select-none">
              02
            </span>
          </div>
        </div>

        {/* Rank 01 - Center Tallest 3D Gold Pedestal with Crown & Trophy */}
        <div className="flex flex-col items-center">
          <div className="relative mb-2.5 flex flex-col items-center text-center">
            <div className="relative">
              <div className="pointer-events-none absolute -top-4 -left-3.5 z-10 -rotate-[22deg]">
                <IconCrownGold className="h-7 w-7 sm:h-8 sm:w-8 drop-shadow-[0_2px_8px_rgba(217,119,6,0.45)]" />
              </div>
              <img
                src={AVATAR_WOMAN_SRC}
                alt="NIHAN"
                decoding="async"
                className="h-[72px] w-[72px] sm:h-[82px] sm:w-[82px] rounded-full object-cover ring-[3px] ring-[#D4AF37] shadow-[0_8px_24px_rgba(212,175,55,0.42)] select-none"
              />
            </div>
            <span className="mt-2 font-display text-[13.5px] sm:text-[15px] font-extrabold tracking-wide text-[#1A140B]">
              NIHAN
            </span>
            <span className="mt-0.5 font-sans text-[11.5px] sm:text-xs font-bold text-[#A66E04] tabular-nums">
              ৳1,127,154,810.60
            </span>
          </div>

          <div className="pedestal-3d-gold relative flex h-[158px] sm:h-[172px] w-full flex-col items-center justify-start rounded-t-[16px] pt-4">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-[radial-gradient(ellipse_at_bottom,rgba(255,255,255,0.68)_0%,rgba(245,197,66,0.24)_50%,transparent_78%)]"
            />
            <span className="font-display text-[38px] sm:text-[46px] font-black tracking-tight text-[#A66E04]/34 select-none">
              01
            </span>
            <img
              src={RANK_TROPHY_SRC}
              alt="Rank 1 Trophy"
              decoding="async"
              className="relative z-10 mt-auto -mb-1 h-[62px] w-[62px] sm:h-[70px] sm:w-[70px] object-contain drop-shadow-[0_6px_16px_rgba(184,134,11,0.35)] select-none"
            />
          </div>
        </div>

        {/* Rank 03 - Right */}
        <div className="flex flex-col items-center">
          <div className="mb-2.5 flex flex-col items-center text-center">
            <img
              src={AVATAR_WOMAN_SRC}
              alt="VERSION"
              decoding="async"
              className="h-[58px] w-[58px] sm:h-[66px] sm:w-[66px] rounded-full object-cover ring-[2.5px] ring-[#D97706]/80 shadow-[0_6px_18px_rgba(217,119,6,0.28)] select-none"
            />
            <span className="mt-2 font-display text-[13px] sm:text-sm font-extrabold tracking-wide text-[#1A140B]">
              VERSION
            </span>
            <span className="mt-0.5 font-sans text-[11px] sm:text-xs font-bold text-[#A66E04] tabular-nums">
              ৳4,445,615.16
            </span>
          </div>

          <div className="pedestal-3d-ivory relative flex h-[92px] sm:h-[104px] w-full flex-col items-center justify-center rounded-t-[14px]">
            <span className="font-display text-[36px] sm:text-[42px] font-black tracking-tight text-[#B8860B]/30 select-none">
              03
            </span>
          </div>
        </div>
      </div>

      {/* Sculptural 3D Leaderboard List Card (04. to 08.) */}
      <div className="glass-3d-card relative z-10 overflow-hidden rounded-[18px] p-2.5 sm:p-3 space-y-2">
        {LEADERBOARD_ROWS.map((row) => (
          <div
            key={row.rank}
            className={`flex items-center justify-between gap-3 rounded-[12px] border border-[#D4AF37]/34 border-b-[2px] border-b-[#B8860B]/30 bg-[linear-gradient(180deg,#FFFFFF_0%,#FAF4E4_100%)] px-3.5 py-2.5 shadow-[0_4px_10px_-3px_rgba(120,88,16,0.10),inset_0_1.5px_0_rgba(255,255,255,0.98)] transition-colors hover:border-[#D4AF37]/70 ${
              row.faded ? 'opacity-70' : ''
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="w-7 shrink-0 font-display text-[14px] font-bold text-[#8C6D3F] tabular-nums">
                {row.rank}
              </span>
              <img
                src={row.avatar}
                alt={row.name}
                decoding="async"
                className="h-8 w-8 shrink-0 rounded-full object-cover ring-[1.5px] ring-[#D4AF37]/70 select-none"
              />
              <span className="truncate font-display text-[14px] font-bold text-[#1A140B]">
                {row.name}
              </span>
            </div>

            <span className="shrink-0 font-sans text-[13px] sm:text-[14px] font-bold text-[#A66E04] tabular-nums">
              {row.amount}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
