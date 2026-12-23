import { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';

export function PaperCutWaitingBg() {
  const rootRef = useRef<HTMLDivElement>(null);

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  useEffect(() => {
    if (reducedMotion || !rootRef.current) return;

    const ctx = gsap.context(() => {
      // 1. Slow breathing concentric twilight-dawn portal discs
      gsap.to('[data-wait-disc]', {
        scale: 1.07,
        duration: 4.5,
        stagger: 0.4,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 2. Twinkling paper-cut stars across upper sky
      gsap.utils.toArray<HTMLElement>('[data-wait-star]').forEach((el, idx) => {
        gsap.to(el, {
          scale: 1.35,
          opacity: 0.95,
          rotation: idx % 2 === 0 ? 22 : -22,
          duration: 1.8 + (idx % 4) * 0.55,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
          delay: idx * 0.28,
        });
      });

      // 3. Drifting twilight cut-paper clouds
      gsap.to('[data-wait-cloud="1"]', {
        x: 64,
        duration: 18,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('[data-wait-cloud="2"]', {
        x: -70,
        duration: 21,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 4. Ready-to-launch paper rocket gently idling / pulsing on its stand
      gsap.to('[data-wait-rocket]', {
        y: -8,
        rotation: 1.2,
        duration: 1.6,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 5. Soft warm launchpad vapor puffs floating upward slowly
      gsap.utils.toArray<HTMLElement>('[data-wait-puff]').forEach((el, idx) => {
        gsap.fromTo(
          el,
          { scale: 0.65, y: 0, opacity: 0.72 },
          {
            scale: 1.45,
            y: -48,
            x: (idx % 2 === 0 ? -1 : 1) * 28,
            opacity: 0,
            duration: 2.6 + idx * 0.35,
            repeat: -1,
            delay: idx * 0.55,
            ease: 'power1.out',
          },
        );
      });

      // 6. Slow rotating orbital ring around the moon
      gsap.to('[data-wait-orbit]', {
        rotation: 360,
        transformOrigin: '50% 50%',
        duration: 38,
        repeat: -1,
        ease: 'none',
      });

      // 7. Gentle counter-sway on rolling bottom cloud/hill ridges
      gsap.to('[data-wait-ridge="back"]', {
        x: -18,
        duration: 9,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('[data-wait-ridge="front"]', {
        x: 20,
        duration: 7.5,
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
          'linear-gradient(180deg, #E5ECFF 0%, #EFE6FC 48%, #FDE7D9 100%)',
      }}
    >
      {/* Concentric paper-cut twilight portal / crescent moon (upper left) */}
      <div className="absolute -left-20 top-[6%] sm:left-[7%]">
        <div
          data-wait-disc
          className="h-[300px] w-[300px] rounded-full"
          style={{
            backgroundColor: '#E0E7FF',
            boxShadow: '0 12px 30px rgba(67, 56, 202, 0.12)',
          }}
        />
        <div
          data-wait-disc
          className="absolute inset-[42px] rounded-full"
          style={{
            backgroundColor: '#C7D2FE',
            boxShadow: '0 10px 24px rgba(67, 56, 202, 0.14)',
          }}
        />
        <div
          data-wait-disc
          className="absolute inset-[88px] rounded-full"
          style={{
            backgroundColor: '#FFFDF9',
            boxShadow: '0 8px 22px rgba(79, 70, 229, 0.2)',
          }}
        />
        {/* Orbiting paper satellite dot */}
        <svg
          data-wait-orbit
          viewBox="0 0 300 300"
          className="absolute inset-0 h-full w-full"
        >
          <circle
            cx="150"
            cy="150"
            r="128"
            fill="none"
            stroke="#FFFDF9"
            strokeWidth="2.5"
            strokeDasharray="10 14"
            opacity="0.7"
          />
          <circle cx="150" cy="22" r="8" fill="#EA580C" stroke="#FFFDF9" strokeWidth="3" />
        </svg>
      </div>

      {/* Twinkling paper-cut stars */}
      {[
        { left: '28%', top: '14%', size: 18, color: '#F59E0B' },
        { left: '46%', top: '9%', size: 14, color: '#4F46E5' },
        { left: '62%', top: '16%', size: 20, color: '#EA580C' },
        { left: '78%', top: '11%', size: 16, color: '#F59E0B' },
        { left: '89%', top: '24%', size: 22, color: '#4F46E5' },
        { left: '36%', top: '28%', size: 12, color: '#FFFDF9' },
        { left: '70%', top: '31%', size: 14, color: '#FFFDF9' },
      ].map((st, i) => (
        <svg
          key={i}
          data-wait-star
          viewBox="0 0 32 32"
          className="absolute opacity-60 will-change-transform drop-shadow-[0_4px_8px_rgba(15,23,42,0.12)]"
          style={{ left: st.left, top: st.top, width: st.size, height: st.size }}
        >
          <path
            d="M16 2 L19.5 12.5 L30 16 L19.5 19.5 L16 30 L12.5 19.5 L2 16 L12.5 12.5 Z"
            fill={st.color}
            stroke="#FFFDF9"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      ))}

      {/* Drifting paper clouds */}
      <svg
        data-wait-cloud="1"
        viewBox="0 0 220 76"
        className="absolute right-[8%] top-[18%] w-44 sm:w-56 drop-shadow-[0_8px_12px_rgba(15,23,42,0.1)]"
      >
        <path
          d="M28 62 H190 C206 62 214 50 206 38 C199 28 184 26 174 30 C168 12 146 6 130 16 C120 4 92 4 82 22 C66 16 48 24 44 38 C28 38 16 48 28 62 Z"
          fill="#FFFDF9"
        />
      </svg>
      <svg
        data-wait-cloud="2"
        viewBox="0 0 240 80"
        className="absolute left-[14%] top-[44%] w-40 sm:w-52 opacity-90 drop-shadow-[0_8px_14px_rgba(15,23,42,0.08)]"
      >
        <path
          d="M32 66 H208 C224 66 232 52 222 40 C214 30 196 28 184 34 C178 14 152 6 134 18 C118 2 88 8 80 26 C64 20 46 28 42 42 C24 42 16 54 32 66 Z"
          fill="#FFFDF9"
        />
      </svg>

      {/* Idle paper-cut rocket waiting to launch on the right-horizon hill */}
      <div className="absolute bottom-[16%] right-[10%] hidden sm:block">
        {/* Soft warm exhaust puffs idling underneath */}
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            data-wait-puff
            className="absolute bottom-[-8px] left-1/2 h-10 w-10 -translate-x-1/2 rounded-full bg-[#FFFDF9]"
            style={{ boxShadow: '0 4px 12px rgba(234,88,12,0.18)' }}
          />
        ))}
        <svg
          data-wait-rocket
          viewBox="0 0 96 144"
          className="relative z-10 w-20 will-change-transform drop-shadow-[0_14px_20px_rgba(15,23,42,0.22)]"
        >
          {/* Fins */}
          <path d="M24 88 L8 118 L28 108 Z" fill="#EA580C" stroke="#FFFDF9" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M72 88 L88 118 L68 108 Z" fill="#EA580C" stroke="#FFFDF9" strokeWidth="2.5" strokeLinejoin="round" />
          {/* Body */}
          <path
            d="M48 8 C66 26 72 60 68 106 H28 C24 60 30 26 48 8 Z"
            fill="#FFFDF9"
            stroke="#0F172A"
            strokeWidth="2.5"
          />
          {/* Nose cone */}
          <path d="M48 8 C58 18 63 32 65 44 H31 C33 32 38 18 48 8 Z" fill="#4F46E5" />
          {/* Window */}
          <circle cx="48" cy="66" r="11" fill="#38BDF8" stroke="#0F172A" strokeWidth="3" />
          <circle cx="44.5" cy="62.5" r="3" fill="#FFFDF9" />
          {/* Tiny warm glow flame idling */}
          <path d="M38 108 Q48 134 58 108 Z" fill="#F59E0B" opacity="0.88" />
          <path d="M43 108 Q48 122 53 108 Z" fill="#FDE047" />
        </svg>
      </div>

      {/* Layered paper-cut hills & cloud banks along the bottom */}
      <div className="absolute inset-x-[-4%] bottom-0 h-[28%]">
        <svg
          data-wait-ridge="back"
          viewBox="0 0 1440 260"
          preserveAspectRatio="none"
          className="h-full w-full drop-shadow-[0_-10px_20px_rgba(67,56,202,0.12)]"
        >
          <path
            d="M0 155 Q200 72 440 135 T920 120 T1440 85 L1440 260 L0 260 Z"
            fill="#C7D2FE"
          />
        </svg>
      </div>
      <div className="absolute inset-x-[-4%] bottom-0 h-[19%]">
        <svg
          data-wait-ridge="front"
          viewBox="0 0 1440 190"
          preserveAspectRatio="none"
          className="h-full w-full drop-shadow-[0_-10px_20px_rgba(15,23,42,0.14)]"
        >
          <path
            d="M0 95 Q280 28 560 88 T1120 68 T1440 100 L1440 190 L0 190 Z"
            fill="#FFFDF9"
          />
        </svg>
      </div>
      <div className="absolute inset-x-[-2%] bottom-0 h-[9%]">
        <svg viewBox="0 0 1440 100" preserveAspectRatio="none" className="h-full w-full">
          <path
            d="M0 54 Q360 18 720 48 T1440 30 L1440 100 L0 100 Z"
            fill="#312E81"
          />
        </svg>
      </div>
    </div>
  );
}
