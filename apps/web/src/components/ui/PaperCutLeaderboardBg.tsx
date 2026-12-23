import { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';

export function PaperCutLeaderboardBg() {
  const rootRef = useRef<HTMLDivElement>(null);

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  useEffect(() => {
    if (reducedMotion || !rootRef.current) return;

    const ctx = gsap.context(() => {
      // 1. Slow breathing concentric golden laurel halo behind top podium
      gsap.to('[data-lb-halo]', {
        scale: 1.07,
        duration: 4.4,
        stagger: 0.4,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 2. Slow counter-rotating golden sunburst rays
      gsap.to('[data-lb-rays]', {
        rotation: 360,
        transformOrigin: '50% 50%',
        duration: 95,
        repeat: -1,
        ease: 'none',
      });

      // 3. Softly drifting celebratory golden & cobalt paper ribbons
      gsap.utils.toArray<HTMLElement>('[data-lb-petal]').forEach((el, idx) => {
        gsap.fromTo(
          el,
          { y: -30, x: 0, rotation: idx % 2 === 0 ? -18 : 18, opacity: 0.2 },
          {
            y: window.innerHeight + 60,
            x: (idx % 2 === 0 ? 1 : -1) * (42 + (idx % 4) * 18),
            rotation: (idx % 2 === 0 ? 1 : -1) * (180 + (idx % 3) * 70),
            opacity: 0.85,
            duration: 9 + (idx % 5) * 2.1,
            delay: (idx * 0.95) % 8,
            repeat: -1,
            ease: 'none',
          },
        );
      });

      // 4. Gently floating golden paper crown above the center podium silhouette
      gsap.to('[data-lb-crown]', {
        y: -14,
        rotation: 4,
        duration: 2.8,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 5. Gentle breathing on side velvet banners
      gsap.to('[data-lb-banner]', {
        y: 8,
        duration: 4.6,
        stagger: 0.6,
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
        background:
          'linear-gradient(180deg, #FFFBF0 0%, #F7EBD0 48%, #ECDBB8 100%)',
      }}
    >
      {/* Rotating paper-cut champagne sunburst rays */}
      <div
        data-lb-rays
        className="absolute left-1/2 top-[28%] h-[150vmax] w-[150vmax] -translate-x-1/2 -translate-y-1/2 opacity-30"
        style={{
          background:
            'repeating-conic-gradient(from 0deg, rgba(255,253,249,0.85) 0deg 9deg, transparent 9deg 24deg)',
          maskImage:
            'radial-gradient(circle, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.45) 40%, transparent 68%)',
          WebkitMaskImage:
            'radial-gradient(circle, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.45) 40%, transparent 68%)',
        }}
      />

      {/* Concentric golden paper-cut championship halo discs */}
      <div className="absolute left-1/2 top-[26%] -translate-x-1/2 -translate-y-1/2">
        <div
          data-lb-halo
          className="h-[440px] w-[440px] rounded-full"
          style={{
            backgroundColor: '#FBE8BF',
            boxShadow: '0 12px 32px rgba(180, 83, 9, 0.14)',
          }}
        />
        <div
          data-lb-halo
          className="absolute inset-[56px] rounded-full"
          style={{
            backgroundColor: '#F7D794',
            boxShadow: '0 10px 26px rgba(180, 83, 9, 0.14)',
          }}
        />
        <div
          data-lb-halo
          className="absolute inset-[118px] rounded-full"
          style={{
            backgroundColor: '#F59E0B',
            opacity: 0.42,
            boxShadow: '0 8px 22px rgba(180, 83, 9, 0.2)',
          }}
        />
      </div>

      {/* Flanking vertical paper-cut velvet banners (royal cobalt & deep amber) */}
      <svg
        data-lb-banner
        viewBox="0 0 110 340"
        className="absolute left-[3%] top-0 hidden h-[42vh] w-20 sm:block drop-shadow-[0_12px_18px_rgba(15,23,42,0.16)]"
      >
        <path
          d="M10 0 H100 V290 L55 248 L10 290 Z"
          fill="#1E3A8A"
          stroke="#FFFDF9"
          strokeWidth="4"
        />
        <path d="M55 68 L63 92 L88 92 L68 107 L75 130 L55 116 L35 130 L42 107 L22 92 L47 92 Z" fill="#FDE047" />
      </svg>
      <svg
        data-lb-banner
        viewBox="0 0 110 340"
        className="absolute right-[3%] top-0 hidden h-[42vh] w-20 sm:block drop-shadow-[0_12px_18px_rgba(15,23,42,0.16)]"
      >
        <path
          d="M10 0 H100 V290 L55 248 L10 290 Z"
          fill="#92400E"
          stroke="#FFFDF9"
          strokeWidth="4"
        />
        <path d="M55 68 L63 92 L88 92 L68 107 L75 130 L55 116 L35 130 L42 107 L22 92 L47 92 Z" fill="#FDE047" />
      </svg>

      {/* Gently drifting paper-cut gold & cobalt ribbons */}
      {[
        { left: '14%', color: '#F59E0B', w: 10, h: 22 },
        { left: '26%', color: '#1D4ED8', w: 8, h: 18 },
        { left: '39%', color: '#FDE047', w: 12, h: 12 },
        { left: '53%', color: '#EA580C', w: 9, h: 20 },
        { left: '66%', color: '#F59E0B', w: 11, h: 11 },
        { left: '78%', color: '#1D4ED8', w: 10, h: 22 },
        { left: '88%', color: '#FFFDF9', w: 10, h: 16 },
        { left: '21%', color: '#EA580C', w: 8, h: 16 },
        { left: '72%', color: '#FDE047', w: 9, h: 20 },
      ].map((pt, i) => (
        <span
          key={i}
          data-lb-petal
          className="absolute top-0 rounded-[3px] border border-white/80 shadow-sm will-change-transform"
          style={{
            left: pt.left,
            width: pt.w,
            height: pt.h,
            backgroundColor: pt.color,
          }}
        />
      ))}

      {/* Grand symmetric 3-step paper-cut championship podium along bottom horizon */}
      <div className="absolute inset-x-[-2%] bottom-0 h-[26%]">
        {/* Tiny floating golden crown above center podium */}
        <svg
          data-lb-crown
          viewBox="0 0 80 54"
          className="absolute bottom-[68%] left-1/2 w-14 -translate-x-1/2 opacity-55 drop-shadow-[0_8px_12px_rgba(180,83,9,0.28)]"
        >
          <path
            d="M8 44 L14 14 L30 28 L40 6 L50 28 L66 14 L72 44 Z"
            fill="#F59E0B"
            stroke="#FFFDF9"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <rect x="8" y="42" width="64" height="7" rx="3.5" fill="#B45309" stroke="#FFFDF9" strokeWidth="2.5" />
        </svg>

        <svg
          viewBox="0 0 1440 240"
          preserveAspectRatio="none"
          className="h-full w-full drop-shadow-[0_-10px_22px_rgba(15,23,42,0.16)]"
        >
          {/* Soft cream rolling marble ridge */}
          <path
            d="M0 155 Q360 110 720 135 T1440 155 L1440 240 L0 240 Z"
            fill="#FFFDF9"
          />
          {/* Podium Left (2nd place) */}
          <rect x="370" y="138" width="210" height="102" rx="6" fill="#CBD5E1" stroke="#FFFDF9" strokeWidth="4" />
          {/* Podium Center (1st place) */}
          <rect x="595" y="96" width="250" height="144" rx="8" fill="#F59E0B" stroke="#FFFDF9" strokeWidth="4" />
          {/* Podium Right (3rd place) */}
          <rect x="860" y="156" width="210" height="84" rx="6" fill="#D97706" opacity="0.82" stroke="#FFFDF9" strokeWidth="4" />
          {/* Deep grounded navy stage floor edge */}
          <path
            d="M0 202 Q720 184 1440 202 L1440 240 L0 240 Z"
            fill="#0F172A"
          />
        </svg>
      </div>
    </div>
  );
}
