import { AnimatePresence, motion } from 'framer-motion';
import { FastForward, Percent, Timer } from 'lucide-react';
import type { LifelineType } from '@cdc/shared';
import { cn } from '../../lib/cn';

export interface LiveLifelineAlert {
  key: string;
  attemptId: string;
  teamId: string;
  teamName: string;
  type: LifelineType;
  extraTimeSeconds?: number;
}

export function LifelineAlertPill({
  alert,
  className,
}: {
  alert: LiveLifelineAlert | null;
  className?: string;
}) {
  const meta =
    alert?.type === 'FIFTY_FIFTY'
      ? {
          label: '50-50',
          detail: '2 wrong options removed',
          icon: Percent,
          container: 'border-violet-300/90 bg-violet-50/90 text-violet-950',
          iconBg: 'bg-violet-600 text-white',
          dot: 'bg-violet-500',
          sheen: 'via-violet-200/70',
        }
      : alert?.type === 'EXTRA_TIME'
        ? {
            label:
              alert.extraTimeSeconds && alert.extraTimeSeconds > 0
                ? `Extra Time (+${alert.extraTimeSeconds}s)`
                : 'Extra Time',
            detail: 'Timer extended',
            icon: Timer,
            container: 'border-orange-300/90 bg-orange-50/90 text-orange-950',
            iconBg: 'bg-orange-500 text-white',
            dot: 'bg-orange-500',
            sheen: 'via-orange-200/70',
          }
        : {
            label: 'Skip Question',
            detail: 'Full stake refunded',
            icon: FastForward,
            container: 'border-rose-300/90 bg-rose-50/90 text-rose-950',
            iconBg: 'bg-rose-600 text-white',
            dot: 'bg-rose-500',
            sheen: 'via-rose-200/70',
          };

  const Icon = meta.icon;

  return (
    <AnimatePresence mode="wait">
      {alert && (
        <motion.div
          key={alert.key}
          initial={{ opacity: 0, y: 10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          role="status"
          aria-live="polite"
          className={cn(
            'relative inline-flex max-w-full items-center gap-2.5 overflow-hidden rounded-2xl border px-3.5 py-2 shadow-[0_8px_20px_-10px_rgba(15,23,42,0.28)] backdrop-blur-md',
            meta.container,
            className,
          )}
        >
          {/* Minimal one-shot light sweep on activation */}
          <motion.span
            aria-hidden="true"
            initial={{ x: '-130%' }}
            animate={{ x: '230%' }}
            transition={{ duration: 0.85, ease: [0.22, 1, 0.36, 1] }}
            className={cn(
              'pointer-events-none absolute inset-y-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent to-transparent',
              meta.sheen,
            )}
          />

          <span
            className={cn(
              'relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl shadow-sm',
              meta.iconBg,
            )}
          >
            <Icon className="h-3.5 w-3.5" />
          </span>

          <div className="relative z-10 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-extrabold">
              <span className={cn('h-1.5 w-1.5 rounded-full animate-pulse', meta.dot)} />
              {alert.teamName} used {meta.label}
            </span>
            <span className="text-[11px] font-semibold opacity-75">• {meta.detail}</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
