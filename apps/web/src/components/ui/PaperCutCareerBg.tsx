import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';

type CareerPhase = 0 | 1 | 2 | 3;

const MILESTONES = [
  { id: 0, label: 'LEARN', xPct: '13%', bottom: '19%' },
  { id: 1, label: 'BUILD', xPct: '37%', bottom: '25%' },
  { id: 2, label: 'LEAD', xPct: '62%', bottom: '31%' },
  { id: 3, label: 'PEAK', xPct: '86%', bottom: '38%' },
];

export function PaperCutCareerBg() {
  const stageRef = useRef<HTMLDivElement>(null);
  const walkerWrapRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<CareerPhase>(0);
  const lastPhaseRef = useRef<CareerPhase>(0);

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  useEffect(() => {
    if (reducedMotion || !stageRef.current) return;

    const ctx = gsap.context(() => {
      // 1. Subtle breathing on layered paper-cut sun discs
      gsap.to('[data-paper-sun]', {
        scale: 1.06,
        duration: 4.5,
        stagger: 0.35,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 2. Drifting paper clouds
      gsap.to('[data-paper-cloud="1"]', {
        x: 70,
        duration: 18,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('[data-paper-cloud="2"]', {
        x: -85,
        duration: 22,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.to('[data-paper-cloud="3"]', {
        x: 55,
        duration: 15,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 3. Soft floating paper birds
      gsap.to('[data-paper-bird]', {
        y: -14,
        x: 42,
        rotation: 4,
        duration: 5.5,
        stagger: 0.8,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 4. Articulated walking cycle (legs & arms swinging smoothly)
      const strideDur = 0.42;
      gsap.to('[data-leg="left"]', {
        rotation: 26,
        transformOrigin: '50% 8%',
        duration: strideDur,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.fromTo(
        '[data-leg="right"]',
        { rotation: 26 },
        {
          rotation: -26,
          transformOrigin: '50% 8%',
          duration: strideDur,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        },
      );
      gsap.to('[data-arm="left"]', {
        rotation: -24,
        transformOrigin: '50% 10%',
        duration: strideDur,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
      gsap.fromTo(
        '[data-arm="right"]',
        { rotation: -20 },
        {
          rotation: 22,
          transformOrigin: '50% 10%',
          duration: strideDur,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        },
      );
      // Slight walking vertical bob
      gsap.to('[data-walker-body]', {
        y: -4.5,
        duration: strideDur / 2,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // 5. MAIN JOURNEY: Walk from left to right along ascending path & GROW in stature/career!
      const journeyProxy = { t: 0 };
      const updateJourney = () => {
        const el = walkerWrapRef.current;
        if (!el) return;
        const p = journeyProxy.t; // 0 -> 1
        const vw = window.innerWidth;
        const vh = window.innerHeight;

        const x = -90 + p * (vw + 160);
        // Track the exact terracotta ridge slope across the viewport (viewBox y: 230 -> 55 out of 280 in a 36vh layer)
        const pOnScreen = (x + 37) / Math.max(vw, 1);
        const climbPx = pOnScreen * (vh * 0.36) * (175 / 280);
        // GROW progressively from intern (0.68x) -> leader (1.36x)!
        const scale = 0.68 + Math.min(Math.max(pOnScreen, 0), 1) * 0.68;

        gsap.set(el, {
          x,
          y: -climbPx,
          scale,
          transformOrigin: '50% 100%',
        });

        const nextPhase: CareerPhase = pOnScreen < 0.25 ? 0 : pOnScreen < 0.52 ? 1 : pOnScreen < 0.78 ? 2 : 3;
        if (nextPhase !== lastPhaseRef.current) {
          lastPhaseRef.current = nextPhase;
          setPhase(nextPhase);
        }
      };

      const journeyTl = gsap.timeline({ repeat: -1, repeatDelay: 0.7 });
      journeyTl
        .set(journeyProxy, { t: 0 })
        .fromTo(walkerWrapRef.current, { opacity: 0 }, { opacity: 1, duration: 0.55, ease: 'power1.out' }, 0)
        .to(
          journeyProxy,
          {
            t: 1,
            duration: 16,
            ease: 'none',
            onUpdate: updateJourney,
          },
          0,
        )
        .to(walkerWrapRef.current, { opacity: 0, duration: 0.6, ease: 'power1.in' }, 15.4);

      updateJourney();

      // 6. Floating upward paper growth sparkles drifting near the staircase
      gsap.utils.toArray<HTMLElement>('[data-growth-spark]').forEach((el, idx) => {
        gsap.to(el, {
          y: -36 - (idx % 3) * 14,
          opacity: 0.85,
          rotation: idx % 2 === 0 ? 18 : -18,
          duration: 2.8 + (idx % 4) * 0.7,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
          delay: idx * 0.4,
        });
      });
    }, stageRef);

    return () => {
      ctx.revert();
    };
  }, [reducedMotion]);

  return (
    <div
      ref={stageRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      style={{
        perspective: '1200px',
        background:
          'linear-gradient(180deg, #FBF4E6 0%, #F5E7D2 48%, #EAD6BE 100%)',
      }}
    >
      {/* Subtle physical paper-grain texture overlay */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.06] mix-blend-multiply">
        <filter id="paper-grain-filter">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#paper-grain-filter)" />
      </svg>

      {/* 3D Shadowbox Diorama Container */}
      <div
        data-paper-diorama
        className="absolute inset-0 will-change-transform"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {/* LAYER 1: Concentric Paper-Cut Sun Discs (Top Left) */}
        <div
          data-paper-layer
          data-depth="0.22"
          className="absolute -left-24 -top-24 sm:left-[6%] sm:top-[4%] will-change-transform"
        >
          <div
            data-paper-sun
            className="h-[340px] w-[340px] rounded-full"
            style={{
              backgroundColor: '#FBE4C8',
              boxShadow: '0 10px 30px rgba(146, 64, 14, 0.14)',
            }}
          />
          <div
            data-paper-sun
            className="absolute inset-[44px] rounded-full"
            style={{
              backgroundColor: '#F9CFA3',
              boxShadow: '0 10px 26px rgba(146, 64, 14, 0.16)',
            }}
          />
          <div
            data-paper-sun
            className="absolute inset-[88px] rounded-full"
            style={{
              backgroundColor: '#F4A261',
              boxShadow: '0 8px 22px rgba(154, 52, 18, 0.22)',
            }}
          />
        </div>

        {/* LAYER 2: Cutout Paper Clouds & Birds */}
        <div
          data-paper-layer
          data-depth="0.35"
          className="absolute inset-0 will-change-transform"
        >
          <svg
            data-paper-cloud="1"
            viewBox="0 0 220 76"
            className="absolute left-[18%] top-[10%] w-40 sm:w-56 drop-shadow-[0_8px_12px_rgba(120,53,15,0.12)]"
          >
            <path
              d="M28 62 H190 C206 62 214 50 206 38 C199 28 184 26 174 30 C168 12 146 6 130 16 C120 4 92 4 82 22 C66 16 48 24 44 38 C28 38 16 48 28 62 Z"
              fill="#FFFDF8"
            />
          </svg>
          <svg
            data-paper-cloud="2"
            viewBox="0 0 240 80"
            className="absolute right-[10%] top-[14%] w-44 sm:w-60 drop-shadow-[0_10px_14px_rgba(120,53,15,0.12)]"
          >
            <path
              d="M32 66 H208 C224 66 232 52 222 40 C214 30 196 28 184 34 C178 14 152 6 134 18 C118 2 88 8 80 26 C64 20 46 28 42 42 C24 42 16 54 32 66 Z"
              fill="#FFF9F0"
            />
          </svg>
          <svg
            data-paper-cloud="3"
            viewBox="0 0 180 60"
            className="absolute left-[50%] top-[6%] hidden sm:block w-36 drop-shadow-[0_6px_10px_rgba(120,53,15,0.1)]"
          >
            <path
              d="M20 48 H158 C170 48 175 38 166 28 C158 20 144 20 136 24 C130 10 108 6 96 16 C86 6 64 8 58 22 C44 18 32 24 28 34 C16 34 10 42 20 48 Z"
              fill="#FFFDF8"
            />
          </svg>

          {/* Paper-cut birds */}
          <svg
            data-paper-bird
            viewBox="0 0 40 16"
            className="absolute left-[38%] top-[22%] w-8 text-[#64748B]/60"
          >
            <path d="M2 12 Q10 2 20 10 Q30 2 38 12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
          <svg
            data-paper-bird
            viewBox="0 0 40 16"
            className="absolute left-[43%] top-[19%] w-6 text-[#64748B]/50"
          >
            <path d="M2 12 Q10 2 20 10 Q30 2 38 12" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </svg>
        </div>

        {/* LAYER 3: Distant Layered Paper-Cut Mountain Ridges */}
        <div
          data-paper-layer
          data-depth="0.45"
          className="absolute inset-x-[-4%] bottom-0 h-[55%] will-change-transform"
        >
          <svg
            viewBox="0 0 1440 420"
            preserveAspectRatio="none"
            className="h-full w-full drop-shadow-[0_-10px_22px_rgba(30,58,138,0.16)]"
          >
            <path
              d="M0 320 L180 210 L360 280 L580 155 L780 245 L990 120 L1210 205 L1440 90 L1440 420 L0 420 Z"
              fill="#CBD5E1"
            />
          </svg>
        </div>

        {/* LAYER 4: Mid-Background Career Growth Paper Skyline (Campus -> Studio -> Rising Towers) */}
        <div
          data-paper-layer
          data-depth="0.65"
          className="absolute inset-x-[-4%] bottom-0 h-[52%] will-change-transform"
        >
          <svg
            viewBox="0 0 1440 440"
            preserveAspectRatio="none"
            className="h-full w-full drop-shadow-[0_-12px_24px_rgba(15,23,42,0.2)]"
          >
            {/* Far soft slate-blue paper ridge rising left -> right */}
            <path
              d="M0 355 Q240 310 480 295 T960 220 T1440 130 L1440 440 L0 440 Z"
              fill="#94A3B8"
              opacity="0.45"
            />

            {/* Small Campus / House (Stage 1: Learning) */}
            <g transform="translate(80,250)">
              <rect x="0" y="34" width="68" height="156" fill="#475569" rx="2" />
              <polygon points="-8,34 34,2 76,34" fill="#334155" />
              <rect x="14" y="54" width="12" height="14" fill="#FEF3C7" rx="1" />
              <rect x="42" y="54" width="12" height="14" fill="#FEF3C7" rx="1" />
            </g>

            {/* Workshop / Startup Studio (Stage 2: Building) */}
            <g transform="translate(360,210)">
              <rect x="0" y="20" width="88" height="210" fill="#334155" rx="3" />
              <rect x="14" y="0" width="60" height="22" fill="#475569" rx="2" />
              <rect x="14" y="42" width="16" height="18" fill="#FDE68A" rx="1" />
              <rect x="38" y="42" width="16" height="18" fill="#FDE68A" rx="1" />
              <rect x="62" y="42" width="12" height="18" fill="#FDE68A" rx="1" />
              <rect x="14" y="76" width="16" height="18" fill="#FDE68A" rx="1" />
              <rect x="38" y="76" width="16" height="18" fill="#FDE68A" rx="1" />
            </g>

            {/* Rising Bar-Chart / Tower Pillars (Stage 3: Leading) */}
            <g transform="translate(690,145)">
              <rect x="0" y="95" width="52" height="200" fill="#1E3A8A" rx="3" />
              <rect x="64" y="55" width="56" height="240" fill="#1D4ED8" rx="3" />
              <rect x="132" y="10" width="64" height="285" fill="#1E40AF" rx="3" />
              {/* Warm sunlit windows */}
              <rect x="14" y="115" width="24" height="12" fill="#BFDBFE" rx="1" opacity="0.7" />
              <rect x="78" y="75" width="28" height="12" fill="#FDE68A" rx="1" opacity="0.85" />
              <rect x="78" y="102" width="28" height="12" fill="#FDE68A" rx="1" opacity="0.75" />
              <rect x="148" y="34" width="32" height="12" fill="#FEF08A" rx="1" opacity="0.9" />
              <rect x="148" y="62" width="32" height="12" fill="#FEF08A" rx="1" opacity="0.8" />
              <rect x="148" y="90" width="32" height="12" fill="#FEF08A" rx="1" opacity="0.7" />
            </g>

            {/* Towering Executive Summit Skyscraper (Stage 4: Peak) */}
            <g transform="translate(1090,45)">
              <polygon points="62,0 132,32 132,395 0,395 0,32" fill="#0F172A" />
              <rect x="59" y="-26" width="6" height="32" fill="#EA580C" />
              <circle cx="62" cy="-28" r="7" fill="#F59E0B" />
              {/* Glowing window strips */}
              <rect x="20" y="56" width="36" height="10" fill="#FDE68A" rx="1" opacity="0.9" />
              <rect x="76" y="56" width="36" height="10" fill="#FDE68A" rx="1" opacity="0.75" />
              <rect x="20" y="84" width="36" height="10" fill="#FED7AA" rx="1" opacity="0.85" />
              <rect x="76" y="84" width="36" height="10" fill="#FED7AA" rx="1" opacity="0.8" />
              <rect x="20" y="112" width="36" height="10" fill="#BFDBFE" rx="1" opacity="0.7" />
              <rect x="76" y="112" width="36" height="10" fill="#BFDBFE" rx="1" opacity="0.65" />
            </g>

            {/* Right-edge accent skyscraper */}
            <g transform="translate(1270,115)">
              <rect x="0" y="0" width="110" height="325" fill="#1E293B" rx="3" />
              <rect x="18" y="26" width="74" height="8" fill="#FDBA74" rx="1" opacity="0.7" />
              <rect x="18" y="52" width="74" height="8" fill="#FDBA74" rx="1" opacity="0.55" />
            </g>
          </svg>
        </div>

        {/* LAYER 5: Floating Paper Milestone Chips & Sparkles */}
        <div
          data-paper-layer
          data-depth="0.8"
          className="absolute inset-0 will-change-transform"
        >
          {MILESTONES.map((m) => {
            const isActive = phase === m.id;
            const isPassed = phase > m.id;
            return (
              <div
                key={m.id}
                className="absolute -translate-x-1/2 rounded-full border px-3 py-1 font-mono text-[10px] font-extrabold tracking-widest transition-all duration-500"
                style={{
                  left: m.xPct,
                  bottom: m.bottom,
                  backgroundColor: isActive ? '#EA580C' : isPassed ? '#1D4ED8' : '#FFFDF9',
                  color: isActive || isPassed ? '#FFFFFF' : '#475569',
                  borderColor: isActive ? '#9A3412' : isPassed ? '#1E3A8A' : '#CBD5E1',
                  boxShadow: isActive
                    ? '0 8px 18px rgba(234,88,12,0.42)'
                    : '0 4px 12px rgba(15,23,42,0.12)',
                  transform: `translateX(-50%) scale(${isActive ? 1.16 : 0.96})`,
                }}
              >
                {m.label}
              </div>
            );
          })}

          {/* Paper growth sparkles floating gently */}
          {[
            { left: '24%', bottom: '28%', color: '#EA580C', size: 12 },
            { left: '49%', bottom: '36%', color: '#1D4ED8', size: 14 },
            { left: '72%', bottom: '42%', color: '#F59E0B', size: 16 },
            { left: '88%', bottom: '48%', color: '#059669', size: 13 },
          ].map((sp, i) => (
            <span
              key={i}
              data-growth-spark
              className="absolute font-display font-bold opacity-35"
              style={{
                left: sp.left,
                bottom: sp.bottom,
                color: sp.color,
                fontSize: sp.size,
              }}
            >
              ▲
            </span>
          ))}
        </div>

        {/* LAYER 6: Ascending Paper-Cut Walkway Path + THE WALKING GROWING MAN */}
        <div
          data-paper-layer
          data-depth="1.0"
          className="absolute inset-x-[-2%] bottom-0 h-[36%] will-change-transform"
        >
          {/* Terracotta mid-ridge behind the walkway */}
          <svg
            viewBox="0 0 1440 280"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full drop-shadow-[0_-8px_18px_rgba(124,45,18,0.22)]"
          >
            <path
              d="M0 230 L1440 55 L1440 280 L0 280 Z"
              fill="#E76F51"
            />
          </svg>

          {/* THE ARTICULATED 3D PAPER-CUT MAN (Walks left->right & GROWS with career!) */}
          <div
            ref={walkerWrapRef}
            className="absolute bottom-[17.5%] left-0 z-10 h-[116px] w-[74px] will-change-transform drop-shadow-[0_10px_14px_rgba(15,23,42,0.34)]"
            style={
              reducedMotion
                ? { transform: 'translateX(44vw) translateY(-60px) scale(1.05)' }
                : undefined
            }
          >
            {/* Subtle aura ring appearing at higher career phases */}
            <span
              className="pointer-events-none absolute -top-2 left-1/2 h-14 w-14 -translate-x-1/2 rounded-full blur-md transition-opacity duration-500"
              style={{
                background:
                  phase === 3
                    ? 'radial-gradient(circle, rgba(251,191,36,0.75), transparent 70%)'
                    : phase === 2
                      ? 'radial-gradient(circle, rgba(29,78,216,0.45), transparent 70%)'
                      : 'transparent',
                opacity: phase >= 2 ? 1 : 0,
              }}
            />

            <svg viewBox="0 0 80 120" className="h-full w-full overflow-visible">
              {/* Soft ground contact shadow */}
              <ellipse cx="40" cy="116" rx="22" ry="4.5" fill="rgba(15,23,42,0.28)" />

              <g data-walker-body>
                {/* Backpack (shown in early phase: Student / Intern) */}
                {phase === 0 && (
                  <rect
                    x="18"
                    y="40"
                    width="15"
                    height="24"
                    rx="5"
                    fill="#EA580C"
                    stroke="#FFFDF9"
                    strokeWidth="1.5"
                  />
                )}

                {/* Back Leg */}
                <g data-leg="left">
                  <path
                    d="M36 72 L33 108 L44 108"
                    fill="none"
                    stroke="#1E293B"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>

                {/* Front Leg */}
                <g data-leg="right">
                  <path
                    d="M44 72 L47 108 L58 108"
                    fill="none"
                    stroke="#0F172A"
                    strokeWidth="10"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>

                {/* Back Arm */}
                <g data-arm="left">
                  <path
                    d="M38 40 L26 62"
                    fill="none"
                    stroke="#334155"
                    strokeWidth="8"
                    strokeLinecap="round"
                  />
                </g>

                {/* Paper-Cut Torso / Blazer (evolves from casual blue -> crisp navy suit!) */}
                <path
                  d="M27 36 C27 32 53 32 53 36 L55 74 L25 74 Z"
                  fill={phase === 0 ? '#0284C7' : phase === 1 ? '#1D4ED8' : '#0F172A'}
                  stroke="#FFFDF9"
                  strokeWidth="2"
                />

                {/* White Shirt Collar & Tie (appears as career grows: phases 1–3) */}
                {phase >= 1 && (
                  <g>
                    <polygon points="36,34 44,34 40,46" fill="#FFFFFF" />
                    <polygon
                      points="39,37 41,37 42.5,58 40,62 37.5,58"
                      fill={phase === 3 ? '#F59E0B' : '#EA580C'}
                    />
                  </g>
                )}

                {/* Head (crisp warm paper cut circle + hairline rim) */}
                <circle
                  cx="40"
                  cy="20"
                  r="12"
                  fill="#FDE68A"
                  stroke="#FFFDF9"
                  strokeWidth="2"
                />
                {/* Stylish paper-cut hair cap */}
                <path
                  d="M28 19 C28 9 52 8 52 19 C49 14 35 12 28 19 Z"
                  fill="#0F172A"
                />

                {/* Tiny golden paper crown / star halo at Peak phase */}
                {phase === 3 && (
                  <path
                    d="M30 8 L33 1 L40 6 L47 1 L50 8 Z"
                    fill="#F59E0B"
                    stroke="#FFFDF9"
                    strokeWidth="1.2"
                  />
                )}

                {/* Front Arm + Evolving Career Prop (Book -> Briefcase -> Golden Flag/Briefcase) */}
                <g data-arm="right">
                  <path
                    d="M44 40 L58 62"
                    fill="none"
                    stroke={phase === 0 ? '#0369A1' : phase === 1 ? '#1E40AF' : '#1E293B'}
                    strokeWidth="8"
                    strokeLinecap="round"
                  />
                  {phase === 0 ? (
                    /* Paper notebook / book */
                    <rect
                      x="54"
                      y="54"
                      width="12"
                      height="16"
                      rx="2"
                      fill="#FEF3C7"
                      stroke="#92400E"
                      strokeWidth="1.6"
                    />
                  ) : (
                    /* Sleek executive briefcase */
                    <g transform="translate(52,60)">
                      <path
                        d="M5 0 V-4 H15 V0"
                        fill="none"
                        stroke="#FFFDF9"
                        strokeWidth="2"
                      />
                      <rect
                        x="0"
                        y="0"
                        width="20"
                        height="14"
                        rx="2.5"
                        fill={phase === 3 ? '#F59E0B' : '#EA580C'}
                        stroke="#FFFDF9"
                        strokeWidth="1.6"
                      />
                      <rect x="8.5" y="5" width="3" height="4" rx="1" fill="#FFFDF9" />
                    </g>
                  )}
                </g>
              </g>
            </svg>
          </div>

          {/* Warm ivory-cream front foreground paper hill */}
          <svg
            viewBox="0 0 1440 280"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full drop-shadow-[0_-10px_20px_rgba(120,53,15,0.2)]"
          >
            <path
              d="M0 262 L1440 88 L1440 280 L0 280 Z"
              fill="#FFF9F0"
            />
          </svg>
        </div>

        {/* LAYER 7: Crisp dark-navy bottom edge paper wave for museum shadowbox finish */}
        <div
          data-paper-layer
          data-depth="1.15"
          className="absolute inset-x-[-2%] bottom-0 h-[13%] will-change-transform"
        >
          <svg
            viewBox="0 0 1440 120"
            preserveAspectRatio="none"
            className="h-full w-full drop-shadow-[0_-8px_18px_rgba(15,23,42,0.28)]"
          >
            <path
              d="M0 84 Q360 112 720 68 T1440 36 L1440 120 L0 120 Z"
              fill="#0F172A"
            />
          </svg>
        </div>
      </div>
    </div>
  );
}
