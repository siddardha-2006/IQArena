import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { Clock } from 'lucide-react';
import { cn } from '../../lib/cn';

interface CountdownTimerProps {
  deadlineAt: string;
  durationSeconds: number;
  clockOffsetMs: number;
  isPaused?: boolean;
  compact?: boolean;
}

export function CountdownTimer({
  deadlineAt,
  durationSeconds,
  clockOffsetMs,
  isPaused = false,
  compact = false,
}: CountdownTimerProps) {
  const [remainingMs, setRemainingMs] = useState(() =>
    Math.max(0, new Date(deadlineAt).getTime() - (Date.now() + clockOffsetMs)),
  );
  const pulseRef = useRef<HTMLDivElement>(null);
  const lastSecRef = useRef<number>(-1);

  useEffect(() => {
    if (isPaused) return;
    const tick = () => {
      const serverNow = Date.now() + clockOffsetMs;
      const ms = Math.max(0, new Date(deadlineAt).getTime() - serverNow);
      setRemainingMs(ms);
    };
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [deadlineAt, clockOffsetMs, isPaused]);

  const seconds = Math.ceil(remainingMs / 1000);
  const totalMs = Math.max(1000, durationSeconds * 1000);
  const pct = Math.min(100, Math.max(0, (remainingMs / totalMs) * 100));
  const isCritical = seconds <= 10 && !isPaused;
  const isWarn = seconds <= 20 && seconds > 10 && !isPaused;

  useEffect(() => {
    if (isCritical && seconds !== lastSecRef.current && pulseRef.current) {
      lastSecRef.current = seconds;
      gsap.fromTo(
        pulseRef.current,
        { scale: 1.07 },
        { scale: 1, duration: 0.35, ease: 'power2.out' },
      );
    }
  }, [isCritical, seconds]);

  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  if (compact) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-xs font-bold backdrop-blur-sm shadow-sm',
          isPaused
            ? 'border-amber-300/90 bg-amber-100/90 text-amber-950'
            : isCritical
              ? 'border-rose-300/90 bg-rose-100/90 text-rose-800'
              : isWarn
                ? 'border-orange-300/90 bg-orange-100/90 text-orange-900'
                : 'border-white/80 bg-white/85 text-slate-900',
        )}
      >
        <Clock className="h-3 w-3" />
        {isPaused ? 'PAUSED' : `${mm}:${ss}`}
      </span>
    );
  }

  return (
    <div
      ref={pulseRef}
      className={cn(
        'rounded-2xl border px-4 py-3 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_10px_22px_-12px_rgba(15,23,42,0.2)] transition-colors',
        isPaused
          ? 'border-amber-300/80 bg-amber-50/75'
          : isCritical
            ? 'border-rose-400/85 bg-rose-50/75'
            : isWarn
              ? 'border-orange-300/85 bg-orange-50/75'
              : 'border-white/80 bg-white/55',
      )}
    >
      <div className="flex items-center justify-between gap-4">
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-700">
          <Clock className="h-3.5 w-3.5" />
          {isPaused ? 'Timer Paused' : 'Time Remaining'}
        </span>
        <span
          className={cn(
            'font-mono text-2xl font-bold tracking-tight',
            isPaused
              ? 'text-amber-900'
              : isCritical
                ? 'text-rose-700'
                : isWarn
                  ? 'text-orange-700'
                  : 'text-slate-900',
          )}
        >
          {mm}:{ss}
        </span>
      </div>
      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/55 ring-1 ring-inset ring-slate-900/10">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-100',
            isPaused
              ? 'bg-amber-500'
              : isCritical
                ? 'bg-rose-600'
                : isWarn
                  ? 'bg-orange-600'
                  : 'bg-arena-primary',
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
