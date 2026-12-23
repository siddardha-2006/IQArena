import { motion } from 'framer-motion';
import { Check, FastForward, X } from 'lucide-react';
import type { AttemptStatus, Stage } from '@cdc/shared';
import { cn } from '../../lib/cn';

const STAGE_BOX_THEME: Record<
  Stage,
  { body: string; base: string; lid: string; lidBorder: string; ribbonTint: string }
> = {
  // Sky/Ocean Blue so Easy NEVER clashes with green (emerald) ✓ correct boxes!
  EASY: {
    body: 'radial-gradient(circle at 24% 18%, #7DD3FC 0%, #0EA5E9 42%, #0284C7 74%, #0C4A6E 100%)',
    base: '#0C4A6E',
    lid: 'linear-gradient(180deg, #BAE6FD 0%, #38BDF8 32%, #0284C7 100%)',
    lidBorder: 'border-sky-950/50',
    ribbonTint: 'border-sky-200/50',
  },
  // Deep Royal Indigo
  MEDIUM: {
    body: 'radial-gradient(circle at 24% 18%, #818CF8 0%, #4F46E5 44%, #3730A3 74%, #1E1B4B 100%)',
    base: '#1E1B4B',
    lid: 'linear-gradient(180deg, #A5B4FC 0%, #6366F1 32%, #3730A3 100%)',
    lidBorder: 'border-indigo-950/50',
    ribbonTint: 'border-indigo-200/45',
  },
  // Deep Burnt Copper-Orange (distinct from amber ↷ skipped boxes)
  HARD: {
    body: 'radial-gradient(circle at 24% 18%, #FB923C 0%, #EA580C 44%, #C2410C 76%, #7C2D12 100%)',
    base: '#431407',
    lid: 'linear-gradient(180deg, #FDBA74 0%, #F97316 35%, #C2410C 100%)',
    lidBorder: 'border-orange-950/50',
    ribbonTint: 'border-orange-200/50',
  },
  // Deep Regal Maroon (velvety dark wine so it stays distinct from bright crimson ✕ wrong boxes)
  VERY_HARD: {
    body: 'radial-gradient(circle at 24% 18%, #B23A48 0%, #800020 44%, #5C0A1B 76%, #33040E 100%)',
    base: '#2D030C',
    lid: 'linear-gradient(180deg, #C75D6B 0%, #9F1D35 35%, #6E0C22 100%)',
    lidBorder: 'border-red-950/60',
    ribbonTint: 'border-amber-200/45',
  },
  // Wildcard Royal Electric Violet
  TRICK_OR_TREAT: {
    body: 'radial-gradient(circle at 24% 18%, #C4B5FD 0%, #7C3AED 44%, #6D28D9 74%, #2E1065 100%)',
    base: '#2E1065',
    lid: 'linear-gradient(180deg, #DDD6FE 0%, #8B5CF6 35%, #6D28D9 100%)',
    lidBorder: 'border-purple-950/50',
    ribbonTint: 'border-purple-200/45',
  },
};

interface GiftBoxTileProps {
  order: number;
  index: number;
  stage: Stage;
  status: 'AVAILABLE' | AttemptStatus;
  canClick: boolean;
  onClick: () => void;
}

export function GiftBoxTile({ order, index, stage, status, canClick, onClick }: GiftBoxTileProps) {
  const boxTheme = STAGE_BOX_THEME[stage];
  const isAvailable = status === 'AVAILABLE';
  const isCorrect = status === 'ANSWERED_CORRECT';
  const isWrong = status === 'ANSWERED_WRONG' || status === 'EXPIRED';
  const isSkipped = status === 'SKIPPED';
  const jiggleClass = index % 2 === 0 ? 'tile-jiggle-a' : 'tile-jiggle-b';
  const delaySec = `${((index * 0.37) % 3.2).toFixed(2)}s`;

  if (!isAvailable) {
    const faceGradient = isCorrect
      ? 'linear-gradient(155deg, #34D399 0%, #059669 52%, #065F46 100%)'
      : isSkipped
        ? 'linear-gradient(155deg, #FCD34D 0%, #D97706 55%, #92400E 100%)'
        : 'linear-gradient(155deg, #FB7185 0%, #E11D48 55%, #881337 100%)';

    const rimShadow = isCorrect
      ? '0 6px 0 #064E3B, 0 12px 18px -6px rgba(6, 78, 59, 0.42), inset 0 1px 1px rgba(255,255,255,0.55)'
      : isSkipped
        ? '0 6px 0 #78350F, 0 12px 18px -6px rgba(120, 53, 15, 0.38), inset 0 1px 1px rgba(255,255,255,0.6)'
        : '0 6px 0 #4C0519, 0 12px 18px -6px rgba(136, 19, 55, 0.42), inset 0 1px 1px rgba(255,255,255,0.5)';

    return (
      <div className="relative pt-2 pb-1.5" style={{ perspective: '520px' }}>
        <button
          type="button"
          disabled
          aria-label={`Question ${order} ${status}`}
          style={{
            background: faceGradient,
            boxShadow: rimShadow,
            animationDelay: delaySec,
          }}
          className={cn(
            'relative aspect-square w-full flex items-center justify-center rounded-2xl border border-white/30 text-white cursor-not-allowed select-none',
            jiggleClass,
          )}
        >
          {/* Specular gloss highlight */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-2 top-1.5 h-1/3 rounded-t-xl"
            style={{
              background:
                'linear-gradient(180deg, rgba(255,255,255,0.34) 0%, rgba(255,255,255,0) 100%)',
            }}
          />
          <span className="relative z-10 flex h-10 w-10 items-center justify-center rounded-full bg-white/20 shadow-[inset_0_2px_4px_rgba(0,0,0,0.2)] backdrop-blur-[1px]">
            {isCorrect ? (
              <Check className="h-6 w-6 stroke-[3.5] drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)]" />
            ) : isSkipped ? (
              <FastForward className="h-5 w-5 drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)]" />
            ) : (
              <X className="h-6 w-6 stroke-[3.5] drop-shadow-[0_2px_2px_rgba(0,0,0,0.35)]" />
            )}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div
      className="group relative pt-3 pb-2"
      style={{ perspective: '600px' }}
    >
      {/* Realistic soft floor contact shadow */}
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute bottom-0.5 left-[10%] right-[10%] h-2.5 rounded-full blur-[5px] transition-all duration-200',
          canClick
            ? 'bg-slate-900/35 group-hover:scale-90 group-hover:opacity-60'
            : 'bg-slate-900/25',
        )}
      />

      <motion.button
        type="button"
        disabled={!canClick}
        onClick={onClick}
        aria-label={`Mystery Gift Box Question ${order}`}
        whileHover={
          canClick
            ? {
                y: -6,
                rotateX: 10,
                rotateY: index % 2 === 0 ? -8 : 8,
                scale: 1.07,
              }
            : undefined
        }
        whileTap={canClick ? { y: -1, scale: 0.96 } : undefined}
        transition={{ type: 'spring', stiffness: 320, damping: 18 }}
        style={{
          animationDelay: delaySec,
          transformStyle: 'preserve-3d',
        }}
        className={cn(
          'relative block aspect-square w-full overflow-visible rounded-2xl focus:outline-none focus:ring-2 focus:ring-blue-500/60',
          jiggleClass,
          canClick ? 'cursor-pointer' : 'cursor-not-allowed opacity-92',
        )}
      >
        {/* 3D Sculpted Satin Bow sitting ON TOP of the lid */}
        <svg
          aria-hidden="true"
          viewBox="0 0 80 34"
          className="pointer-events-none absolute -top-3.5 left-1/2 z-30 h-[42%] w-[78%] -translate-x-1/2 overflow-visible drop-shadow-[0_3px_3px_rgba(15,23,42,0.42)]"
        >
          <defs>
            <linearGradient id={`bow-gold-l-${order}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="45%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>
            <linearGradient id={`bow-gold-r-${order}`} x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FEF9C3" />
              <stop offset="45%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#78350F" />
            </linearGradient>
            <radialGradient id={`bow-knot-${order}`} cx="38%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#FEF9C3" />
              <stop offset="55%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#92400E" />
            </radialGradient>
          </defs>

          {/* Left ribbon tail */}
          <path
            d="M36 22 C28 24, 21 29, 16 33 L24 31 L27 35 C30 30, 34 26, 38 24 Z"
            fill={`url(#bow-gold-l-${order})`}
          />
          {/* Right ribbon tail */}
          <path
            d="M44 22 C52 24, 59 29, 64 33 L56 31 L53 35 C50 30, 46 26, 42 24 Z"
            fill={`url(#bow-gold-r-${order})`}
          />
          {/* Back inner loop shadows */}
          <ellipse cx="26" cy="18" rx="11" ry="6" fill="#78350F" opacity="0.55" />
          <ellipse cx="54" cy="18" rx="11" ry="6" fill="#78350F" opacity="0.55" />
          {/* Left sculpted bow loop */}
          <path
            d="M38 19 C24 3, 6 6, 9 19 C11 26, 28 25, 38 21 Z"
            fill={`url(#bow-gold-l-${order})`}
            stroke="#92400E"
            strokeWidth="0.8"
          />
          <path
            d="M34 17 C24 8, 13 9, 13 15"
            fill="none"
            stroke="#FEF9C3"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.7"
          />
          {/* Right sculpted bow loop */}
          <path
            d="M42 19 C56 3, 74 6, 71 19 C69 26, 52 25, 42 21 Z"
            fill={`url(#bow-gold-r-${order})`}
            stroke="#78350F"
            strokeWidth="0.8"
          />
          <path
            d="M46 17 C56 8, 67 9, 67 15"
            fill="none"
            stroke="#FEF9C3"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.7"
          />
          {/* Center glossy knot */}
          <rect
            x="33"
            y="12"
            width="14"
            height="12"
            rx="5"
            fill={`url(#bow-knot-${order})`}
            stroke="#92400E"
            strokeWidth="0.8"
          />
        </svg>

        {/* 3D BOX BODY (with directional key light & thick beveled base) */}
        <span
          aria-hidden="true"
          className={cn(
            'relative block h-full w-full overflow-hidden rounded-xl border',
            boxTheme.ribbonTint,
          )}
          style={{
            background: boxTheme.body,
            boxShadow: `0 7px 0 ${boxTheme.base}, 0 14px 22px -8px rgba(15, 23, 42, 0.46), inset 0 1px 1px rgba(255,255,255,0.55), inset -6px 0 14px rgba(15,23,42,0.28), inset 3px 0 8px rgba(255,255,255,0.28)`,
          }}
        >
          {/* Subtle diagonal foil paper sheen */}
          <span
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              background:
                'linear-gradient(125deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0) 36%, rgba(255,255,255,0.12) 55%, rgba(0,0,0,0.16) 100%)',
            }}
          />

          {/* Metallic Satin Vertical Ribbon */}
          <span
            className="pointer-events-none absolute inset-y-0 left-1/2 w-[18%] -translate-x-1/2"
            style={{
              background:
                'linear-gradient(90deg, #B45309 0%, #F59E0B 20%, #FEF08A 46%, #F59E0B 78%, #92400E 100%)',
              boxShadow: '-2px 0 4px rgba(15,23,42,0.28), 2px 0 4px rgba(15,23,42,0.28)',
            }}
          />

          {/* Metallic Satin Horizontal Ribbon */}
          <span
            className="pointer-events-none absolute inset-x-0 top-[56%] h-[17%] -translate-y-1/2"
            style={{
              background:
                'linear-gradient(180deg, #B45309 0%, #F59E0B 22%, #FEF08A 48%, #F59E0B 78%, #92400E 100%)',
              boxShadow: '0 -2px 4px rgba(15,23,42,0.24), 0 3px 5px rgba(15,23,42,0.32)',
            }}
          />

          {/* Raised 3D LID overhanging the body with realistic cast shadow */}
          <span
            className={cn(
              'pointer-events-none absolute inset-x-0 top-0 h-[28%] border-b',
              boxTheme.lidBorder,
            )}
            style={{
              background: boxTheme.lid,
              boxShadow:
                '0 4px 6px rgba(15,23,42,0.42), inset 0 1px 1px rgba(255,255,255,0.65)',
            }}
          >
            {/* Vertical ribbon segment wrapping across the lid */}
            <span
              className="absolute inset-y-0 left-1/2 w-[18%] -translate-x-1/2"
              style={{
                background:
                  'linear-gradient(90deg, #D97706 0%, #FBBF24 22%, #FEF9C3 48%, #F59E0B 78%, #B45309 100%)',
              }}
            />
          </span>

          {/* Embossed ivory/gold wax-seal medallion with crisp '?' */}
          <span
            className="pointer-events-none absolute left-1/2 top-[56%] z-20 flex h-[44%] w-[44%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-amber-200 font-display text-sm sm:text-base font-extrabold text-[#0F172A] transition-transform duration-200 group-hover:scale-110"
            style={{
              background:
                'radial-gradient(circle at 32% 28%, #FFFFFF 0%, #FEF9C3 62%, #FCD34D 100%)',
              boxShadow:
                '0 4px 8px rgba(15,23,42,0.42), inset 0 -2px 3px rgba(180,83,9,0.28), inset 0 1px 2px rgba(255,255,255,0.9)',
            }}
          >
            ?
          </span>

          {/* Bright hover rim sheen */}
          {canClick && (
            <span
              className="pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-200 group-hover:opacity-100"
              style={{
                boxShadow: 'inset 0 0 0 2px rgba(254, 240, 138, 0.85)',
              }}
            />
          )}
        </span>
      </motion.button>
    </div>
  );
}
