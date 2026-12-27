import { motion } from 'framer-motion';
import { Coins, Crown, Medal, Trophy, XCircle, Zap } from 'lucide-react';
import type { LeaderboardEntryDTO } from '@cdc/shared';
import { cn, formatCredits } from '../../lib/cn';

interface LeaderboardTableProps {
  entries: LeaderboardEntryDTO[];
  highlightTeamId?: string | null;
  showRoom?: boolean;
}

function getRankStyle(rank: number) {
  if (rank === 1) {
    return {
      ring: 'border-amber-400/90 ring-2 ring-amber-300/75 shadow-[0_18px_36px_-12px_rgba(245,158,11,0.5),inset_0_1.5px_1px_rgba(255,255,255,0.95)]',
      badge: 'bg-gradient-to-br from-amber-300 via-amber-500 to-orange-600 text-white border-white',
      coinText: 'text-amber-700',
      tint: 'linear-gradient(145deg, rgba(255,251,235,0.9) 0%, rgba(254,243,199,0.62) 55%, rgba(255,255,255,0.78) 100%)',
      logoBg: 'bg-gradient-to-br from-amber-400 to-orange-600',
    };
  }
  if (rank === 2) {
    return {
      ring: 'border-slate-300/95 ring-1 ring-white/85 shadow-[0_14px_30px_-12px_rgba(51,65,85,0.34),inset_0_1.5px_1px_rgba(255,255,255,0.95)]',
      badge: 'bg-gradient-to-br from-slate-200 via-slate-400 to-slate-600 text-white border-white',
      coinText: 'text-slate-800',
      tint: 'linear-gradient(145deg, rgba(255,255,255,0.88) 0%, rgba(226,232,240,0.58) 55%, rgba(255,255,255,0.74) 100%)',
      logoBg: 'bg-gradient-to-br from-slate-500 to-slate-800',
    };
  }
  if (rank === 3) {
    return {
      ring: 'border-orange-300/90 ring-1 ring-orange-200/80 shadow-[0_14px_30px_-12px_rgba(194,65,12,0.34),inset_0_1.5px_1px_rgba(255,255,255,0.95)]',
      badge: 'bg-gradient-to-br from-orange-300 via-amber-600 to-amber-800 text-white border-white',
      coinText: 'text-orange-800',
      tint: 'linear-gradient(145deg, rgba(255,247,237,0.88) 0%, rgba(254,215,170,0.56) 55%, rgba(255,255,255,0.74) 100%)',
      logoBg: 'bg-gradient-to-br from-orange-500 to-amber-800',
    };
  }
  return {
    ring: 'border-white/80 shadow-[0_10px_24px_-12px_rgba(15,23,42,0.22),inset_0_1.5px_1px_rgba(255,255,255,0.9)]',
    badge: 'bg-slate-900 text-white border-white/80',
    coinText: 'text-slate-900',
    tint: 'linear-gradient(145deg, rgba(255,255,255,0.78) 0%, rgba(255,255,255,0.52) 55%, rgba(255,255,255,0.66) 100%)',
    logoBg: 'bg-gradient-to-br from-blue-600 to-slate-900',
  };
}

function LeaderboardTeamCard({
  row,
  tier,
  highlightSelf = false,
  showRoom = true,
}: {
  row: LeaderboardEntryDTO;
  tier: 'first' | 'podium' | 'standard';
  highlightSelf?: boolean;
  showRoom?: boolean;
}) {
  const st = getRankStyle(row.rank);
  const initials = row.teamName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  // Tuned compact dimensions so ALL 4 pyramid rows (10 cards) fit in one 1366x768 Chrome tab:
  // - #1: 256×106
  // - #2 & #3: 232×98
  // - #4–#10: strictly identical 216×92 across rows 3 & 4
  const sizeClass =
    tier === 'first'
      ? 'w-full sm:w-[256px] h-[106px] px-3 py-2'
      : tier === 'podium'
        ? 'w-full sm:w-[232px] h-[98px] px-2.5 py-1.5'
        : 'w-full sm:w-[216px] h-[92px] px-2.5 py-1.5';

  const logoSizeClass =
    tier === 'first'
      ? 'h-9 w-9 text-xs'
      : tier === 'podium'
        ? 'h-8 w-8 text-xs'
        : 'h-7 w-7 text-[11px]';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 14, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.3, delay: Math.min(row.rank * 0.035, 0.32) }}
      className={cn(
        'relative flex shrink-0 flex-col justify-between overflow-hidden rounded-2xl border backdrop-blur-md box-border transition-transform duration-200 hover:-translate-y-0.5',
        st.ring,
        highlightSelf && 'ring-2 ring-blue-500',
        sizeClass,
      )}
      style={{ background: st.tint }}
    >
      {/* Subtle top glass meniscus glint */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[6%] top-[1px] h-[34%] rounded-full"
        style={{
          background:
            'linear-gradient(180deg, rgba(255,255,255,0.68) 0%, rgba(255,255,255,0) 100%)',
        }}
      />

      {/* TOP: Rank Badge + Room Pill */}
      <div className="relative z-10 flex items-center justify-between gap-1.5">
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-extrabold leading-none shadow-sm',
            st.badge,
          )}
        >
          {row.rank === 1 ? (
            <Crown className="h-3 w-3" />
          ) : row.rank === 2 || row.rank === 3 ? (
            <Medal className="h-3 w-3" />
          ) : (
            <Trophy className="h-2.5 w-2.5 opacity-85" />
          )}
          #{row.rank}
        </span>

        {showRoom && (
          <span className="rounded-full border border-white/80 bg-white/65 px-2 py-0.5 font-mono text-[9px] font-bold uppercase leading-none tracking-wider text-slate-700 backdrop-blur-sm">
            {row.roomCode}
          </span>
        )}
      </div>

      {/* CENTER: Team Logo + Team Name + Coins */}
      <div className="relative z-10 flex min-w-0 items-center gap-2.5">
        {row.teamLogoUrl ? (
          <img
            src={row.teamLogoUrl}
            alt={`${row.teamName} logo`}
            className={cn(
              'shrink-0 rounded-xl border-2 border-white bg-slate-900 object-cover shadow-sm',
              logoSizeClass,
            )}
          />
        ) : (
          <div
            className={cn(
              'flex shrink-0 items-center justify-center rounded-xl border-2 border-white font-display font-extrabold text-white shadow-sm',
              st.logoBg,
              logoSizeClass,
            )}
          >
            {initials || 'T'}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <h3
            className={cn(
              'truncate font-display font-extrabold leading-tight tracking-tight text-slate-900',
              tier === 'first' ? 'text-base' : tier === 'podium' ? 'text-[15px]' : 'text-sm',
            )}
          >
            {row.teamName}
          </h3>
          <div className={cn('mt-0.5 flex items-center gap-1 font-mono font-extrabold leading-none', st.coinText)}>
            <Coins className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span className={cn('truncate', tier === 'first' ? 'text-lg' : tier === 'podium' ? 'text-base' : 'text-[15px]')}>
              {formatCredits(row.balance)}
            </span>
          </div>
        </div>
      </div>

      {/* BOTTOM: Left = Lifelines Used | Right = Wrong Answers */}
      <div className="relative z-10 flex items-center justify-between gap-1.5 border-t border-slate-900/10 pt-1.5">
        <span className="inline-flex items-center gap-1 rounded-full border border-white/80 bg-white/65 px-2 py-0.5 text-[10px] font-bold leading-none text-slate-800 shadow-sm">
          <Zap className="h-2.5 w-2.5 shrink-0 text-amber-600" />
          <span className="font-mono font-extrabold">{row.lifelinesUsed ?? 0}</span>
          <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-600">
            Lifelines
          </span>
        </span>

        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200/90 bg-rose-50/85 px-2 py-0.5 text-[10px] font-bold leading-none text-rose-800 shadow-sm">
          <XCircle className="h-2.5 w-2.5 shrink-0 text-rose-600" />
          <span className="font-mono font-extrabold">{row.wrong}</span>
          <span className="text-[9px] font-semibold uppercase tracking-wide text-rose-700">
            Wrong
          </span>
        </span>
      </div>
    </motion.div>
  );
}

export function LeaderboardTable({
  entries,
  highlightTeamId,
  showRoom = true,
}: LeaderboardTableProps) {
  const top10 = entries.slice(0, 10);

  if (top10.length === 0) {
    return (
      <div className="glass-panel rounded-3xl py-12 text-center text-sm font-semibold text-slate-700">
        No ranked teams yet.
      </div>
    );
  }

  // True 4-row Pyramid for Top 10 teams: 1 + 2 + 3 + 4 = 10
  const row1 = top10.slice(0, 1);  // #1 (apex)
  const row2 = top10.slice(1, 3);  // #2, #3
  const row3 = top10.slice(3, 6);  // #4, #5, #6
  const row4 = top10.slice(6, 10); // #7, #8, #9, #10

  return (
    <div className="flex flex-col items-center gap-2">
      {/* Row 1: #1 Apex */}
      {row1.length > 0 && (
        <div className="flex w-full flex-wrap justify-center gap-2.5">
          {row1.map((row) => (
            <LeaderboardTeamCard
              key={row.teamId}
              row={row}
              tier="first"
              showRoom={showRoom}
              highlightSelf={Boolean(highlightTeamId && row.teamId === highlightTeamId)}
            />
          ))}
        </div>
      )}

      {/* Row 2: #2 & #3 */}
      {row2.length > 0 && (
        <div className="flex w-full flex-wrap justify-center gap-2.5 sm:gap-4">
          {row2.map((row) => (
            <LeaderboardTeamCard
              key={row.teamId}
              row={row}
              tier="podium"
              showRoom={showRoom}
              highlightSelf={Boolean(highlightTeamId && row.teamId === highlightTeamId)}
            />
          ))}
        </div>
      )}

      {/* Row 3: #4, #5, #6 (exact equal size) */}
      {row3.length > 0 && (
        <div className="flex w-full flex-wrap justify-center gap-2.5">
          {row3.map((row) => (
            <LeaderboardTeamCard
              key={row.teamId}
              row={row}
              tier="standard"
              showRoom={showRoom}
              highlightSelf={Boolean(highlightTeamId && row.teamId === highlightTeamId)}
            />
          ))}
        </div>
      )}

      {/* Row 4: #7, #8, #9, #10 (exact equal size matching Row 3) */}
      {row4.length > 0 && (
        <div className="flex w-full flex-wrap justify-center gap-2.5">
          {row4.map((row) => (
            <LeaderboardTeamCard
              key={row.teamId}
              row={row}
              tier="standard"
              showRoom={showRoom}
              highlightSelf={Boolean(highlightTeamId && row.teamId === highlightTeamId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
