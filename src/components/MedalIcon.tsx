import type { MedalTier } from "@/lib/advent";

const MEDAL_PALETTES: Record<
  MedalTier,
  {
    rank: string;
    rimLight: string;
    rimDark: string;
    faceLight: string;
    faceMid: string;
    faceDark: string;
    innerStroke: string;
    text: string;
    ribbonLeft: string;
    ribbonRight: string;
  }
> = {
  gold: {
    rank: "1",
    rimLight: "#FEF08A",
    rimDark: "#B45309",
    faceLight: "#FDE047",
    faceMid: "#F59E0B",
    faceDark: "#D97706",
    innerStroke: "#FEF9C3",
    text: "#78350F",
    ribbonLeft: "#DC2626",
    ribbonRight: "#991B1B",
  },
  silver: {
    rank: "2",
    rimLight: "#F8FAFC",
    rimDark: "#64748B",
    faceLight: "#F1F5F9",
    faceMid: "#CBD5E1",
    faceDark: "#94A3B8",
    innerStroke: "#FFFFFF",
    text: "#334155",
    ribbonLeft: "#0EA5E9",
    ribbonRight: "#0369A1",
  },
  bronze: {
    rank: "3",
    rimLight: "#FED7AA",
    rimDark: "#7C2D12",
    faceLight: "#FDBA74",
    faceMid: "#EA580C",
    faceDark: "#9A3412",
    innerStroke: "#FFEDD5",
    text: "#431407",
    ribbonLeft: "#16A34A",
    ribbonRight: "#166534",
  },
};

export function MedalIcon({
  tier,
  className = "h-9 w-9",
}: {
  tier: MedalTier;
  className?: string;
}) {
  const p = MEDAL_PALETTES[tier];
  const gradId = `medal-face-${tier}`;
  const rimId = `medal-rim-${tier}`;

  return (
    <svg
      viewBox="0 0 48 48"
      className={`shrink-0 drop-shadow-xs ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={p.rimLight} />
          <stop offset="100%" stopColor={p.rimDark} />
        </linearGradient>
        <linearGradient id={gradId} x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor={p.faceLight} />
          <stop offset="50%" stopColor={p.faceMid} />
          <stop offset="100%" stopColor={p.faceDark} />
        </linearGradient>
      </defs>

      {/* Top Ribbon */}
      <polygon points="14,3 22,3 24,15 17,15" fill={p.ribbonLeft} />
      <polygon points="34,3 26,3 24,15 31,15" fill={p.ribbonRight} />

      {/* Ribbon Clasp */}
      <rect
        x="20"
        y="12"
        width="8"
        height="4"
        rx="1.5"
        fill={`url(#${rimId})`}
      />

      {/* Outer Metallic Rim */}
      <circle cx="24" cy="29" r="15" fill={`url(#${rimId})`} />

      {/* Inner Medal Face */}
      <circle cx="24" cy="29" r="12.5" fill={`url(#${gradId})`} />

      {/* Dashed Laurel / Inner Ring */}
      <circle
        cx="24"
        cy="29"
        r="10"
        fill="none"
        stroke={p.innerStroke}
        strokeWidth="1.2"
        strokeDasharray="2 2"
        opacity="0.85"
      />

      {/* Specular Highlight */}
      <path
        d="M15.5 23.5 A 10.5 10.5 0 0 1 28 19.5"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.55"
      />

      {/* Rank Number */}
      <text
        x="24"
        y="30"
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
        fontSize="13"
        fontWeight="900"
        fill={p.text}
      >
        {p.rank}
      </text>
    </svg>
  );
}
