import { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import type { Stage } from '@cdc/shared';

interface PaperCutHandlerBgProps {
  stage?: Stage;
}

interface HandlerStagePalette {
  sky: string;
  curtainOuter: string;
  curtainInner: string;
  dialPrimary: string;
  dialAccent: string;
  spotColor: string;
  tierBack: string;
  tierMid: string;
  tierFront: string;
  buntingColors: [string, string, string];
  speed: number;
}

const HANDLER_PALETTES: Record<Stage, HandlerStagePalette> = {
  EASY: {
    sky: 'linear-gradient(180deg, #F0F9FF 0%, #D9EFFD 55%, #C1E2FA 100%)',
    curtainOuter: '#0369A1',
    curtainInner: '#0284C7',
    dialPrimary: '#0284C7',
    dialAccent: '#0EA5E9',
    spotColor: 'rgba(255, 253, 249, 0.55)',
    tierBack: '#7DD3FC',
    tierMid: '#0284C7',
    tierFront: '#0F172A',
    buntingColors: ['#0284C7', '#F59E0B', '#FFFDF9'],
    speed: 0.9,
  },
  MEDIUM: {
    sky: 'linear-gradient(180deg, #F1F2FF 0%, #DFE2FF 55%, #C9CEFA 100%)',
    curtainOuter: '#312E81',
    curtainInner: '#4338CA',
    dialPrimary: '#4F46E5',
    dialAccent: '#2563EB',
    spotColor: 'rgba(255, 253, 249, 0.52)',
    tierBack: '#A5B4FC',
    tierMid: '#4338CA',
    tierFront: '#1E1B4B',
    buntingColors: ['#4F46E5', '#F59E0B', '#FFFDF9'],
    speed: 1.15,
  },
  HARD: {
    sky: 'linear-gradient(180deg, #FFF6EE 0%, #FFE4CB 55%, #FDCEA2 100%)',
    curtainOuter: '#9A3412',
    curtainInner: '#C2410C',
    dialPrimary: '#EA580C',
    dialAccent: '#F59E0B',
    spotColor: 'rgba(255, 251, 235, 0.55)',
    tierBack: '#FDBA74',
    tierMid: '#C2410C',
    tierFront: '#431407',
    buntingColors: ['#EA580C', '#0F172A', '#FDE047'],
    speed: 1.45,
  },
  VERY_HARD: {
    sky: 'linear-gradient(180deg, #FAF0F1 0%, #EED5D8 55%, #DFB7BC 100%)',
    curtainOuter: '#4A0514',
    curtainInner: '#800020',
    dialPrimary: '#800020',
    dialAccent: '#9F1D35',
    spotColor: 'rgba(255, 248, 244, 0.52)',
    tierBack: '#C88D96',
    tierMid: '#6E0C22',
    tierFront: '#360410',
    buntingColors: ['#800020', '#F59E0B', '#FFFDF9'],
    speed: 1.65,
  },
  TRICK_OR_TREAT: {
    sky: 'linear-gradient(180deg, #F6F0FF 0%, #E5D7FF 55%, #D3B8FD 100%)',
    curtainOuter: '#4C1D95',
    curtainInner: '#6D28D9',
    dialPrimary: '#6D28D9',
    dialAccent: '#EA580C',
    spotColor: 'rgba(254, 243, 199, 0.5)',
    tierBack: '#C4B5FD',
    tierMid: '#6D28D9',
    tierFront: '#2E1065',
    buntingColors: ['#EA580C', '#6D28D9', '#FDE047'],
    speed: 1.6,
  },
};

export function PaperCutHandlerBg({ stage = 'EASY' }: PaperCutHandlerBgProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const p = HANDLER_PALETTES[stage];

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  useEffect(() => {
    if (reducedMotion || !rootRef.current) return;
    const spd = p.speed;

    const ctx = gsap.context(() => {
      // 1. Slow counter-rotating paper-cut stage astrolabe / clockwork dial rings
      gsap.to('[data-handler-dial="outer"]', {
        rotation: 360,
        transformOrigin: '50% 50%',
        duration: 64 / spd,
        repeat: -1,
        ease: 'none',
      });
      gsap.to('[data-handler-dial="inner"]', {
        rotation: -360,
        transformOrigin: '50% 50%',
        duration: 42 / spd,
        repeat: -1,
        ease: 'none',
      });

      // 2. Twin sweeping live-broadcast paper spotlight beams
      gsap.fromTo(
        '[data-handler-spot="left"]',
        { rotation: -22, transformOrigin: '0% 0%' },
        {
          rotation: 16,
          duration: 7.5 / spd,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        },
      );
      gsap.fromTo(
        '[data-handler-spot="right"]',
        { rotation: 22, transformOrigin: '100% 0%' },
        {
          rotation: -16,
          duration: 8.2 / spd,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        },
      );

      // 3. Subtle breathing on symmetric paper-cut proscenium side curtains
      gsap.to('[data-handler-curtain="left"]', {
        x: -10,
        duration: 5.2 / spd,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('[data-handler-curtain="right"]', {
        x: 10,
        duration: 5.2 / spd,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 4. Gently rising arena stage spark diamonds
      gsap.utils.toArray<HTMLElement>('[data-handler-spark]').forEach((el, idx) => {
        gsap.fromTo(
          el,
          { y: 24, opacity: 0.15, scale: 0.75 },
          {
            y: -62 - (idx % 3) * 18,
            opacity: 0.65,
            scale: 1.12,
            rotation: idx % 2 === 0 ? 45 : -45,
            duration: (3.6 + (idx % 4) * 0.7) / spd,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
            delay: idx * 0.5,
          },
        );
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
      {/* Twin sweeping paper-cut spotlight cones from top corners */}
      <svg
        data-handler-spot="left"
        viewBox="0 0 420 720"
        className="absolute -left-24 -top-10 h-[115vh] w-[420px] will-change-transform"
      >
        <polygon points="40,0 130,0 410,720 120,720" fill={p.spotColor} />
      </svg>
      <svg
        data-handler-spot="right"
        viewBox="0 0 420 720"
        className="absolute -right-24 -top-10 h-[115vh] w-[420px] will-change-transform"
      >
        <polygon points="290,0 380,0 300,720 10,720" fill={p.spotColor} />
      </svg>

      {/* Center rotating paper-cut arena astrolabe / game-show dial rings */}
      <div className="absolute left-1/2 top-[48%] -translate-x-1/2 -translate-y-1/2 opacity-30">
        <svg viewBox="0 0 520 520" className="h-[460px] w-[460px] sm:h-[580px] sm:w-[580px]">
          <g data-handler-dial="outer">
            <circle
              cx="260"
              cy="260"
              r="228"
              fill="none"
              stroke="#FFFDF9"
              strokeWidth="20"
              strokeDasharray="24 22"
            />
            <circle
              cx="260"
              cy="260"
              r="218"
              fill="none"
              stroke={p.dialPrimary}
              strokeWidth="4"
              strokeDasharray="18 14"
              className="transition-colors duration-700"
            />
          </g>
          <g data-handler-dial="inner">
            <circle
              cx="260"
              cy="260"
              r="158"
              fill="none"
              stroke="#FFFDF9"
              strokeWidth="12"
            />
            <circle
              cx="260"
              cy="260"
              r="150"
              fill="none"
              stroke={p.dialAccent}
              strokeWidth="3.5"
              strokeDasharray="10 18"
              className="transition-colors duration-700"
            />
            {[0, 90, 180, 270].map((deg) => (
              <rect
                key={deg}
                x="256"
                y="88"
                width="8"
                height="24"
                rx="4"
                fill={p.dialPrimary}
                transform={`rotate(${deg} 260 260)`}
                className="transition-colors duration-700"
              />
            ))}
          </g>
        </svg>
      </div>

      {/* Symmetric curved paper-cut proscenium stage curtains (left & right edges) */}
      <svg
        data-handler-curtain="left"
        viewBox="0 0 180 900"
        preserveAspectRatio="none"
        className="absolute left-[-18px] top-0 h-full w-[68px] sm:w-[116px] drop-shadow-[10px_0_20px_rgba(15,23,42,0.18)]"
      >
        <path
          d="M0 0 H155 Q110 220 92 430 Q68 680 18 900 H0 Z"
          fill={p.curtainOuter}
          className="transition-colors duration-700"
        />
        <path
          d="M0 0 H112 Q78 210 60 420 Q42 660 8 900 H0 Z"
          fill={p.curtainInner}
          className="transition-colors duration-700"
        />
      </svg>
      <svg
        data-handler-curtain="right"
        viewBox="0 0 180 900"
        preserveAspectRatio="none"
        className="absolute right-[-18px] top-0 h-full w-[68px] sm:w-[116px] drop-shadow-[-10px_0_20px_rgba(15,23,42,0.18)]"
      >
        <path
          d="M180 0 H25 Q70 220 88 430 Q112 680 162 900 H180 Z"
          fill={p.curtainOuter}
          className="transition-colors duration-700"
        />
        <path
          d="M180 0 H68 Q102 210 120 420 Q138 660 172 900 H180 Z"
          fill={p.curtainInner}
          className="transition-colors duration-700"
        />
      </svg>

      {/* Delicate corner paper pennant bunting */}
      <svg
        viewBox="0 0 320 90"
        className="absolute left-0 top-[68px] hidden w-56 opacity-80 sm:block drop-shadow-[0_6px_8px_rgba(15,23,42,0.14)]"
      >
        <path d="M0 10 Q150 72 320 4" fill="none" stroke="#FFFDF9" strokeWidth="3" />
        {[34, 88, 144, 200, 256].map((x, idx) => (
          <polygon
            key={x}
            points={`${x - 16},${18 + (idx === 2 ? 18 : idx === 1 || idx === 3 ? 14 : 6)} ${x + 16},${18 + (idx === 2 ? 18 : idx === 1 || idx === 3 ? 14 : 6)} ${x},${54 + (idx === 2 ? 16 : 8)}`}
            fill={p.buntingColors[idx % p.buntingColors.length]}
            stroke="#FFFDF9"
            strokeWidth="1.5"
            className="transition-colors duration-700"
          />
        ))}
      </svg>
      <svg
        viewBox="0 0 320 90"
        className="absolute right-0 top-[68px] hidden w-56 opacity-80 sm:block drop-shadow-[0_6px_8px_rgba(15,23,42,0.14)]"
      >
        <path d="M0 4 Q170 72 320 10" fill="none" stroke="#FFFDF9" strokeWidth="3" />
        {[64, 120, 176, 232, 286].map((x, idx) => (
          <polygon
            key={x}
            points={`${x - 16},${18 + (idx === 2 ? 18 : idx === 1 || idx === 3 ? 14 : 6)} ${x + 16},${18 + (idx === 2 ? 18 : idx === 1 || idx === 3 ? 14 : 6)} ${x},${54 + (idx === 2 ? 16 : 8)}`}
            fill={p.buntingColors[(idx + 1) % p.buntingColors.length]}
            stroke="#FFFDF9"
            strokeWidth="1.5"
            className="transition-colors duration-700"
          />
        ))}
      </svg>

      {/* Soft rising golden/accent paper spark diamonds */}
      {[
        { left: '16%', bottom: '20%', color: p.dialAccent, size: 12 },
        { left: '30%', bottom: '16%', color: '#F59E0B', size: 10 },
        { left: '70%', bottom: '18%', color: p.dialPrimary, size: 12 },
        { left: '84%', bottom: '22%', color: '#F59E0B', size: 11 },
      ].map((sp, i) => (
        <span
          key={i}
          data-handler-spark
          className="absolute rounded-[2px] border border-white shadow-sm"
          style={{
            left: sp.left,
            bottom: sp.bottom,
            width: sp.size,
            height: sp.size,
            backgroundColor: sp.color,
            transform: 'rotate(45deg)',
          }}
        />
      ))}

      {/* Curved layered paper-cut amphitheater audience terraces along bottom */}
      <div className="absolute inset-x-[-3%] bottom-0 h-[22%]">
        <svg
          viewBox="0 0 1440 220"
          preserveAspectRatio="none"
          className="h-full w-full drop-shadow-[0_-10px_20px_rgba(15,23,42,0.16)]"
        >
          {/* Back curved tier */}
          <path
            d="M0 105 Q720 185 1440 105 L1440 220 L0 220 Z"
            fill={p.tierBack}
            className="transition-colors duration-700"
          />
          {/* Crisp ivory divider terrace */}
          <path
            d="M0 138 Q720 205 1440 138 L1440 220 L0 220 Z"
            fill="#FFFDF9"
          />
          {/* Stage accent mid tier */}
          <path
            d="M0 156 Q720 218 1440 156 L1440 220 L0 220 Z"
            fill={p.tierMid}
            className="transition-colors duration-700"
          />
          {/* Deep grounded podium floor edge */}
          <path
            d="M0 186 Q720 228 1440 186 L1440 220 L0 220 Z"
            fill={p.tierFront}
            className="transition-colors duration-700"
          />
        </svg>
      </div>
    </div>
  );
}
