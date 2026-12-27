import type { ReactNode } from 'react';
import type { Stage } from '@cdc/shared';
import { LogOut, Volume2, VolumeX, Wifi, WifiOff } from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { useGameStore } from '../stores/gameStore';
import { useSfxMuted } from '../lib/soundEffects';
import { Badge, Button } from '../components/ui/Primitives';
import { PaperCutTeamBg } from '../components/ui/PaperCutTeamBg';
import { PaperCutHandlerBg } from '../components/ui/PaperCutHandlerBg';
import { PaperCutAdminBg } from '../components/ui/PaperCutAdminBg';
import { PaperCutLeaderboardBg } from '../components/ui/PaperCutLeaderboardBg';
import { PaperCutWaitingBg } from '../components/ui/PaperCutWaitingBg';
import { UserReactivePaperLayer } from '../components/ui/UserReactivePaperLayer';
import { IqArenaLogo } from '../components/ui/IqArenaLogo';

interface AppShellProps {
  title: string;
  subtitle?: string;
  stage?: Stage;
  logoUrl?: string;
  background?: 'default' | 'leaderboard' | 'waiting';
  alignTop?: boolean;
  headerRight?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  title,
  subtitle,
  stage,
  logoUrl,
  background = 'default',
  alignTop = false,
  headerRight,
  children,
}: AppShellProps) {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const connected = useGameStore((s) => s.connected);
  const [sfxMuted, toggleSfx] = useSfxMuted();

  const roleTone =
    user?.role === 'ADMIN' ? 'purple' : user?.role === 'HANDLER' ? 'accent' : 'primary';
  const bgVariant =
    user?.role === 'HANDLER' ? 'handler' : user?.role === 'TEAM' ? 'team' : 'default';

  return (
    <div
      data-stage={stage}
      className="relative flex min-h-screen flex-col arena-grid-bg overflow-x-hidden"
    >
      {background === 'leaderboard' ? (
        <PaperCutLeaderboardBg />
      ) : background === 'waiting' ? (
        <>
          <PaperCutWaitingBg />
          <UserReactivePaperLayer variant="team" stage={stage} />
        </>
      ) : bgVariant === 'team' ? (
        <>
          <PaperCutTeamBg stage={stage} />
          <UserReactivePaperLayer variant="team" stage={stage} />
        </>
      ) : bgVariant === 'handler' ? (
        <>
          <PaperCutHandlerBg stage={stage} />
          <UserReactivePaperLayer variant="handler" stage={stage} />
        </>
      ) : (
        <PaperCutAdminBg />
      )}

      {/* Subtle tactile paper-grain texture matching Sign-In craft */}
      <svg
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] h-full w-full opacity-[0.035] mix-blend-multiply"
      >
        <filter id="shell-paper-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#shell-paper-grain)" />
      </svg>

      {/* Floating translucent liquid-glass header bar */}
      <header
        data-quake-header-root
        className="sticky top-0 z-30 px-3 pt-2 sm:px-5 [@media(min-height:760px)]:pt-6 [@media(min-height:900px)]:pt-10"
      >
        <div
          className="liquid-glass-nav relative mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2 sm:px-4"
        >
          {/* Curved top glass meniscus glint */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-[4%] top-[1px] h-[38%] overflow-hidden rounded-full"
            style={{
              background:
                'linear-gradient(180deg, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0) 100%)',
            }}
          />

          <div className="relative z-10 flex items-center gap-2.5">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={`${title} logo`}
                className="h-9 w-9 shrink-0 rounded-xl border border-white/80 bg-slate-900 object-cover shadow-md"
              />
            ) : (
              <IqArenaLogo size={36} className="shrink-0" />
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="font-display text-base font-bold leading-tight tracking-tight text-slate-900 drop-shadow-[0_1px_0_rgba(255,255,255,0.8)]">
                  {title}
                </span>
                {user && <Badge tone={roleTone}>{user.role}</Badge>}
              </div>
              {subtitle && (
                <p className="text-[11px] font-medium leading-tight text-slate-700">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="relative z-10 flex flex-wrap items-center gap-2">
            {headerRight}
            <button
              type="button"
              onClick={toggleSfx}
              aria-label={sfxMuted ? 'Unmute game sound effects' : 'Mute game sound effects'}
              title={sfxMuted ? 'Sound effects muted (click to unmute)' : 'Sound effects on (click to mute)'}
              className="liquid-glass-pill inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-800 transition hover:bg-white/65"
            >
              {sfxMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-rose-600" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-emerald-700" />
              )}
            </button>
            <div
              className="liquid-glass-pill hidden items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold sm:inline-flex"
              title="Real-time Socket.IO connection status"
            >
              {connected ? (
                <>
                  <Wifi className="h-3.5 w-3.5 text-emerald-600" />
                  <span className="text-emerald-800">Live</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5 text-amber-600" />
                  <span className="text-amber-800">Syncing</span>
                </>
              )}
            </div>
            {user && (
              <Button variant="secondary" size="sm" onClick={logout}>
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      <main
        data-quake-shell
        className={`relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col px-3.5 py-3.5 sm:px-5 sm:py-4 ${
          alignTop ? 'justify-start' : 'justify-center'
        }`}
      >
        {children}
      </main>
    </div>
  );
}
