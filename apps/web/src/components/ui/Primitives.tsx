import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'accent' | 'secondary' | 'success' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  ...props
}: ButtonProps) {
  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-arena-primary/90 text-white border border-white/35 backdrop-blur-md shadow-[0_8px_18px_-8px_rgba(29,78,216,0.6),inset_0_1px_0_rgba(255,255,255,0.34)] hover:bg-arena-primary disabled:bg-white/40 disabled:border-white/60 disabled:text-slate-500',
    accent:
      'bg-arena-accent/90 text-white border border-white/35 backdrop-blur-md shadow-[0_8px_18px_-8px_rgba(234,88,12,0.58),inset_0_1px_0_rgba(255,255,255,0.34)] hover:bg-arena-accent disabled:bg-white/40 disabled:border-white/60 disabled:text-slate-500',
    secondary:
      'bg-white/55 text-slate-900 border border-white/80 backdrop-blur-md shadow-[0_6px_14px_-8px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,0.9)] hover:bg-white/80 hover:border-white disabled:bg-white/30 disabled:border-white/50 disabled:text-slate-500',
    success:
      'bg-arena-success/90 text-white border border-white/35 backdrop-blur-md shadow-[0_8px_18px_-8px_rgba(5,150,105,0.58),inset_0_1px_0_rgba(255,255,255,0.34)] hover:bg-arena-success disabled:bg-white/40 disabled:border-white/60 disabled:text-slate-500',
    danger:
      'bg-arena-danger/90 text-white border border-white/35 backdrop-blur-md shadow-[0_8px_18px_-8px_rgba(225,29,72,0.55),inset_0_1px_0_rgba(255,255,255,0.34)] hover:bg-arena-danger disabled:bg-white/40 disabled:border-white/60 disabled:text-slate-500',
    ghost:
      'bg-transparent text-slate-800 border border-transparent hover:text-slate-950 hover:bg-white/45 hover:backdrop-blur-sm disabled:text-slate-500',
  };
  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'px-2.5 py-1 text-xs rounded-xl',
    md: 'px-3.5 py-1.5 text-sm rounded-2xl',
    lg: 'px-4 py-2 text-sm sm:text-base rounded-2xl',
  };

  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 font-bold tracking-wide transition-all duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:shadow-none focus:outline-none focus:ring-2 focus:ring-arena-primary/35',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
}

export function Badge({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: 'neutral' | 'primary' | 'accent' | 'purple' | 'success' | 'danger' | 'warning';
  className?: string;
}) {
  const tones = {
    neutral: 'bg-white/60 text-slate-800 border-white/80',
    primary: 'bg-blue-50/80 text-blue-900 border-blue-200/90',
    accent: 'bg-orange-50/80 text-orange-900 border-orange-200/90',
    purple: 'bg-violet-50/80 text-violet-900 border-violet-200/90',
    success: 'bg-emerald-50/80 text-emerald-900 border-emerald-200/90',
    danger: 'bg-rose-50/80 text-rose-900 border-rose-200/90',
    warning: 'bg-amber-50/85 text-amber-950 border-amber-300/90',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold tracking-wide backdrop-blur-sm shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_2px_6px_-4px_rgba(15,23,42,0.18)]',
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function StatCard({
  label,
  value,
  sub,
  icon,
  accentClass = 'text-slate-900',
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon?: ReactNode;
  accentClass?: string;
}) {
  return (
    <div className="glass-panel overflow-hidden rounded-3xl p-3.5 sm:p-4 transition-transform duration-200 hover:-translate-y-0.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-700">
            {label}
          </p>
          <p className={cn('mt-1 font-display text-xl font-bold sm:text-2xl', accentClass)}>
            {value}
          </p>
          {sub && <p className="mt-0.5 text-[11px] font-medium text-slate-600">{sub}</p>}
        </div>
        {icon && (
          <div className="rounded-2xl border border-white/80 bg-white/55 p-2 text-slate-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-sm">
            {icon}
          </div>
        )}
      </div>
    </div>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('glass-panel rounded-3xl p-3.5 sm:p-4', className)}>
      {(title || action) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-white/60 pb-2.5">
          <div>
            {title && (
              <h3 className="font-display text-sm font-bold text-slate-900 sm:text-base">
                {title}
              </h3>
            )}
            {subtitle && <p className="mt-0.5 text-[11px] font-medium text-slate-600 sm:text-xs">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </div>
  );
}
