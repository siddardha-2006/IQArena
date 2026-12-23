import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Eye, EyeOff, KeyRound, X } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { PaperCutCareerBg } from '../../components/ui/PaperCutCareerBg';
import { UserReactivePaperLayer } from '../../components/ui/UserReactivePaperLayer';
import { IqArenaLogo } from '../../components/ui/IqArenaLogo';

const QUICK_ACCOUNTS = [
  { label: 'Super Admin', user: 'admin', pass: 'Admin@1234' },
  { label: 'Handler (Room A)', user: 'handler1', pass: 'Handler@1234' },
  { label: 'Team 1 (Room A)', user: 'team1', pass: 'Team@1234' },
  { label: 'Team 2 (Room A)', user: 'team2', pass: 'Team@1234' },
];

const GLASS_MORPH_SPRING = {
  type: 'spring' as const,
  stiffness: 190,
  damping: 24,
  mass: 0.95,
};

const FIELD_EASE = [0.22, 1, 0.36, 1] as const;

export function LoginPage() {
  const login = useAuthStore((s) => s.login);
  const error = useAuthStore((s) => s.error);
  const [expanded, setExpanded] = useState(false);
  const [rippleKey, setRippleKey] = useState(0);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedQuickUser, setSelectedQuickUser] = useState<string | null>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const glassRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!expanded) return;
    const focusTimer = window.setTimeout(() => usernameRef.current?.focus(), 320);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleToggle(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [expanded]);

  const handleToggle = (next: boolean) => {
    setRippleKey((k) => k + 1);
    setExpanded(next);
  };

  const handleGlassPointerMove = (e: ReactMouseEvent<HTMLDivElement>) => {
    const el = glassRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100;
    const y = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 100;
    el.style.setProperty('--glass-mx', `${x}%`);
    el.style.setProperty('--glass-my', `${y}%`);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await login(username, password);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center overflow-hidden px-4">
      <PaperCutCareerBg />
      <UserReactivePaperLayer />

      {/* Top center brand ONLY */}
      <motion.header
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: FIELD_EASE }}
        className="relative z-10 flex flex-col items-center pt-9 text-center sm:pt-12"
      >
        <IqArenaLogo size={82} className="h-[78px] w-[78px] sm:h-[92px] sm:w-[92px]" />
        <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-slate-900 drop-shadow-[0_2px_0_rgba(255,253,249,0.92)] sm:text-6xl">
          IQ Arena
        </h1>
        <p className="mt-1.5 text-xs font-bold uppercase tracking-[0.22em] text-slate-700 drop-shadow-[0_1px_0_rgba(255,253,249,0.9)] sm:text-sm">
          By Career Development Club
        </p>
      </motion.header>

      {/* Center morphing Liquid Glass stage */}
      <main className="relative z-10 flex w-full flex-1 items-center justify-center pb-24 pt-6 sm:pb-32">
        <div className="relative flex items-center justify-center">
          {/* Ambient optical bloom behind the liquid glass */}
          <motion.div
            aria-hidden="true"
            animate={{
              opacity: expanded ? 0.55 : 0.28,
              scale: expanded ? 1.18 : 0.92,
            }}
            transition={{ duration: 0.7, ease: FIELD_EASE }}
            className="pointer-events-none absolute -inset-8 rounded-full blur-2xl"
            style={{
              background:
                'radial-gradient(circle, rgba(255,255,255,0.68) 0%, rgba(186,230,253,0.34) 45%, rgba(254,215,170,0.22) 70%, transparent 100%)',
            }}
          />

          {/* Liquid droplet shockwave ring emitted on open / close */}
          <AnimatePresence>
            {rippleKey > 0 && (
              <motion.span
                key={rippleKey}
                aria-hidden="true"
                initial={{ opacity: 0.72, scale: expanded ? 0.85 : 1.15 }}
                animate={{ opacity: 0, scale: expanded ? 1.65 : 0.72 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.75, ease: FIELD_EASE }}
                className="pointer-events-none absolute inset-0 border border-white/80 shadow-[0_0_24px_rgba(255,255,255,0.6)]"
                style={{ borderRadius: expanded ? 38 : 999 }}
              />
            )}
          </AnimatePresence>

          {/* Single continuous liquid glass shell that morphs seamlessly between pill and card */}
          <motion.div
            ref={glassRef}
            layout
            data-expanded={expanded ? 'true' : 'false'}
            onMouseMove={handleGlassPointerMove}
            initial={false}
            animate={{
              borderRadius: expanded ? 32 : 999,
              scale: 1,
            }}
            whileHover={!expanded ? { scale: 1.045 } : undefined}
            whileTap={!expanded ? { scale: 0.975 } : undefined}
            transition={{
              layout: GLASS_MORPH_SPRING,
              borderRadius: { duration: 0.52, ease: FIELD_EASE },
              scale: { type: 'spring', stiffness: 360, damping: 24 },
            }}
            style={{
              // Default specular reflection position
              ['--glass-mx' as string]: '28%',
              ['--glass-my' as string]: '18%',
            }}
            className={`liquid-glass-surface select-none ${
              expanded
                ? 'w-[min(92vw,408px)] p-6 sm:p-7'
                : 'h-[62px] w-[220px] cursor-pointer'
            }`}
            onClick={!expanded ? () => handleToggle(true) : undefined}
            role={!expanded ? 'button' : undefined}
            tabIndex={!expanded ? 0 : undefined}
            aria-expanded={expanded}
            aria-label={!expanded ? 'Sign In' : undefined}
            onKeyDown={
              !expanded
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggle(true);
                    }
                  }
                : undefined
            }
          >
            {/* Curved liquid glass top meniscus highlight */}
            <motion.span
              aria-hidden="true"
              animate={{
                height: expanded ? '22%' : '48%',
                borderRadius: expanded ? 26 : 999,
              }}
              transition={{ duration: 0.45, ease: FIELD_EASE }}
              className="pointer-events-none absolute inset-x-[6%] top-[2px]"
              style={{
                background:
                  'linear-gradient(180deg, rgba(255,255,255,0.64) 0%, rgba(255,255,255,0.12) 60%, rgba(255,255,255,0) 100%)',
              }}
            />

            {/* Interactive cursor-following pearlescent refraction spot */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(260px circle at var(--glass-mx, 28%) var(--glass-my, 18%), rgba(255,255,255,0.44), rgba(186,230,253,0.14) 38%, transparent 72%)',
              }}
            />

            {/* Subtle chromatic caustic rim along bottom edge */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-[12%] bottom-[1px] h-[14px] rounded-full blur-[5px]"
              style={{
                background:
                  'linear-gradient(90deg, rgba(56,189,248,0.34), rgba(255,255,255,0.42), rgba(251,146,60,0.34))',
              }}
            />

            {/* Gentle sweeping liquid sheen across glass */}
            <span
              aria-hidden="true"
              className="liquid-glass-sheen pointer-events-none absolute inset-y-[-20%] w-[36%] bg-gradient-to-r from-transparent via-white/45 to-transparent"
            />

            {/* Continuous overlapping interior morph — no awkward blank pause */}
            <AnimatePresence initial={false} mode="popLayout">
              {!expanded ? (
                <motion.div
                  key="glass-trigger"
                  initial={{ opacity: 0, scale: 0.92, filter: 'blur(4px)' }}
                  animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, scale: 1.08, filter: 'blur(6px)' }}
                  transition={{ duration: 0.24, ease: FIELD_EASE }}
                  className="relative z-10 flex h-full w-full items-center justify-center gap-2.5"
                >
                  <span className="font-display text-lg font-bold tracking-wide text-slate-900 drop-shadow-[0_1px_1px_rgba(255,255,255,0.85)]">
                    Sign In
                  </span>
                  <ArrowRight className="h-[18px] w-[18px] text-slate-900 drop-shadow-[0_1px_1px_rgba(255,255,255,0.85)]" />
                </motion.div>
              ) : (
                <motion.div
                  key="glass-form"
                  initial={{ opacity: 0, y: 12, filter: 'blur(6px)' }}
                  animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, y: -8, scale: 0.96, filter: 'blur(5px)' }}
                  transition={{ duration: 0.34, delay: 0.08, ease: FIELD_EASE }}
                  className="relative z-10 select-text"
                >
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3, delay: 0.1, ease: FIELD_EASE }}
                    className="mb-5 flex items-center justify-between"
                  >
                    <h2 className="font-display text-2xl font-bold text-slate-900 drop-shadow-[0_1px_0_rgba(255,255,255,0.75)]">
                      Sign In
                    </h2>
                    <button
                      type="button"
                      onClick={() => handleToggle(false)}
                      aria-label="Close sign in"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/70 bg-white/35 text-slate-800 shadow-sm backdrop-blur-sm transition hover:bg-white/65 hover:text-slate-950 focus:outline-none focus:ring-2 focus:ring-arena-primary/35"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </motion.div>

                  <form onSubmit={handleSubmit} className="space-y-4">
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: 0.14, ease: FIELD_EASE }}
                    >
                      <label
                        htmlFor="login-username"
                        className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-900/85"
                      >
                        Username
                      </label>
                      <input
                        id="login-username"
                        ref={usernameRef}
                        type="text"
                        required
                        autoComplete="username"
                        value={username}
                        onChange={(e) => {
                          setUsername(e.target.value);
                          setSelectedQuickUser(null);
                        }}
                        placeholder="Username"
                        className="liquid-glass-input w-full rounded-2xl px-4 py-2.5 text-sm font-semibold text-slate-900 placeholder-slate-600/70 outline-none transition"
                      />
                    </motion.div>

                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: 0.19, ease: FIELD_EASE }}
                    >
                      <label
                        htmlFor="login-password"
                        className="mb-1.5 block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-900/85"
                      >
                        Password
                      </label>
                      <div className="relative">
                        <input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            setSelectedQuickUser(null);
                          }}
                          placeholder="Password"
                          className="liquid-glass-input w-full rounded-2xl py-2.5 pl-4 pr-11 text-sm font-semibold text-slate-900 placeholder-slate-600/70 outline-none transition"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          title={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded-xl p-1.5 text-slate-700 transition hover:bg-white/60 hover:text-slate-950 focus:outline-none focus:ring-2 focus:ring-arena-primary/35"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </motion.div>

                    {error && (
                      <motion.div
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="rounded-2xl border border-rose-300/80 bg-rose-50/85 px-3.5 py-2.5 text-xs font-bold text-rose-800 backdrop-blur-sm"
                      >
                        {error}
                      </motion.div>
                    )}

                    <motion.button
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: 0.24, ease: FIELD_EASE }}
                      whileHover={{ scale: 1.015 }}
                      whileTap={{ scale: 0.985 }}
                      type="submit"
                      disabled={submitting}
                      className="mt-1 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/40 bg-slate-900/90 px-5 py-3 text-sm font-bold tracking-wide text-white shadow-[0_12px_24px_-8px_rgba(15,23,42,0.5),inset_0_1px_0_rgba(255,255,255,0.28)] backdrop-blur-md transition hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting ? 'Signing In...' : 'Sign In'}
                      <ArrowRight className="h-4 w-4" />
                    </motion.button>
                  </form>

                  {/* Sample credentials auto-fill chips inside the evolved glass card */}
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.32, delay: 0.29, ease: FIELD_EASE }}
                    className="mt-5 border-t border-white/55 pt-4"
                  >
                    <p className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-900/75">
                      <KeyRound className="h-3 w-3" />
                      Sample Credentials
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {QUICK_ACCOUNTS.map((acc) => {
                        const isPicked = selectedQuickUser === acc.user;
                        return (
                          <motion.button
                            key={acc.user}
                            type="button"
                            whileHover={{ y: -1, scale: 1.02 }}
                            whileTap={{ scale: 0.97 }}
                            onClick={() => {
                              setUsername(acc.user);
                              setPassword(acc.pass);
                              setSelectedQuickUser(acc.user);
                            }}
                            className={`rounded-xl border px-3 py-2 text-left text-xs backdrop-blur-sm transition ${
                              isPicked
                                ? 'border-arena-primary/80 bg-white/75 text-slate-950 shadow-[0_4px_12px_-4px_rgba(37,99,235,0.35)]'
                                : 'border-white/65 bg-white/35 text-slate-900 hover:border-white hover:bg-white/60'
                            }`}
                          >
                            <span className="block font-bold leading-tight">{acc.label}</span>
                            <span className="font-mono text-[10px] text-slate-700">{acc.user}</span>
                          </motion.button>
                        );
                      })}
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
