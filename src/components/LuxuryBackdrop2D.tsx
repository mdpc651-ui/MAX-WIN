export default function LuxuryBackdrop2D() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#FAF8F2] [contain:strict]"
    >
      {/* Base Sunlit Pearl-White Studio Wash */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_15%_12%,rgba(255,255,255,0.98)_0%,transparent_52%),radial-gradient(circle_at_85%_88%,rgba(246,232,196,0.45)_0%,transparent_55%)]" />

      {/* 3D Ambient Color-Shifting Layer 1: Warm Champagne Gold */}
      <div className="ambient-aura-gold absolute -inset-6 bg-[radial-gradient(circle_at_86%_14%,rgba(245,197,66,0.28)_0%,transparent_48%),radial-gradient(circle_at_16%_74%,rgba(235,184,56,0.20)_0%,transparent_48%)]" />

      {/* 3D Ambient Color-Shifting Layer 2: Soft Rose-Champagne Pearl */}
      <div className="ambient-aura-rose absolute -inset-6 bg-[radial-gradient(circle_at_24%_22%,rgba(238,186,138,0.22)_0%,transparent_48%),radial-gradient(circle_at_82%_76%,rgba(229,173,124,0.22)_0%,transparent_50%)]" />

      {/* 3D Ambient Color-Shifting Layer 3: Platinum Honey Cream */}
      <div className="ambient-aura-ivory absolute -inset-6 bg-[radial-gradient(circle_at_54%_18%,rgba(255,232,158,0.24)_0%,transparent_52%),radial-gradient(circle_at_48%_84%,rgba(242,212,138,0.20)_0%,transparent_50%)]" />

      {/* Crisp Lightweight Ornamental Gold Silk Ribbons */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        className="relative h-full w-full opacity-75"
      >
        <defs>
          <linearGradient id="silkRibbonTop" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E6B84C" stopOpacity="0.38" />
            <stop offset="50%" stopColor="#FFF5CC" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#C88A0B" stopOpacity="0.24" />
          </linearGradient>
          <linearGradient id="silkRibbonBottom" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#F5C542" stopOpacity="0.30" />
            <stop offset="55%" stopColor="#FFF8E1" stopOpacity="0.60" />
            <stop offset="100%" stopColor="#B8860B" stopOpacity="0.20" />
          </linearGradient>
        </defs>

        <path
          d="M-60 220 C 260 60, 560 280, 920 130 C 1180 22, 1340 90, 1520 35"
          stroke="url(#silkRibbonTop)"
          strokeWidth="2"
        />
        <path
          d="M-60 248 C 280 95, 575 308, 935 158 C 1190 52, 1350 118, 1520 65"
          stroke="url(#silkRibbonTop)"
          strokeWidth="1.1"
          strokeOpacity="0.58"
        />

        <path
          d="M-80 710 C 220 560, 540 790, 940 650 C 1180 565, 1340 635, 1510 560"
          stroke="url(#silkRibbonBottom)"
          strokeWidth="2.1"
        />
        <path
          d="M-80 742 C 240 598, 560 822, 955 680 C 1195 595, 1355 662, 1510 592"
          stroke="url(#silkRibbonBottom)"
          strokeWidth="1.1"
          strokeOpacity="0.58"
        />
      </svg>
    </div>
  );
}
