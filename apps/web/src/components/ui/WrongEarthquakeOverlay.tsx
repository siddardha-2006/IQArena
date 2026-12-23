import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import gsap from 'gsap';
import { AlertTriangle } from 'lucide-react';
import { formatCredits } from '../../lib/cn';
import { playAftershockSfx, playWrongSfx } from '../../lib/soundEffects';

interface WrongEarthquakeOverlayProps {
  triggerKey: string | null;
  loss?: number;
  subtitle?: string | null;
}

const RUBBLE_COLORS = ['#E11D48', '#BE123C', '#475569', '#1E293B', '#FB7185', '#FFFDF9'];

interface RubbleSpec {
  id: number;
  color: string;
  size: number;
  isDust: boolean;
  startX: number;
  driftX: number;
  delay: number;
  duration: number;
  rot: number;
}

const ATOMIC_TAGS = new Set([
  'BUTTON',
  'A',
  'INPUT',
  'SELECT',
  'TEXTAREA',
  'IMG',
  'H1',
  'H2',
  'H3',
  'H4',
  'P',
  'LABEL',
  'TR',
]);

/**
 * Recursively gathers visible, non-overlapping UI elements inside the given roots
 * so every single item on the page falls independently to the ground without double-transforms.
 */
function collectFallingElements(roots: Element[]): (HTMLElement | SVGElement)[] {
  const result: (HTMLElement | SVGElement)[] = [];
  const seen = new Set<Element>();

  const hasVisibleContent = (el: Element) => {
    const r = el.getBoundingClientRect();
    return r.width >= 8 && r.height >= 8;
  };

  const visit = (node: Element) => {
    if (!(node instanceof HTMLElement) && !(node instanceof SVGElement)) return;
    if (seen.has(node)) return;
    if (node.getAttribute('aria-hidden') === 'true') return;
    if (node.hasAttribute('data-quake-ignore')) return;

    const style = window.getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return;
    }

    // Explicit intact unit (e.g. a 3D Gift Box wrapper or a complete ArenaTeamCard)
    if (node.hasAttribute('data-quake-piece')) {
      if (hasVisibleContent(node)) {
        seen.add(node);
        result.push(node);
      }
      return;
    }

    const upperTag = node.tagName.toUpperCase();

    // SVG icon / logo — fall as a single intact emblem
    if (upperTag === 'SVG') {
      if (hasVisibleContent(node)) {
        seen.add(node);
        result.push(node);
      }
      return;
    }

    // Atomic interactive/content element — treat as a single falling piece
    if (ATOMIC_TAGS.has(upperTag)) {
      if (hasVisibleContent(node)) {
        seen.add(node);
        result.push(node);
      }
      return;
    }

    // Visual leaf pill / badge / card with no children
    const hasChildren = node.children.length > 0;
    const hasBgOrBorder =
      (style.backgroundColor &&
        style.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
        style.backgroundColor !== 'transparent') ||
      parseFloat(style.borderTopWidth) > 0;

    if (!hasChildren) {
      const text = (node.textContent || '').trim();
      if ((text.length > 0 || hasBgOrBorder) && hasVisibleContent(node)) {
        seen.add(node);
        result.push(node);
      }
      return;
    }

    // Recurse into children so inner items break apart individually
    Array.from(node.children).forEach(visit);
  };

  roots.forEach((root) => Array.from(root.children).forEach(visit));
  return result;
}

export function WrongEarthquakeOverlay({
  triggerKey,
  loss = 0,
  subtitle,
}: WrongEarthquakeOverlayProps) {
  const [active, setActive] = useState(false);
  const [seed, setSeed] = useState(0);
  const overlayRef = useRef<HTMLDivElement>(null);
  const wordRef = useRef<HTMLDivElement>(null);
  const aftershockRef = useRef<HTMLDivElement>(null);
  const lastTriggerRef = useRef<string | null>(null);

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const rubble = useMemo<RubbleSpec[]>(
    () =>
      Array.from({ length: 72 }, (_, i) => ({
        id: i,
        color: RUBBLE_COLORS[i % RUBBLE_COLORS.length],
        size: i % 5 === 0 ? 18 : i % 3 === 0 ? 13 : 9,
        isDust: i % 6 === 0,
        startX: (Math.random() - 0.5) * 96,
        driftX: (Math.random() - 0.5) * 140,
        delay: Math.random() * 0.72,
        duration: 1.5 + Math.random() * 1.1,
        rot: (Math.random() > 0.5 ? 1 : -1) * (240 + Math.random() * 380),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [seed],
  );

  useEffect(() => {
    if (!triggerKey || triggerKey === lastTriggerRef.current) return;
    lastTriggerRef.current = triggerKey;
    setSeed((s) => s + 1);
    setActive(true);

    const timer = window.setTimeout(() => {
      setActive(false);
    }, reducedMotion ? 2400 : 4200);
    return () => window.clearTimeout(timer);
  }, [triggerKey, reducedMotion]);

  // Play synchronized earthquake + word slam + buzzer + ground thud + reassembly soundscape
  useEffect(() => {
    if (!active || seed === 0) return;
    playWrongSfx({ subtle: reducedMotion });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, seed]);

  // Real whole-page Earthquake + Every Element Falls to Ground + Reassembles back to exact place
  useEffect(() => {
    if (!active || reducedMotion || !overlayRef.current) return;

    const root = overlayRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let frameId = 0;
    let masterTl: gsap.core.Timeline | null = null;
    let quakeTargets: HTMLElement[] = [];
    let fallPieces: (HTMLElement | SVGElement)[] = [];

    const restoreAll = () => {
      if (quakeTargets.length > 0) {
        gsap.killTweensOf(quakeTargets);
        gsap.set(quakeTargets, { clearProps: 'transform' });
      }
      if (fallPieces.length > 0) {
        gsap.killTweensOf(fallPieces);
        gsap.set(fallPieces, { clearProps: 'transform,opacity,zIndex' });
      }
    };

    const runQuake = () => {
      const header = document.querySelector<HTMLElement>('[data-quake-header-root]');
      const mainShell = document.querySelector<HTMLElement>('[data-quake-shell]');
      quakeTargets = [header, mainShell].filter((el): el is HTMLElement => Boolean(el));

      const roots: Element[] = [];
      if (header) roots.push(header);
      if (mainShell) roots.push(mainShell);

      // Collect EVERY visible atomic UI element on the page (navbar items, buttons, badges,
      // titles, text, team cards, 3D gift boxes, options, timers, lifelines, table rows, etc.)
      fallPieces = collectFallingElements(roots);

      // Snapshot every element's exact resting position BEFORE any shaking transforms apply
      const snapshots = fallPieces.map((el) => {
        const rect = el.getBoundingClientRect();
        // Exact vertical distance to land right on the bottom ground edge of the viewport!
        const floorMargin = 6 + Math.random() * 14;
        const groundDropY = Math.max(0, vh - rect.bottom - floorMargin);
        // Clamp sideways scatter so elements stay visible piled across the floor
        const maxLeft = -Math.max(0, rect.left - 8);
        const maxRight = Math.max(0, vw - rect.right - 8);
        const rawScatter = (Math.random() - 0.5) * 90;
        const shiftX = Math.max(maxLeft, Math.min(maxRight, rawScatter));
        const rot = (Math.random() > 0.5 ? 1 : -1) * (10 + Math.random() * 34);
        // Collapse bottom-to-top so lower supports give way first!
        const heightNorm = 1 - Math.min(1, Math.max(0, rect.bottom / Math.max(vh, 1)));
        const delay = 0.44 + heightNorm * 0.34 + Math.random() * 0.14;
        // Taller drops take slightly longer under gravity
        const fallDur = 0.52 + Math.min(0.45, groundDropY / 1400);
        return { el, groundDropY, shiftX, rot, delay, fallDur };
      });

      masterTl = gsap.timeline({
        onComplete: restoreAll,
      });

      // ACT 1: Intense Seismic Earthquake Shake (0.0s -> 0.72s)
      if (quakeTargets.length > 0) {
        const shakeSteps = 16;
        const stepDur = 0.044;
        for (let i = 0; i < shakeSteps; i++) {
          const decay = 1 - i / (shakeSteps + 3);
          const x = (i % 2 === 0 ? 1 : -1) * (12 + Math.random() * 14) * decay;
          const y = (Math.random() - 0.5) * 20 * decay;
          const rot = (i % 2 === 0 ? 1 : -1) * (0.65 + Math.random() * 0.9) * decay;
          masterTl.to(
            quakeTargets,
            { x, y, rotation: rot, duration: stepDur, ease: 'none' },
            i * stepDur,
          );
        }
        masterTl.to(
          quakeTargets,
          { x: 0, y: 0, rotation: 0, duration: 0.14, ease: 'power2.out' },
          shakeSteps * stepDur,
        );
      }

      // ACT 2: Every single element plummets ALL THE WAY TO THE GROUND & bounces (0.44s -> 1.85s)
      snapshots.forEach(({ el, groundDropY, shiftX, rot, delay, fallDur }, idx) => {
        const bounceH = Math.min(48, Math.max(14, groundDropY * 0.11));

        // Slight tilt break-free right before gravity takes over
        masterTl!.to(
          el,
          {
            rotation: rot * 0.25,
            duration: 0.08,
            ease: 'power1.out',
          },
          Math.max(0, delay - 0.08),
        );

        // Gravity plummet straight down onto the ground
        masterTl!.to(
          el,
          {
            x: shiftX,
            y: groundDropY,
            rotation: rot,
            duration: fallDur,
            ease: 'power3.in',
          },
          delay,
        );

        // Impact bounce off the ground floor
        masterTl!.to(
          el,
          {
            y: Math.max(0, groundDropY - bounceH),
            rotation: rot * 0.86,
            duration: 0.14,
            ease: 'power2.out',
          },
          delay + fallDur,
        );
        masterTl!.to(
          el,
          {
            y: groundDropY,
            rotation: rot * 1.04,
            duration: 0.16,
            ease: 'power2.in',
          },
          delay + fallDur + 0.14,
        );

        // ACT 3: Fly right back up to exact initial resting spot! (2.60s -> 3.55s)
        const returnStagger = (idx % 10) * 0.025 + Math.random() * 0.08;
        masterTl!.to(
          el,
          {
            x: 0,
            y: 0,
            rotation: 0,
            opacity: 1,
            duration: 0.78,
            ease: 'back.out(1.35)',
          },
          2.6 + returnStagger,
        );
      });
    };

    // Wait 1 animation frame so any newly swapped view (e.g. gift boxes after wrong answer) is mounted
    frameId = window.requestAnimationFrame(runQuake);

    // Overlay FX context (cracks, flash, vignette, falling rubble)
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '[data-quake-flash]',
        { opacity: 0.65 },
        { opacity: 0, duration: 0.55, ease: 'power2.out' },
      );

      gsap.utils.toArray<SVGPathElement>('[data-quake-crack]').forEach((path, idx) => {
        const len = path.getTotalLength?.() || 360;
        gsap.set(path, { strokeDasharray: len, strokeDashoffset: len, opacity: 0.92 });
        gsap.to(path, {
          strokeDashoffset: 0,
          duration: 0.42,
          delay: idx * 0.08,
          ease: 'power3.out',
        });
        gsap.to(path, {
          opacity: 0,
          duration: 0.7,
          delay: 2.75,
          ease: 'power1.in',
        });
      });

      const pieces = root.querySelectorAll<HTMLElement>('[data-rubble]');
      pieces.forEach((el, idx) => {
        const r = rubble[idx % rubble.length];
        if (!r) return;
        gsap.fromTo(
          el,
          { x: (r.startX / 100) * vw, y: -vh * 0.56, opacity: r.isDust ? 0.55 : 0.95, rotation: 0 },
          {
            x: (r.startX / 100) * vw + r.driftX,
            y: vh * 0.58,
            opacity: 0,
            rotation: r.rot,
            scale: r.isDust ? 2.2 : 0.75,
            duration: r.duration,
            delay: r.delay,
            ease: 'power1.in',
          },
        );
      });
    }, root);

    // Interactive cursor tilt on WRONG glass medallion + click aftershock!
    const qRotX = wordRef.current
      ? gsap.quickTo(wordRef.current, 'rotationX', { duration: 0.35, ease: 'power3.out' })
      : null;
    const qRotY = wordRef.current
      ? gsap.quickTo(wordRef.current, 'rotationY', { duration: 0.35, ease: 'power3.out' })
      : null;

    // Cinematic WRONG word slam: letters fly in from LEFT, RIGHT & TOP and collide at center!
    const wordCtx = gsap.context(() => {
      const letters = gsap.utils.toArray<HTMLElement>('[data-wrong-letter]');
      const origins = [
        { x: -vw * 0.72, y: -24, rotation: -22 }, // W (far left)
        { x: -vw * 0.56, y: 18, rotation: -12 },  // R (left)
        { x: 0, y: -vh * 0.62, rotation: 8 },     // O (top meteor slam)
        { x: vw * 0.56, y: 18, rotation: 12 },    // N (right)
        { x: vw * 0.72, y: -24, rotation: 22 },   // G (far right)
      ];

      letters.forEach((el, idx) => {
        const from = origins[idx] ?? { x: 0, y: -vh * 0.5, rotation: 0 };
        gsap.fromTo(
          el,
          { x: from.x, y: from.y, rotation: from.rotation, scale: 1.55, opacity: 0 },
          {
            x: 0,
            y: 0,
            rotation: idx % 2 === 0 ? -3 : 3,
            scale: 1,
            opacity: 1,
            duration: 0.34,
            delay: 0.04 + (idx === 2 ? 0.05 : 0),
            ease: 'power4.in',
          },
        );
        // Quick recoil squash + settle straight on collision
        gsap.to(el, {
          rotation: 0,
          scale: 1.06,
          duration: 0.14,
          delay: 0.4,
          ease: 'power2.out',
        });
        gsap.to(el, {
          scale: 1,
          duration: 0.32,
          delay: 0.54,
          ease: 'elastic.out(1.2, 0.4)',
        });
        // Dramatic break & drop exit right before reassembly completes
        gsap.to(el, {
          y: vh * 0.28,
          rotation: (idx % 2 === 0 ? -1 : 1) * (16 + idx * 4),
          opacity: 0,
          scale: 0.82,
          duration: 0.55,
          delay: 3.1 + idx * 0.03,
          ease: 'power3.in',
        });
      });

      // Horizontal kinetic slam slash & collision ring exploding right on impact (0.38s)
      gsap.fromTo(
        '[data-wrong-slash]',
        { scaleX: 0, opacity: 1 },
        { scaleX: 1.6, opacity: 0, duration: 0.55, delay: 0.37, ease: 'expo.out' },
      );
      gsap.fromTo(
        '[data-wrong-impact-ring]',
        { scale: 0.15, opacity: 0.95 },
        { scale: 3.8, opacity: 0, duration: 0.82, delay: 0.37, ease: 'expo.out' },
      );

      // Bare floating subtitle & credit loss pop in right below the slammed letters
      gsap.fromTo(
        '[data-wrong-meta]',
        { y: 18, opacity: 0, scale: 0.85 },
        { y: 0, opacity: 1, scale: 1, duration: 0.35, delay: 0.52, ease: 'back.out(1.8)' },
      );
      gsap.to('[data-wrong-meta]', {
        y: 26,
        opacity: 0,
        duration: 0.4,
        delay: 3.05,
        ease: 'power2.in',
      });
    }, root);

    const onMouseMove = (e: MouseEvent) => {
      if (!qRotX || !qRotY) return;
      const nx = (e.clientX / Math.max(vw, 1) - 0.5) * 2;
      const ny = (e.clientY / Math.max(vh, 1) - 0.5) * 2;
      qRotY(nx * 12);
      qRotX(-ny * 9);
    };

    const onPointerDown = (e: PointerEvent) => {
      const layer = aftershockRef.current;
      if (!layer) return;
      playAftershockSfx();

      const ring = document.createElement('span');
      ring.style.cssText = `
        position:absolute;
        left:${e.clientX}px;
        top:${e.clientY}px;
        width:22px;
        height:22px;
        border:3px solid rgba(225,29,72,0.85);
        border-radius:999px;
        transform:translate(-50%,-50%);
        box-shadow:0 0 18px rgba(225,29,72,0.55);
        pointer-events:none;
      `;
      layer.appendChild(ring);
      gsap.to(ring, {
        scale: 5.2,
        opacity: 0,
        duration: 0.62,
        ease: 'power2.out',
        onComplete: () => ring.remove(),
      });

      for (let i = 0; i < 10; i++) {
        const angle = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.3;
        const dist = 48 + Math.random() * 68;
        const shard = document.createElement('span');
        shard.style.cssText = `
          position:absolute;
          left:${e.clientX}px;
          top:${e.clientY}px;
          width:10px;
          height:10px;
          background:${RUBBLE_COLORS[i % RUBBLE_COLORS.length]};
          border:1px solid #FFFDF9;
          border-radius:2px;
          transform:translate(-50%,-50%) rotate(45deg);
          pointer-events:none;
        `;
        layer.appendChild(shard);
        gsap.to(shard, {
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist + 42,
          rotation: 220 + Math.random() * 160,
          opacity: 0,
          scale: 0.25,
          duration: 0.7,
          ease: 'power2.out',
          onComplete: () => shard.remove(),
        });
      }

      if (wordRef.current) {
        gsap.fromTo(
          wordRef.current,
          { x: -12 },
          { x: 0, duration: 0.38, ease: 'elastic.out(1.5, 0.25)', overwrite: 'auto' },
        );
      }
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('pointerdown', onPointerDown);
      if (aftershockRef.current) aftershockRef.current.innerHTML = '';
      if (masterTl) masterTl.kill();
      restoreAll();
      wordCtx.revert();
      ctx.revert();
    };
  }, [active, seed, rubble, reducedMotion]);

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key={`quake-${seed}`}
          ref={overlayRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.26 }}
          aria-live="assertive"
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
          style={{ perspective: '1000px' }}
        >
          {!reducedMotion && (
            <>
              {/* Deep crimson seismic viewport edge vignette */}
              <div
                aria-hidden="true"
                className="absolute inset-0"
                style={{
                  boxShadow:
                    'inset 0 0 120px 30px rgba(225,29,72,0.48), inset 0 0 220px 40px rgba(15,23,42,0.28)',
                }}
              />

              {/* Opening crimson shock flash */}
              <div
                data-quake-flash
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-br from-rose-500/45 via-red-400/25 to-slate-900/35"
              />

              {/* Ground impact shadow bar along the bottom edge */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-slate-950/35 via-rose-950/15 to-transparent"
              />

              {/* Jagged SVG fault-line cracks splitting inward from screen corners */}
              <svg
                aria-hidden="true"
                viewBox="0 0 1440 900"
                preserveAspectRatio="none"
                className="absolute inset-0 h-full w-full"
              >
                <path
                  data-quake-crack
                  d="M0 120 L110 170 L175 130 L265 220 L340 205 L430 310"
                  fill="none"
                  stroke="#FFFDF9"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'drop-shadow(0 0 8px rgba(225,29,72,0.9))' }}
                />
                <path
                  data-quake-crack
                  d="M1440 90 L1310 165 L1245 140 L1160 250 L1085 235 L990 340"
                  fill="none"
                  stroke="#FFFDF9"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'drop-shadow(0 0 8px rgba(225,29,72,0.9))' }}
                />
                <path
                  data-quake-crack
                  d="M120 900 L195 790 L250 815 L340 690 L420 715"
                  fill="none"
                  stroke="#FFFDF9"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'drop-shadow(0 0 8px rgba(225,29,72,0.9))' }}
                />
                <path
                  data-quake-crack
                  d="M1320 900 L1235 780 L1170 805 L1080 680 L1005 700"
                  fill="none"
                  stroke="#FFFDF9"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'drop-shadow(0 0 8px rgba(225,29,72,0.9))' }}
                />
              </svg>

              {/* Falling paper-cut rubble & dust puffs */}
              {rubble.map((r) => (
                <span
                  key={r.id}
                  data-rubble
                  className="absolute block will-change-transform"
                  style={{
                    width: r.size,
                    height: r.isDust ? r.size : r.size * 0.85,
                    borderRadius: r.isDust ? '9999px' : '2px',
                    backgroundColor: r.isDust ? 'rgba(148,163,184,0.65)' : r.color,
                    border: r.isDust ? 'none' : '1px solid rgba(255,253,249,0.85)',
                    boxShadow: r.isDust ? 'none' : '0 4px 8px rgba(15,23,42,0.22)',
                  }}
                />
              ))}

              {/* Click-anywhere aftershock burst target layer */}
              <div ref={aftershockRef} className="absolute inset-0 overflow-hidden" />
            </>
          )}

          {/* Kinetic boxless WRONG word slamming together from page sides & top */}
          <div
            ref={wordRef}
            className="relative flex flex-col items-center justify-center text-center will-change-transform"
            style={{ transformStyle: 'preserve-3d' }}
          >
            {!reducedMotion && (
              <>
                {/* Horizontal impact slash bursting on exact collision */}
                <span
                  data-wrong-slash
                  aria-hidden="true"
                  className="pointer-events-none absolute h-[5px] w-[90vw] rounded-full bg-gradient-to-r from-transparent via-white to-transparent opacity-0"
                  style={{ boxShadow: '0 0 24px 6px rgba(225,29,72,0.85)' }}
                />
                {/* Expanding shockwave ring behind collided letters */}
                <span
                  data-wrong-impact-ring
                  aria-hidden="true"
                  className="pointer-events-none absolute h-44 w-44 rounded-full border-[6px] border-rose-500 opacity-0"
                  style={{ boxShadow: '0 0 32px rgba(225,29,72,0.65)' }}
                />
              </>
            )}

            {subtitle && (
              <div
                data-wrong-meta
                className="mb-2 flex items-center gap-1.5 text-rose-700"
                style={{
                  textShadow:
                    '0 2px 0 #FFFDF9, 0 -2px 0 #FFFDF9, 2px 0 0 #FFFDF9, -2px 0 0 #FFFDF9, 0 8px 18px rgba(15,23,42,0.35)',
                }}
              >
                <AlertTriangle className="h-5 w-5" />
                <span className="font-mono text-sm font-extrabold uppercase tracking-[0.26em] sm:text-base">
                  {subtitle}
                </span>
              </div>
            )}

            {/* Giant bare paper-cut letters — NO box, NO card, NO background */}
            <h2
              aria-label="WRONG"
              className="flex items-center justify-center gap-1 font-display text-[72px] font-black leading-none tracking-tight sm:gap-2 sm:text-[128px] md:text-[156px]"
            >
              {['W', 'R', 'O', 'N', 'G'].map((ch, idx) => (
                <span
                  key={idx}
                  data-wrong-letter
                  className="inline-block bg-gradient-to-b from-rose-500 via-red-600 to-rose-900 bg-clip-text text-transparent will-change-transform"
                  style={{
                    WebkitTextStroke: '4px #FFFDF9',
                    paintOrder: 'stroke fill',
                    filter:
                      'drop-shadow(0 8px 0 rgba(136,19,55,0.92)) drop-shadow(0 20px 30px rgba(15,23,42,0.48))',
                  }}
                >
                  {ch}
                </span>
              ))}
            </h2>

            {loss > 0 && (
              <p
                data-wrong-meta
                className="mt-3 font-mono text-2xl font-extrabold text-rose-700 sm:text-3xl"
                style={{
                  textShadow:
                    '0 2px 0 #FFFDF9, 0 -2px 0 #FFFDF9, 2px 0 0 #FFFDF9, -2px 0 0 #FFFDF9, 0 10px 20px rgba(15,23,42,0.35)',
                }}
              >
                −{formatCredits(loss)} credits
              </p>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
