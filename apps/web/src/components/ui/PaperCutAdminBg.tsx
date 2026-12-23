import { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';

export function PaperCutAdminBg() {
  const rootRef = useRef<HTMLDivElement>(null);

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  useEffect(() => {
    if (reducedMotion || !rootRef.current) return;
    const ctx = gsap.context(() => {
      gsap.to('[data-admin-ring]', {
        rotation: 360,
        transformOrigin: '50% 50%',
        duration: 72,
        repeat: -1,
        ease: 'none',
      });
      gsap.to('[data-admin-cloud]', {
        x: 52,
        duration: 18,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, rootRef);
    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      style={{
        background: 'linear-gradient(180deg, #F5F7FC 0%, #E7EDF7 54%, #D9E2F1 100%)',
      }}
    >
      {/* Subtle geometric paper-cut command compass (top right) */}
      <svg
        data-admin-ring
        viewBox="0 0 360 360"
        className="absolute -right-24 -top-20 h-[360px] w-[360px] opacity-35"
      >
        <circle cx="180" cy="180" r="148" fill="none" stroke="#FFFDF9" strokeWidth="18" />
        <circle
          cx="180"
          cy="180"
          r="138"
          fill="none"
          stroke="#1D4ED8"
          strokeWidth="3"
          strokeDasharray="16 14"
        />
        <circle cx="180" cy="180" r="96" fill="none" stroke="#F59E0B" strokeWidth="2.5" strokeDasharray="8 12" />
      </svg>

      {/* Calm cut-paper cloud */}
      <svg
        data-admin-cloud
        viewBox="0 0 220 76"
        className="absolute left-[8%] top-[18%] w-48 drop-shadow-[0_8px_12px_rgba(15,23,42,0.08)]"
      >
        <path
          d="M28 62 H190 C206 62 214 50 206 38 C199 28 184 26 174 30 C168 12 146 6 130 16 C120 4 92 4 82 22 C66 16 48 24 44 38 C28 38 16 48 28 62 Z"
          fill="#FFFDF9"
        />
      </svg>

      {/* Architectural stepped paper horizon */}
      <div className="absolute inset-x-[-2%] bottom-0 h-[18%]">
        <svg viewBox="0 0 1440 200" preserveAspectRatio="none" className="h-full w-full drop-shadow-[0_-10px_20px_rgba(15,23,42,0.12)]">
          <path d="M0 120 L260 72 L580 112 L940 58 L1260 98 L1440 68 L1440 200 L0 200 Z" fill="#CBD5E1" />
          <path d="M0 156 L360 118 L720 148 L1080 108 L1440 132 L1440 200 L0 200 Z" fill="#FFFDF9" />
          <path d="M0 176 Q720 150 1440 176 L1440 200 L0 200 Z" fill="#0F172A" opacity="0.92" />
        </svg>
      </div>
    </div>
  );
}
