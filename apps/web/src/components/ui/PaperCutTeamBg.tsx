import { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import type { Stage } from '@cdc/shared';

interface PaperCutTeamBgProps {
  stage?: Stage;
}

interface TeamStagePalette {
  sky: string;
  discOuter: string;
  discMid: string;
  discInner: string;
  ridgeBack: string;
  ridgeMid: string;
  ridgeFront: string;
  waveDark: string;
  balloonMain: string;
  balloonStripe: string;
  accent: string;
  speed: number;
}

const TEAM_PALETTES: Record<Stage, TeamStagePalette> = {
  EASY: {
    // Ocean sky blue so emerald ✓ gift boxes always pop cleanly
    sky: 'linear-gradient(180deg, #EDF8FF 0%, #D4EEFF 52%, #B5E0FC 100%)',
    discOuter: '#D9F1FF',
    discMid: '#BAE4FD',
    discInner: '#7DD3FC',
    ridgeBack: '#93C5FD',
    ridgeMid: '#60A5FA',
    ridgeFront: '#0284C7',
    waveDark: '#0369A1',
    balloonMain: '#EA580C',
    balloonStripe: '#FDE047',
    accent: '#0284C7',
    speed: 0.9,
  },
  MEDIUM: {
    sky: 'linear-gradient(180deg, #F0F1FF 0%, #DDE1FF 52%, #C4CBFB 100%)',
    discOuter: '#E0E7FF',
    discMid: '#C7D2FE',
    discInner: '#818CF8',
    ridgeBack: '#A5B4FC',
    ridgeMid: '#6366F1',
    ridgeFront: '#4338CA',
    waveDark: '#312E81',
    balloonMain: '#F59E0B',
    balloonStripe: '#FFFDF9',
    accent: '#4F46E5',
    speed: 1.15,
  },
  HARD: {
    sky: 'linear-gradient(180deg, #FFF5EC 0%, #FFE2C7 52%, #FDC99B 100%)',
    discOuter: '#FFEDD5',
    discMid: '#FED7AA',
    discInner: '#FB923C',
    ridgeBack: '#FDBA74',
    ridgeMid: '#F97316',
    ridgeFront: '#C2410C',
    waveDark: '#7C2D12',
    balloonMain: '#1D4ED8',
    balloonStripe: '#FDE047',
    accent: '#C2410C',
    speed: 1.45,
  },
  VERY_HARD: {
    sky: 'linear-gradient(180deg, #FAF0F1 0%, #F0D5D9 52%, #E2B8BE 100%)',
    discOuter: '#F4DADC',
    discMid: '#E6B8BD',
    discInner: '#9F1D35',
    ridgeBack: '#C4848D',
    ridgeMid: '#800020',
    ridgeFront: '#5C0A1B',
    waveDark: '#360410',
    balloonMain: '#F59E0B',
    balloonStripe: '#FFFDF9',
    accent: '#800020',
    speed: 1.7,
  },
  TRICK_OR_TREAT: {
    sky: 'linear-gradient(180deg, #F5EFFF 0%, #E4D4FF 52%, #D4B5FD 100%)',
    discOuter: '#EDE9FE',
    discMid: '#DDD6FE',
    discInner: '#F97316',
    ridgeBack: '#A78BFA',
    ridgeMid: '#7C3AED',
    ridgeFront: '#5B21B6',
    waveDark: '#2E1065',
    balloonMain: '#EA580C',
    balloonStripe: '#FDE047',
    accent: '#6D28D9',
    speed: 1.65,
  },
};

export function PaperCutTeamBg({ stage = 'EASY' }: PaperCutTeamBgProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const p = TEAM_PALETTES[stage];

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  useEffect(() => {
    if (reducedMotion || !rootRef.current) return;
    const spd = p.speed;

    const ctx = gsap.context(() => {
      // 1. Concentric paper-cut moon/sun portal breathing
      gsap.to('[data-team-disc]', {
        scale: 1.07,
        duration: 4.2 / spd,
        stagger: 0.35,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 2. Drifting cut-paper clouds across the archipelago
      gsap.to('[data-team-cloud="1"]', {
        x: 68,
        duration: 16 / spd,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('[data-team-cloud="2"]', {
        x: -74,
        duration: 19 / spd,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('[data-team-cloud="3"]', {
        x: 48,
        duration: 14 / spd,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 3. Hot-air balloon quest sailing left -> right across the horizon
      gsap.fromTo(
        '[data-team-balloon]',
        { x: -120, y: 18 },
        {
          x: () => window.innerWidth + 140,
          y: -34,
          duration: 28 / spd,
          repeat: -1,
          ease: 'none',
        },
      );
      gsap.to('[data-team-balloon-bob]', {
        y: -14,
        rotation: 3.5,
        transformOrigin: '50% 20%',
        duration: 2.8 / Math.max(spd * 0.85, 0.8),
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 4. Gently rolling paper-cut ocean/cloud waves along bottom edge
      gsap.to('[data-team-wave="back"]', {
        x: -26,
        duration: 8.5 / spd,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('[data-team-wave="mid"]', {
        x: 30,
        duration: 6.8 / spd,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('[data-team-wave="front"]', {
        x: -20,
        duration: 5.5 / spd,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 5. Bobbing origami lanterns & paper question tokens
      gsap.utils.toArray<HTMLElement>('[data-team-lantern]').forEach((el, idx) => {
        gsap.to(el, {
          y: idx % 2 === 0 ? -18 : 16,
          rotation: idx % 2 === 0 ? 8 : -8,
          duration: (3.2 + (idx % 3) * 0.8) / Math.max(spd * 0.8, 0.8),
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
          delay: idx * 0.45,
        });
      });

      // 6. Soft fluttering quest flags on outer islands
      gsap.to('[data-team-flag]', {
        scaleX: 0.78,
        transformOrigin: '0% 50%',
        duration: 1.4 / Math.max(spd * 0.8, 0.8),
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, rootRef);

    return () => ctx.revert();
  }, [reducedMotion, p.speed]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none transition-[background] duration-700"
      style={{ background: p.sky }}
    >
      {/* Concentric paper-cut moon / sun portal discs (upper right) */}
      <div className="absolute -right-24 -top-24 sm:right-[6%] sm:top-[6%]">
        <div
          data-team-disc
          className="h-[310px] w-[310px] rounded-full transition-colors duration-700"
          style={{
            backgroundColor: p.discOuter,
            boxShadow: '0 10px 28px rgba(15, 23, 42, 0.12)',
          }}
        />
        <div
          data-team-disc
          className="absolute inset-[42px] rounded-full transition-colors duration-700"
          style={{
            backgroundColor: p.discMid,
            boxShadow: '0 8px 22px rgba(15, 23, 42, 0.12)',
          }}
        />
        <div
          data-team-disc
          className="absolute inset-[88px] rounded-full transition-colors duration-700"
          style={{
            backgroundColor: p.discInner,
            boxShadow: '0 6px 18px rgba(15, 23, 42, 0.18)',
          }}
        />
      </div>

      {/* Cut-paper clouds */}
      <svg
        data-team-cloud="1"
        viewBox="0 0 220 76"
        className="absolute left-[7%] top-[14%] w-40 sm:w-52 drop-shadow-[0_8px_12px_rgba(15,23,42,0.1)]"
      >
        <path
          d="M28 62 H190 C206 62 214 50 206 38 C199 28 184 26 174 30 C168 12 146 6 130 16 C120 4 92 4 82 22 C66 16 48 24 44 38 C28 38 16 48 28 62 Z"
          fill="#FFFDF9"
        />
      </svg>
      <svg
        data-team-cloud="2"
        viewBox="0 0 240 80"
        className="absolute right-[16%] top-[24%] w-44 sm:w-56 drop-shadow-[0_8px_14px_rgba(15,23,42,0.1)]"
      >
        <path
          d="M32 66 H208 C224 66 232 52 222 40 C214 30 196 28 184 34 C178 14 152 6 134 18 C118 2 88 8 80 26 C64 20 46 28 42 42 C24 42 16 54 32 66 Z"
          fill="#FFFDF9"
          opacity="0.94"
        />
      </svg>
      <svg
        data-team-cloud="3"
        viewBox="0 0 180 60"
        className="absolute left-[42%] top-[9%] hidden w-36 sm:block drop-shadow-[0_6px_10px_rgba(15,23,42,0.08)]"
      >
        <path
          d="M20 48 H158 C170 48 175 38 166 28 C158 20 144 20 136 24 C130 10 108 6 96 16 C86 6 64 8 58 22 C44 18 32 24 28 34 C16 34 10 42 20 48 Z"
          fill="#FFFDF9"
          opacity="0.88"
        />
      </svg>

      {/* Autonomous Hot-Air Balloon Explorer sailing across the sky */}
      <div
        data-team-balloon
        className="absolute left-0 top-[20%] will-change-transform"
        style={reducedMotion ? { transform: 'translateX(12vw)' } : undefined}
      >
        <div data-team-balloon-bob className="w-[74px] sm:w-[92px] drop-shadow-[0_12px_18px_rgba(15,23,42,0.2)]">
          <svg viewBox="0 0 96 128" className="h-auto w-full overflow-visible">
            {/* Envelope backing rim */}
            <path
              d="M48 6 C22 6 8 28 10 49 C12 69 29 82 37 92 H59 C67 82 84 69 86 49 C88 28 74 6 48 6 Z"
              fill={p.balloonMain}
              stroke="#FFFDF9"
              strokeWidth="3"
              className="transition-colors duration-700"
            />
            {/* Decorative center paper stripe */}
            <path
              d="M48 6 C35 16 32 52 40 92 H56 C64 52 61 16 48 6 Z"
              fill={p.balloonStripe}
              opacity="0.92"
              className="transition-colors duration-700"
            />
            {/* Lower rim collar */}
            <rect x="35" y="89" width="26" height="6" rx="3" fill="#0F172A" />
            {/* Ropes */}
            <line x1="39" y1="95" x2="41" y2="108" stroke="#0F172A" strokeWidth="1.8" />
            <line x1="57" y1="95" x2="55" y2="108" stroke="#0F172A" strokeWidth="1.8" />
            {/* Woven paper basket */}
            <rect
              x="38"
              y="108"
              width="20"
              height="14"
              rx="3"
              fill="#92400E"
              stroke="#FFFDF9"
              strokeWidth="1.8"
            />
            {/* Tiny pennant */}
            <polygon points="84,48 99,43 96,52" fill={p.balloonStripe} />
          </svg>
        </div>
      </div>

      {/* Bobbing paper question tokens & origami stars on outer margins */}
      {[
        { left: '6%', top: '38%', label: '?', size: 34, bg: '#FFFDF9', fg: p.accent },
        { left: '91%', top: '36%', label: '★', size: 28, bg: p.balloonStripe, fg: '#0F172A' },
        { left: '12%', top: '62%', label: '◆', size: 22, bg: p.balloonMain, fg: '#FFFDF9' },
        { left: '86%', top: '60%', label: '?', size: 30, bg: '#FFFDF9', fg: p.accent },
      ].map((tok, i) => (
        <div
          key={i}
          data-team-lantern
          className="absolute flex items-center justify-center rounded-xl border-2 border-[#FFFDF9] font-display font-extrabold shadow-[0_8px_16px_rgba(15,23,42,0.16)] transition-colors duration-700"
          style={{
            left: tok.left,
            top: tok.top,
            width: tok.size,
            height: tok.size,
            backgroundColor: tok.bg,
            color: tok.fg,
            fontSize: tok.size * 0.52,
          }}
        >
          {tok.label}
        </div>
      ))}

      {/* LAYER 1: Distant rounded paper islands & tiny lighthouse / flag */}
      <div className="absolute inset-x-[-4%] bottom-0 h-[36%]">
        <svg
          data-team-wave="back"
          viewBox="0 0 1440 300"
          preserveAspectRatio="none"
          className="h-full w-full drop-shadow-[0_-10px_20px_rgba(15,23,42,0.14)]"
        >
          <path
            d="M0 165 Q180 75 370 155 T780 145 T1170 85 Q1320 65 1440 120 L1440 300 L0 300 Z"
            fill={p.ridgeBack}
            className="transition-colors duration-700"
          />
          {/* Tiny paper lighthouse on left ridge */}
          <g transform="translate(152, 66)">
            <rect x="6" y="18" width="16" height="58" fill="#FFFDF9" rx="2" />
            <rect x="6" y="34" width="16" height="10" fill={p.balloonMain} />
            <polygon points="3,18 14,4 25,18" fill="#0F172A" />
            <circle cx="14" cy="14" r="3.5" fill="#FDE047" />
          </g>
          {/* Tiny flag on right island peak */}
          <g transform="translate(1205, 42)">
            <rect x="0" y="0" width="3.5" height="52" fill="#0F172A" rx="1" />
            <polygon
              data-team-flag
              points="3,2 30,10 3,20"
              fill={p.balloonMain}
              stroke="#FFFDF9"
              strokeWidth="1.5"
            />
          </g>
        </svg>
      </div>

      {/* LAYER 2: Mid rolling scalloped cloud/hill wave */}
      <div className="absolute inset-x-[-5%] bottom-0 h-[24%]">
        <svg
          data-team-wave="mid"
          viewBox="0 0 1440 220"
          preserveAspectRatio="none"
          className="h-full w-full drop-shadow-[0_-10px_20px_rgba(15,23,42,0.18)]"
        >
          <path
            d="M0 110 Q180 42 360 105 T720 98 T1080 56 T1440 100 L1440 220 L0 220 Z"
            fill={p.ridgeMid}
            className="transition-colors duration-700"
          />
        </svg>
      </div>

      {/* LAYER 3: Front crisp ivory/accent paper wave crest */}
      <div className="absolute inset-x-[-5%] bottom-0 h-[15%]">
        <svg
          data-team-wave="front"
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          className="h-full w-full drop-shadow-[0_-8px_18px_rgba(15,23,42,0.22)]"
        >
          <path
            d="M0 78 Q240 24 480 76 T960 64 T1440 82 L1440 160 L0 160 Z"
            fill="#FFFDF9"
          />
        </svg>
      </div>

      {/* LAYER 4: Deep bottom shadowbox rim wave */}
      <div className="absolute inset-x-[-2%] bottom-0 h-[8%]">
        <svg viewBox="0 0 1440 100" preserveAspectRatio="none" className="h-full w-full">
          <path
            d="M0 52 Q360 12 720 48 T1440 30 L1440 100 L0 100 Z"
            fill={p.waveDark}
            className="transition-colors duration-700"
          />
        </svg>
      </div>
    </div>
  );
}
