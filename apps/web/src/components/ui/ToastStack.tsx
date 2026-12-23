import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useGameStore } from '../../stores/gameStore';

export function ToastStack() {
  const toasts = useGameStore((s) => s.toasts);
  const dismissToast = useGameStore((s) => s.dismissToast);

  const iconMap = {
    info: <Info className="h-4 w-4 text-arena-primary" />,
    success: <CheckCircle2 className="h-4 w-4 text-arena-success" />,
    danger: <XCircle className="h-4 w-4 text-arena-danger" />,
    warning: <AlertTriangle className="h-4 w-4 text-arena-accent" />,
  };

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 18, scale: 0.94, filter: 'blur(4px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: 10, scale: 0.94, filter: 'blur(4px)' }}
            transition={{ type: 'spring', stiffness: 280, damping: 24 }}
            className="liquid-glass-modal pointer-events-auto flex min-w-[260px] max-w-sm items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold text-slate-900"
          >
            {iconMap[t.tone]}
            <span className="flex-1">{t.text}</span>
            <button
              onClick={() => dismissToast(t.id)}
              className="rounded-full p-1 text-slate-600 transition hover:bg-white/60 hover:text-slate-950"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
