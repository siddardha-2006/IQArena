interface IqArenaLogoProps {
  size?: number;
  className?: string;
}

export function IqArenaLogo({ size = 84, className = '' }: IqArenaLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="IQ Arena Logo"
      className={className}
    >
      <defs>
        <linearGradient id="iqShieldDark" x1="18" y1="18" x2="102" y2="112" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E3A8A" />
          <stop offset="55%" stopColor="#0F172A" />
          <stop offset="100%" stopColor="#0B1120" />
        </linearGradient>
        <linearGradient id="iqShieldLeft" x1="20" y1="26" x2="60" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id="iqGoldCrown" x1="36" y1="8" x2="84" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="48%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#EA580C" />
        </linearGradient>
        <linearGradient id="iqInnerRim" x1="60" y1="14" x2="60" y2="108" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#E2D6C3" stopOpacity="0.55" />
        </linearGradient>
        <filter id="iqPaperShadow" x="-15%" y="-12%" width="130%" height="136%">
          <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#0F172A" floodOpacity="0.24" />
        </filter>
      </defs>

      <g filter="url(#iqPaperShadow)">
        {/* Outer ivory paper-cut backing plate */}
        <path
          d="M60 11 L101 30 L95 79 L60 110 L25 79 L19 30 Z"
          fill="#FFFDF9"
        />

        {/* Main dark navy faceted shield crest */}
        <path
          d="M60 18 L94 34 L89 75 L60 102 L31 75 L26 34 Z"
          fill="url(#iqShieldDark)"
        />

        {/* Left faceted royal cobalt paper layer for 3D depth */}
        <path
          d="M60 18 L60 102 L31 75 L26 34 Z"
          fill="url(#iqShieldLeft)"
          opacity="0.92"
        />

        {/* Crisp inner crest highlight rim */}
        <path
          d="M60 22 L90 36 L85.5 73 L60 97 L34.5 73 L30 36 Z"
          stroke="url(#iqInnerRim)"
          strokeWidth="1.2"
          opacity="0.55"
        />

        {/* Top ascending golden crown / growth peak */}
        <path
          d="M60 4 L71 21 L84 14 L77 32 L43 32 L36 14 L49 21 Z"
          fill="url(#iqGoldCrown)"
          stroke="#FFFDF9"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Center geometric IQ diamond / arena spark */}
        <g transform="translate(0, 2)">
          {/* Vertical I bar */}
          <rect
            x="40"
            y="45"
            width="9"
            height="28"
            rx="4.5"
            fill="#FFFDF9"
          />
          <circle cx="44.5" cy="39" r="3.6" fill="#FDE047" />

          {/* Sculpted Q ring + ascending lightning/arrow tail */}
          <circle
            cx="68.5"
            cy="58.5"
            r="12"
            stroke="#FFFDF9"
            strokeWidth="7.5"
          />
          <path
            d="M72 64 L84 76"
            stroke="#F59E0B"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M75 67 L84 76"
            stroke="#FDE047"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
        </g>

        {/* Bottom micro chevron signaling upward career ascent */}
        <path
          d="M52 84 L60 79 L68 84"
          stroke="#FDE047"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.9"
        />
      </g>
    </svg>
  );
}
