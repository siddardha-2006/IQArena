import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import gsap from 'gsap';
import { Check, Crown, Flame, Sparkles, Star, Trophy, Zap } from 'lucide-react';
import { formatCredits } from '../../lib/cn';
import { playCorrectBurstSfx, playCorrectSfx } from '../../lib/soundEffects';

type CheerTheme = 'confetti' | 'fireworks' | 'cyber' | 'trophy';

const CHEER_THEMES: CheerTheme[] = ['confetti', 'fireworks', 'cyber', 'trophy'];

const PALETTES: Record<CheerTheme, string[]> = {
  confetti: ['#10B981', '#0EA5E9', '#F59E0B', '#EA580C', '#6D28D9', '#FFFDF9'],
  fireworks: ['#F59E0B', '#EA580C', '#10B981', '#2563EB', '#EC4899', '#FFFDF9'],
  cyber: ['#0EA5E9', '#10B981', '#2563EB', '#F59E0B', '#8B5CF6', '#FFFDF9'],
  trophy: ['#F59E0B', '#FDE047', '#10B981', '#EA580C', '#2563EB', '#FFFDF9'],
};

interface ParticleSpec {
  id: number;
  kind: 'ribbon' | 'star' | 'diamond' | 'circle' | 'spark';
  color: string;
  size: number;
  origin: 'cannon-left' | 'cannon-right' | 'rain' | 'burst-center' | 'burst-left' | 'burst-right';
  angle: number;
  distance: number;
  delay: number;
  duration: number;
}

interface VictoryCheerOverlayProps {
  triggerKey: string | null;
  netGain: number;
  subtitle?: string | null;
}

const PARTICLE_KINDS: ParticleSpec['kind'][] = ['ribbon', 'star', 'diamond', 'circle', 'spark'];

export function VictoryCheerOverlay({ triggerKey, netGain, subtitle }: VictoryCheerOverlayProps) {
  const [active, setActive] = useState(false);
  const [seed, setSeed] = useState(0);
  const [displayGain, setDisplayGain] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const interactiveLayerRef = useRef<HTMLDivElement>(null);
  const lastTriggerRef = useRef<string | null>(null);

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const cheer = useMemo(() => {
    const theme = CHEER_THEMES[Math.floor(Math.random() * CHEER_THEMES.length)];
    return {
      theme,
      headline: 'CORRECT',
      palette: PALETTES[theme],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed]);

  const particles = useMemo<ParticleSpec[]>(() => {
    const list: ParticleSpec[] = [];
    for (let i = 0; i < 112; i++) {
      let origin: ParticleSpec['origin'];
      if (i < 26) origin = 'cannon-left';
      else if (i < 52) origin = 'cannon-right';
      else if (i < 78) origin = 'rain';
      else if (i < 90) origin = 'burst-center';
      else if (i < 101) origin = 'burst-left';
      else origin = 'burst-right';

      list.push({
        id: i,
        kind: PARTICLE_KINDS[i % PARTICLE_KINDS.length],
        color: cheer.palette[i % cheer.palette.length],
        size: i % 4 === 0 ? 15 : i % 3 === 0 ? 12 : 9,
        origin,
        angle: ((i * 47 + Math.random() * 18) % 360) * (Math.PI / 180),
        distance: 140 + ((i * 67) % 300),
        delay:
          origin === 'burst-left'
            ? 0.25 + Math.random() * 0.14
            : origin === 'burst-right'
              ? 0.48 + Math.random() * 0.14
              : origin === 'rain'
                ? Math.random() * 0.85
                : Math.random() * 0.18,
        duration: 1.7 + Math.random() * 1.15,
      });
    }
    return list;
  }, [cheer.palette, seed]);

  // Trigger lifecycle
  useEffect(() => {
    if (!triggerKey || triggerKey === lastTriggerRef.current) return;
    lastTriggerRef.current = triggerKey;
    setSeed((s) => s + 1);
    setActive(true);
    setDisplayGain(reducedMotion ? netGain : 0);

    const timer = window.setTimeout(() => {
      setActive(false);
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [triggerKey, netGain, reducedMotion]);

  // Play themed victory sound effect synchronized with the celebration start
  useEffect(() => {
    if (!active || seed === 0) return;
    playCorrectSfx(cheer.theme, { hasCredits: netGain > 0, subtle: reducedMotion });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, seed]);

  // Whole-screen GSAP choreography + interactive click bursts & 3D card tilt
  useEffect(() => {
    if (!active || reducedMotion || !containerRef.current) return;

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const root = containerRef.current;

    const ctx = gsap.context(() => {
      // 1. Subtle screen flash pulse across the entire viewport
      gsap.fromTo(
        '[data-cheer-flash]',
        { opacity: 0.65 },
        { opacity: 0, duration: 0.7, ease: 'power2.out' },
      );

      // 2. Full-screen rotating sunburst rays
      gsap.fromTo(
        '[data-cheer-rays]',
        { scale: 0.35, opacity: 0, rotation: 0 },
        {
          scale: 1.35,
          opacity: 0.32,
          rotation: 52,
          duration: 3.4,
          ease: 'power2.out',
        },
      );
      gsap.to('[data-cheer-rays]', {
        opacity: 0,
        duration: 0.9,
        delay: 2.6,
        ease: 'power1.in',
      });

      // 3. Triple concentric full-screen shockwave rings
      gsap.utils.toArray<HTMLElement>('[data-cheer-ring]').forEach((el, idx) => {
        gsap.fromTo(
          el,
          { scale: 0.15, opacity: 0.9 },
          {
            scale: 3.5 + idx * 0.65,
            opacity: 0,
            duration: 1.45 + idx * 0.25,
            delay: idx * 0.14,
            ease: 'expo.out',
          },
        );
      });

      // 4. Rolling credit gain counter
      if (netGain > 0) {
        const counter = { val: 0 };
        gsap.to(counter, {
          val: netGain,
          duration: 1.05,
          delay: 0.18,
          ease: 'power3.out',
          onUpdate: () => setDisplayGain(Math.round(counter.val)),
        });
      }

      // 5. Orbiting celebratory star icons around the hero medallion
      gsap.to('[data-cheer-orbit]', {
        rotation: 360,
        transformOrigin: '50% 50%',
        duration: 4.8,
        ease: 'none',
        repeat: -1,
      });

      // 6. 112 stage-wide particles: side cannons, top confetti rain & 3 aerial firework bursts
      const nodes = root.querySelectorAll<HTMLElement>('[data-cheer-particle]');
      nodes.forEach((el, idx) => {
        const p = particles[idx % particles.length];
        if (!p) return;

        if (p.origin === 'cannon-left') {
          const tx = vw * (0.28 + Math.random() * 0.56);
          const peakY = -(vh * (0.48 + Math.random() * 0.42));
          gsap.fromTo(
            el,
            { x: -vw * 0.48, y: vh * 0.48, opacity: 1, scale: 0.6, rotation: 0 },
            {
              keyframes: [
                {
                  x: -vw * 0.48 + tx * 0.62,
                  y: vh * 0.48 + peakY,
                  scale: 1.15,
                  rotation: 260 + Math.random() * 240,
                  duration: p.duration * 0.48,
                  ease: 'power2.out',
                },
                {
                  x: -vw * 0.48 + tx,
                  y: vh * 0.52,
                  scale: 0.72,
                  opacity: 0,
                  rotation: 560 + Math.random() * 340,
                  duration: p.duration * 0.52,
                  ease: 'power2.in',
                },
              ],
              delay: p.delay,
            },
          );
        } else if (p.origin === 'cannon-right') {
          const tx = -vw * (0.28 + Math.random() * 0.56);
          const peakY = -(vh * (0.48 + Math.random() * 0.42));
          gsap.fromTo(
            el,
            { x: vw * 0.48, y: vh * 0.48, opacity: 1, scale: 0.6, rotation: 0 },
            {
              keyframes: [
                {
                  x: vw * 0.48 + tx * 0.62,
                  y: vh * 0.48 + peakY,
                  scale: 1.15,
                  rotation: -(260 + Math.random() * 240),
                  duration: p.duration * 0.48,
                  ease: 'power2.out',
                },
                {
                  x: vw * 0.48 + tx,
                  y: vh * 0.52,
                  scale: 0.72,
                  opacity: 0,
                  rotation: -(560 + Math.random() * 340),
                  duration: p.duration * 0.52,
                  ease: 'power2.in',
                },
              ],
              delay: p.delay,
            },
          );
        } else if (p.origin === 'rain') {
          const sx = (Math.random() - 0.5) * vw * 0.96;
          gsap.fromTo(
            el,
            { x: sx, y: -vh * 0.56, opacity: 1, scale: 1, rotation: Math.random() * 120 },
            {
              x: sx + (Math.random() - 0.5) * 140,
              y: vh * 0.56,
              opacity: 0,
              scale: 0.85,
              rotation: (Math.random() > 0.5 ? 1 : -1) * (320 + Math.random() * 300),
              duration: 1.9 + Math.random() * 1.1,
              delay: p.delay,
              ease: 'power1.in',
            },
          );
        } else {
          // Aerial firework bursts (center, upper-left, upper-right)
          const ox = p.origin === 'burst-left' ? -vw * 0.28 : p.origin === 'burst-right' ? vw * 0.28 : 0;
          const oy = p.origin === 'burst-center' ? -vh * 0.08 : -vh * 0.24;
          const tx = Math.cos(p.angle) * p.distance;
          const ty = Math.sin(p.angle) * p.distance;

          gsap.fromTo(
            el,
            { x: ox, y: oy, opacity: 1, scale: 0.2, rotation: 0 },
            {
              x: ox + tx,
              y: oy + ty + 35,
              opacity: 0,
              scale: 1.25,
              rotation: 220 + Math.random() * 260,
              duration: 1.25 + Math.random() * 0.65,
              delay: p.delay,
              ease: 'expo.out',
            },
          );
        }
      });
    }, root);

    // Interactive cursor tilt on the hero liquid-glass medallion
    const qRotX = cardRef.current ? gsap.quickTo(cardRef.current, 'rotationX', { duration: 0.35, ease: 'power3.out' }) : null;
    const qRotY = cardRef.current ? gsap.quickTo(cardRef.current, 'rotationY', { duration: 0.35, ease: 'power3.out' }) : null;

    const onMouseMove = (e: MouseEvent) => {
      if (!qRotX || !qRotY) return;
      const nx = (e.clientX / Math.max(vw, 1) - 0.5) * 2;
      const ny = (e.clientY / Math.max(vh, 1) - 0.5) * 2;
      qRotY(nx * 14);
      qRotX(-ny * 10);
    };

    // Interactive bonus firework burst wherever the user clicks/taps!
    const spawnBonusBurst = (x: number, y: number) => {
      const layer = interactiveLayerRef.current;
      if (!layer) return;

      const ring = document.createElement('span');
      ring.style.cssText = `
        position:absolute;
        left:${x}px;
        top:${y}px;
        width:26px;
        height:26px;
        border:3px solid #10B981;
        border-radius:999px;
        transform:translate(-50%,-50%);
        box-shadow:0 0 18px rgba(16,185,129,0.7);
        pointer-events:none;
      `;
      layer.appendChild(ring);
      gsap.to(ring, {
        scale: 6.5,
        opacity: 0,
        duration: 0.72,
        ease: 'power2.out',
        onComplete: () => ring.remove(),
      });

      for (let i = 0; i < 16; i++) {
        const angle = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.25;
        const dist = 70 + Math.random() * 110;
        const color = cheer.palette[i % cheer.palette.length];
        const piece = document.createElement('span');
        piece.style.cssText = `
          position:absolute;
          left:${x}px;
          top:${y}px;
          width:${i % 2 === 0 ? 12 : 9}px;
          height:${i % 2 === 0 ? 12 : 9}px;
          background:${color};
          border:1.5px solid #FFFDF9;
          border-radius:${i % 3 === 0 ? '999px' : '2px'};
          transform:translate(-50%,-50%) rotate(45deg);
          box-shadow:0 4px 10px rgba(15,23,42,0.22);
          pointer-events:none;
        `;
        layer.appendChild(piece);
        gsap.to(piece, {
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist + 24,
          rotation: 240 + Math.random() * 200,
          scale: 0.15,
          opacity: 0,
          duration: 0.85 + Math.random() * 0.3,
          ease: 'power3.out',
          onComplete: () => piece.remove(),
        });
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      spawnBonusBurst(e.clientX, e.clientY);
      playCorrectBurstSfx();
      if (cardRef.current) {
        gsap.fromTo(
          cardRef.current,
          { scale: 1.07 },
          { scale: 1, duration: 0.45, ease: 'elastic.out(1.2, 0.4)', overwrite: 'auto' },
        );
      }
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('pointerdown', onPointerDown);
      if (interactiveLayerRef.current) interactiveLayerRef.current.innerHTML = '';
      ctx.revert();
    };
  }, [active, seed, cheer.palette, particles, netGain, reducedMotion]);

  const ThemeIcon =
    cheer.theme === 'trophy'
      ? Trophy
      : cheer.theme === 'fireworks'
        ? Flame
        : cheer.theme === 'cyber'
          ? Zap
          : Crown;

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key={`cheer-${seed}`}
          ref={containerRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28 }}
          aria-live="polite"
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
          style={{ perspective: '1000px' }}
        >
          {/* Full-screen radiant celebratory edge glow & flash */}
          {!reducedMotion && (
            <>
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  boxShadow:
                    'inset 0 0 110px 24px rgba(16,185,129,0.42), inset 0 0 220px 32px rgba(245,158,11,0.22)',
                }}
              />
              <div
                data-cheer-flash
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-br from-emerald-300/45 via-amber-200/35 to-sky-300/45"
              />

              {/* Full-screen rotating paper-cut sunburst rays */}
              <div
                data-cheer-rays
                aria-hidden="true"
                className="absolute h-[160vmax] w-[160vmax] opacity-0"
                style={{
                  background:
                    'repeating-conic-gradient(from 0deg, rgba(255,253,249,0.75) 0deg 10deg, transparent 10deg 30deg)',
                  maskImage:
                    'radial-gradient(circle, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.5) 45%, transparent 72%)',
                  WebkitMaskImage:
                    'radial-gradient(circle, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.5) 45%, transparent 72%)',
                }}
              />

              {/* Triple concentric full-screen shockwave rings */}
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  data-cheer-ring
                  aria-hidden="true"
                  className="absolute h-52 w-52 rounded-full border-[5px]"
                  style={{
                    borderColor:
                      i === 0
                        ? 'rgba(16,185,129,0.85)'
                        : i === 1
                          ? 'rgba(245,158,11,0.8)'
                          : 'rgba(255,253,249,0.88)',
                  }}
                />
              ))}

              {/* 112 stage-wide confetti ribbons, stars, diamonds & fireworks */}
              {particles.map((p) => (
                <span
                  key={p.id}
                  data-cheer-particle
                  className="absolute block will-change-transform"
                  style={{
                    width: p.kind === 'ribbon' ? p.size * 0.55 : p.size,
                    height: p.kind === 'ribbon' ? p.size * 1.9 : p.size,
                    borderRadius:
                      p.kind === 'circle'
                        ? '9999px'
                        : p.kind === 'ribbon'
                          ? '2px'
                          : '3px',
                    backgroundColor: p.color,
                    border: p.color === '#FFFDF9' ? '1px solid #0F172A33' : '1.5px solid #FFFDF9',
                    boxShadow: '0 4px 10px rgba(15,23,42,0.18)',
                    clipPath:
                      p.kind === 'star'
                        ? 'polygon(50% 0%, 63% 36%, 100% 50%, 63% 64%, 50% 100%, 37% 64%, 0% 50%, 37% 36%)'
                        : p.kind === 'spark'
                          ? 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)'
                          : undefined,
                  }}
                />
              ))}

              {/* Click-anywhere interactive burst target layer */}
              <div ref={interactiveLayerRef} className="absolute inset-0 overflow-hidden" />
            </>
          )}

          {/* Hero liquid-glass CORRECT medallion (tilts subtly with cursor!) */}
          <motion.div
            ref={cardRef}
            initial={{ scale: 0.42, y: 34, opacity: 0, filter: 'blur(8px)' }}
            animate={{ scale: 1, y: 0, opacity: 1, filter: 'blur(0px)' }}
            exit={{ scale: 0.84, y: -22, opacity: 0, filter: 'blur(6px)' }}
            transition={{ type: 'spring', stiffness: 280, damping: 18 }}
            className="liquid-glass-modal relative flex min-w-[290px] flex-col items-center rounded-[34px] px-10 py-8 text-center will-change-transform sm:min-w-[360px]"
            style={{
              transformStyle: 'preserve-3d',
              borderColor: 'rgba(16,185,129,0.75)',
              boxShadow:
                '0 30px 70px -16px rgba(16,185,129,0.52), 0 12px 32px -10px rgba(245,158,11,0.34), inset 0 2px 1px rgba(255,255,255,0.95)',
            }}
          >
            {/* Top sweeping glass glint */}
            <span
              aria-hidden="true"
              className="liquid-glass-sheen pointer-events-none absolute inset-y-[-20%] w-[36%] bg-gradient-to-r from-transparent via-white/55 to-transparent"
            />

            {/* Orbiting mini golden stars around the emblem */}
            <div className="relative flex h-24 w-24 items-center justify-center">
              {!reducedMotion && (
                <div data-cheer-orbit aria-hidden="true" className="absolute inset-[-12px]">
                  <Star className="absolute left-1/2 top-0 h-5 w-5 -translate-x-1/2 fill-amber-400 text-amber-500 drop-shadow" />
                  <Sparkles className="absolute bottom-1 right-0 h-5 w-5 text-emerald-500 drop-shadow" />
                  <Star className="absolute bottom-1 left-0 h-4 w-4 fill-sky-400 text-sky-500 drop-shadow" />
                </div>
              )}

              <motion.div
                animate={
                  reducedMotion
                    ? undefined
                    : { rotate: [-10, 10, -7, 7, 0], scale: [1, 1.14, 1] }
                }
                transition={{ duration: 0.78 }}
                className="relative flex h-20 w-20 items-center justify-center rounded-3xl border-2 border-white bg-gradient-to-br from-emerald-500 via-teal-400 to-blue-600 text-white shadow-[0_14px_30px_-8px_rgba(16,185,129,0.68)]"
              >
                <ThemeIcon className="h-10 w-10 drop-shadow" />
                <span className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-amber-400 text-slate-950 shadow">
                  <Check className="h-4 w-4 stroke-[3.5]" />
                </span>
              </motion.div>
            </div>

            {subtitle && (
              <div className="mt-3 flex items-center gap-1.5 text-slate-800">
                <Sparkles className="h-4 w-4 text-amber-500" />
                <span className="font-mono text-xs font-extrabold uppercase tracking-[0.22em]">
                  {subtitle}
                </span>
                <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
              </div>
            )}

            <h2 className="mt-1 bg-gradient-to-r from-emerald-700 via-blue-700 to-amber-600 bg-clip-text font-display text-5xl font-extrabold tracking-tight text-transparent drop-shadow-[0_2px_0_rgba(255,255,255,0.65)] sm:text-6xl">
              {cheer.headline}
            </h2>

            {netGain > 0 && (
              <div className="mt-3 inline-flex items-center rounded-full border border-emerald-300/90 bg-emerald-50/85 px-5 py-1.5 font-mono text-2xl font-extrabold text-emerald-700 shadow-sm backdrop-blur-sm">
                +{formatCredits(displayGain)} credits
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
