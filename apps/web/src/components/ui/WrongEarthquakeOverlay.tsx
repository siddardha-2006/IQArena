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

const RUBBLE_COLORS = ['#E11D48', '#BE123C', '#9F1239', '#475569', '#1E293B', '#FB7185'];
const FLOOR_DUST_COLORS = [
  'rgba(226,232,240,0.68)',
  'rgba(203,213,225,0.6)',
  'rgba(254,205,211,0.52)',
  'rgba(148,163,184,0.45)',
];

interface RubbleSpec {
  id: number;
  color: string;
  size: number;
  isDust: boolean;
  startXRatio: number; // -0.5..0.5 of viewport width
  driftX: number;
  delay: number;
  duration: number;
  rot: number;
  shape: 'rect' | 'tri' | 'shard';
}

interface FloorPuffSpec {
  id: number;
  xPct: number;
  size: number;
  driftX: number;
  riseY: number;
  delay: number;
  color: string;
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

const MAX_FALL_PIECES = 64;

/**
 * Deterministic PRNG so debris & tremor harmonics look organic yet stay balanced across viewports.
 */
function createRng(seed: number) {
  let state = (seed * 1664525 + 1013904223) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/**
 * Gathers visible, non-overlapping on-screen UI elements so pieces drop cleanly under gravity
 * without transforming off-screen DOM nodes or double-transforming nested children.
 */
function collectFallingElements(roots: Element[], vw: number, vh: number): (HTMLElement | SVGElement)[] {
  const result: (HTMLElement | SVGElement)[] = [];
  const seen = new Set<Element>();

  const isVisibleInViewport = (el: Element) => {
    const r = el.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return false;
    return r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
  };

  const visit = (node: Element) => {
    if (result.length >= MAX_FALL_PIECES) return;
    if (!(node instanceof HTMLElement) && !(node instanceof SVGElement)) return;
    if (seen.has(node)) return;
    if (node.getAttribute('aria-hidden') === 'true') return;
    if (node.hasAttribute('data-quake-ignore')) return;

    const style = window.getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
      return;
    }

    // Keep explicit cohesive units intact (GiftBoxTile, ArenaTeamCard, etc.)
    if (node.hasAttribute('data-quake-piece')) {
      if (isVisibleInViewport(node)) {
        seen.add(node);
        result.push(node);
      }
      return;
    }

    // Keep sticky side panels intact so they don't break into orphaned icons
    if (node.tagName.toUpperCase() === 'ASIDE') {
      if (isVisibleInViewport(node)) {
        seen.add(node);
        result.push(node);
      }
      return;
    }

    const upperTag = node.tagName.toUpperCase();

    if (upperTag === 'SVG' || ATOMIC_TAGS.has(upperTag)) {
      if (isVisibleInViewport(node)) {
        seen.add(node);
        result.push(node);
      }
      return;
    }

    const hasChildren = node.children.length > 0;
    const hasBgOrBorder =
      (style.backgroundColor &&
        style.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
        style.backgroundColor !== 'transparent') ||
      parseFloat(style.borderTopWidth) > 0;

    if (!hasChildren) {
      const text = (node.textContent || '').trim();
      if ((text.length > 0 || hasBgOrBorder) && isVisibleInViewport(node)) {
        seen.add(node);
        result.push(node);
      }
      return;
    }

    Array.from(node.children).forEach(visit);
  };

  roots.forEach((root) => Array.from(root.children).forEach(visit));
  return result;
}

/**
 * Generates an organic multi-axis seismic waveform:
 * - P-wave onset tremor (subtle rising build)
 * - Violent S-wave jolt (peak right at the WRONG collision)
 * - Low-frequency rolling exponential decay
 */
function buildSeismicSteps(
  rng: () => number,
  options: { count: number; peakX: number; peakY: number; peakRot: number; peakAtRatio: number },
) {
  const steps: Array<{ x: number; y: number; rotation: number }> = [];
  for (let i = 0; i < options.count; i++) {
    const t = i / Math.max(1, options.count - 1);
    const envelope =
      t < options.peakAtRatio
        ? 0.25 + 0.75 * (t / Math.max(0.01, options.peakAtRatio))
        : Math.exp(-3.4 * (t - options.peakAtRatio));
    // Mix dual-frequency sine harmonics + small stochastic noise for realistic ground sway
    const hx = Math.sin(i * 2.15) * 0.7 + Math.sin(i * 4.7) * 0.3;
    const hy = Math.cos(i * 1.85) * 0.65 + (rng() - 0.5) * 0.7;
    const hr = Math.sin(i * 1.6 + 0.8) * 0.75 + (rng() - 0.5) * 0.5;
    steps.push({
      x: hx * options.peakX * envelope,
      y: hy * options.peakY * envelope,
      rotation: hr * options.peakRot * envelope,
    });
  }
  return steps;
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

  const { rubble, floorPuffs } = useMemo(() => {
    const rng = createRng(seed + 17);
    const shapes: RubbleSpec['shape'][] = ['rect', 'tri', 'shard'];
    const rubbleList: RubbleSpec[] = Array.from({ length: 56 }, (_, i) => {
      const isDust = i % 5 === 0;
      return {
        id: i,
        color: RUBBLE_COLORS[i % RUBBLE_COLORS.length],
        size: isDust ? 18 + rng() * 14 : i % 3 === 0 ? 11 + rng() * 5 : 6 + rng() * 4,
        isDust,
        startXRatio: rng() - 0.5,
        driftX: (rng() - 0.5) * 180,
        delay: 0.28 + rng() * 0.75,
        duration: isDust ? 1.7 + rng() * 0.8 : 0.95 + rng() * 0.7,
        rot: (rng() > 0.5 ? 1 : -1) * (180 + rng() * 420),
        shape: shapes[i % shapes.length],
      };
    });
    const puffList: FloorPuffSpec[] = Array.from({ length: 18 }, (_, i) => ({
      id: i,
      xPct: 4 + (i / 17) * 92 + (rng() - 0.5) * 4,
      size: 44 + rng() * 54,
      driftX: (rng() - 0.5) * 90,
      riseY: -(26 + rng() * 48),
      delay: 0.72 + rng() * 0.55,
      color: FLOOR_DUST_COLORS[i % FLOOR_DUST_COLORS.length],
    }));
    return { rubble: rubbleList, floorPuffs: puffList };
  }, [seed]);

  useEffect(() => {
    if (!triggerKey || triggerKey === lastTriggerRef.current) return;
    lastTriggerRef.current = triggerKey;
    setSeed((s) => s + 1);
    setActive(true);

    // Keep exact 4200ms runtime (2400ms reduced-motion) synchronized with Handler/Team answer reveals
    const timer = window.setTimeout(() => {
      setActive(false);
    }, reducedMotion ? 2400 : 4200);
    return () => window.clearTimeout(timer);
  }, [triggerKey, reducedMotion]);

  // Play synchronized seismic rumble, slam, buzzer, floor thuds & reassembly soundscape
  useEffect(() => {
    if (!active || seed === 0) return;
    playWrongSfx({ subtle: reducedMotion });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, seed]);

  // Synchronized 4-act seismic physics sequence with clean transition lock & guaranteed restore
  useEffect(() => {
    if (!active || reducedMotion || !overlayRef.current) return;

    const root = overlayRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rng = createRng(seed * 97 + 31);
    let frameId = 0;
    let masterTl: gsap.core.Timeline | null = null;
    let tiltReady = false;
    let isReassembling = false;
    let quakeTargets: HTMLElement[] = [];
    let fallPieces: (HTMLElement | SVGElement)[] = [];

    const restoreAll = () => {
      if (quakeTargets.length > 0) {
        gsap.killTweensOf(quakeTargets);
        gsap.set(quakeTargets, { clearProps: 'transform,transition,willChange' });
      }
      if (fallPieces.length > 0) {
        gsap.killTweensOf(fallPieces);
        gsap.set(fallPieces, { clearProps: 'transform,opacity,zIndex,transition,willChange' });
      }
    };

    const runQuake = () => {
      const header = document.querySelector<HTMLElement>('[data-quake-header-root]');
      const mainShell = document.querySelector<HTMLElement>('[data-quake-shell]');
      quakeTargets = [header, mainShell].filter((el): el is HTMLElement => Boolean(el));

      const roots: Element[] = [];
      if (header) roots.push(header);
      if (mainShell) roots.push(mainShell);

      // Batch ALL DOM geometry reads BEFORE any GSAP transform writes (zero layout thrash)
      fallPieces = collectFallingElements(roots, vw, vh);
      const snapshots = fallPieces.map((el) => {
        const rect = el.getBoundingClientRect();
        const floorMargin = 6 + rng() * 14;
        const groundDropY = Math.max(0, vh - rect.bottom - floorMargin);
        const maxLeft = -Math.max(0, rect.left - 8);
        const maxRight = Math.max(0, vw - rect.right - 8);
        // Subtle radial scatter away from viewport center on shockwave impact
        const centerOffset = (rect.left + rect.width / 2 - vw / 2) / Math.max(vw / 2, 1);
        const rawScatter = centerOffset * 36 + (rng() - 0.5) * 62;
        const shiftX = Math.max(maxLeft, Math.min(maxRight, rawScatter));
        const rot = (centerOffset >= 0 ? 1 : -1) * (8 + rng() * 26);
        const heightNorm = 1 - Math.min(1, Math.max(0, rect.bottom / Math.max(vh, 1)));
        // Break loose bottom-to-top right after S-wave impact hits at 0.36s
        const delay = 0.42 + heightNorm * 0.3 + rng() * 0.1;
        // Realistic gravity timing scaled by drop height (~sqrt(2d/g))
        const fallDur = Math.max(0.32, Math.min(0.76, Math.sqrt(Math.max(groundDropY, 40) / 1600)));
        return { el, groundDropY, shiftX, rot, delay, fallDur };
      });

      // Lock CSS transitions off while GSAP drives transforms (eliminates CSS-vs-GSAP stutter)
      if (quakeTargets.length > 0) {
        gsap.set(quakeTargets, { transition: 'none', willChange: 'transform' });
      }
      if (fallPieces.length > 0) {
        gsap.set(fallPieces, { transition: 'none', willChange: 'transform' });
      }

      masterTl = gsap.timeline({
        onComplete: restoreAll,
      });

      // ACT 1 & 2: Organic P-wave onset -> S-wave collision slam (0.36s) -> decaying ground roll
      if (quakeTargets.length > 0) {
        const steps = buildSeismicSteps(rng, {
          count: 26,
          peakX: 18,
          peakY: 14,
          peakRot: 1.05,
          peakAtRatio: 0.36,
        });
        const stepDur = 0.036;
        steps.forEach((s, i) => {
          masterTl!.to(
            quakeTargets,
            {
              x: s.x,
              y: s.y,
              rotation: s.rotation,
              duration: stepDur,
              ease: 'sine.inOut',
            },
            i * stepDur,
          );
        });
        masterTl.to(
          quakeTargets,
          { x: 0, y: 0, rotation: 0, duration: 0.22, ease: 'power3.out' },
          steps.length * stepDur,
        );
      }

      // ACT 3: Gravity collapse to floor + damped double-bounce angular settle
      snapshots.forEach(({ el, groundDropY, shiftX, rot, delay, fallDur }, idx) => {
        const bounceH = Math.min(38, Math.max(8, groundDropY * 0.12));
        const microBounceH = bounceH * 0.32;

        // Brief breakaway lean right before dropping
        masterTl!.to(
          el,
          {
            rotation: rot * 0.18,
            duration: 0.08,
            ease: 'power1.out',
          },
          Math.max(0, delay - 0.08),
        );

        // Gravity acceleration straight to the floor
        masterTl!.to(
          el,
          {
            x: shiftX,
            y: groundDropY,
            rotation: rot,
            duration: fallDur,
            ease: 'power2.in',
          },
          delay,
        );

        // Primary bounce + angular settle
        const t1 = delay + fallDur;
        masterTl!.to(
          el,
          {
            y: Math.max(0, groundDropY - bounceH),
            rotation: rot * 0.88,
            duration: 0.13,
            ease: 'power2.out',
          },
          t1,
        );
        masterTl!.to(
          el,
          {
            y: groundDropY,
            rotation: rot * 1.03,
            duration: 0.14,
            ease: 'power2.in',
          },
          t1 + 0.13,
        );

        // Micro secondary settle rock
        const t2 = t1 + 0.27;
        masterTl!.to(
          el,
          {
            y: Math.max(0, groundDropY - microBounceH),
            rotation: rot * 0.98,
            duration: 0.08,
            ease: 'power1.out',
          },
          t2,
        );
        masterTl!.to(
          el,
          {
            y: groundDropY,
            rotation: rot,
            duration: 0.09,
            ease: 'power1.in',
          },
          t2 + 0.08,
        );

        // ACT 4: Smooth magnetic reassembly back to exact resting coordinates (2.60s -> 3.65s)
        const returnStagger = (idx % 9) * 0.022 + rng() * 0.06;
        masterTl!.to(
          el,
          {
            x: 0,
            y: 0,
            rotation: 0,
            opacity: 1,
            duration: 0.68,
            ease: 'back.out(1.08)',
          },
          2.62 + returnStagger,
        );
      });

      // Stop accepting pointer aftershocks once reassembly begins
      masterTl.call(() => {
        isReassembling = true;
      }, undefined, 2.55);
    };

    // Wait 1 frame so newly switched views (e.g. gift boxes after wrong submit) finish mounting
    frameId = window.requestAnimationFrame(runQuake);

    // Overlay FX context (vignette pulse, cracks, falling debris, floor dust clouds, WRONG slam)
    const ctx = gsap.context(() => {
      // Initial tension pulse + sharp impact flash right at collision (0.36s)
      gsap.fromTo(
        '[data-quake-flash]',
        { opacity: 0.18 },
        { opacity: 0, duration: 0.28, ease: 'power1.out' },
      );
      gsap.fromTo(
        '[data-quake-flash]',
        { opacity: 0.58 },
        { opacity: 0, duration: 0.55, delay: 0.35, ease: 'power3.out' },
      );

      // Vignette intensifies on impact then fades smoothly during reassembly
      gsap.fromTo(
        '[data-quake-vignette]',
        { opacity: 0.25 },
        { opacity: 1, duration: 0.35, ease: 'power2.out' },
      );
      gsap.to('[data-quake-vignette]', {
        opacity: 0,
        duration: 0.9,
        delay: 2.75,
        ease: 'power2.in',
      });

      // Jagged fault-line cracks split outward right on collision
      gsap.utils.toArray<SVGPathElement>('[data-quake-crack]').forEach((path, idx) => {
        const len = path.getTotalLength?.() || 380;
        gsap.set(path, { strokeDasharray: len, strokeDashoffset: len, opacity: 0.94 });
        gsap.to(path, {
          strokeDashoffset: 0,
          duration: 0.36,
          delay: 0.34 + idx * 0.045,
          ease: 'power4.out',
        });
        gsap.to(path, {
          opacity: 0,
          duration: 0.72,
          delay: 2.72,
          ease: 'power1.in',
        });
      });

      // Falling debris & ambient dust motes (settle cleanly near bottom edge)
      const pieces = root.querySelectorAll<HTMLElement>('[data-rubble]');
      pieces.forEach((el, idx) => {
        const r = rubble[idx % rubble.length];
        if (!r) return;
        const startX = r.startXRatio * vw;
        gsap.fromTo(
          el,
          {
            x: startX,
            y: -vh * 0.56,
            opacity: r.isDust ? 0.5 : 0.95,
            rotation: 0,
            scale: r.isDust ? 0.9 : 1,
          },
          {
            x: startX + r.driftX,
            y: vh * 0.49,
            opacity: r.isDust ? 0.14 : 0.85,
            rotation: r.rot,
            scale: r.isDust ? 1.9 : 0.85,
            duration: r.duration,
            delay: r.delay,
            ease: r.isDust ? 'power1.inOut' : 'power2.in',
          },
        );
        gsap.to(el, {
          opacity: 0,
          duration: 0.5,
          delay: Math.max(2.35, r.delay + r.duration * 0.85),
          ease: 'power1.out',
        });
      });

      // Floor dust clouds billowing outward as heavy UI elements hit the ground
      const puffs = root.querySelectorAll<HTMLElement>('[data-floor-puff]');
      puffs.forEach((el, idx) => {
        const p = floorPuffs[idx % floorPuffs.length];
        if (!p) return;
        gsap.fromTo(
          el,
          { x: 0, y: 18, scale: 0.35, opacity: 0 },
          {
            x: p.driftX,
            y: p.riseY,
            scale: 1.55,
            opacity: 0.72,
            duration: 0.55,
            delay: p.delay,
            ease: 'power2.out',
          },
        );
        gsap.to(el, {
          scale: 2.2,
          y: p.riseY - 22,
          opacity: 0,
          duration: 1.15,
          delay: p.delay + 0.45,
          ease: 'power1.out',
        });
      });

      // Kinetic boxless WRONG letters hurtling in from left/right/top & slamming together at 0.36s
      const letters = gsap.utils.toArray<HTMLElement>('[data-wrong-letter]');
      const origins = [
        { x: -vw * 0.68, y: -28, rotation: -18 },
        { x: -vw * 0.5, y: 14, rotation: -10 },
        { x: 0, y: -vh * 0.58, rotation: 6 },
        { x: vw * 0.5, y: 14, rotation: 10 },
        { x: vw * 0.68, y: -28, rotation: 18 },
      ];

      letters.forEach((el, idx) => {
        const from = origins[idx] ?? { x: 0, y: -vh * 0.5, rotation: 0 };
        gsap.fromTo(
          el,
          { x: from.x, y: from.y, rotation: from.rotation, scale: 1.48, opacity: 0 },
          {
            x: 0,
            y: 0,
            rotation: idx % 2 === 0 ? -2 : 2,
            scale: 1,
            opacity: 1,
            duration: 0.32,
            delay: 0.04 + (idx === 2 ? 0.03 : 0),
            ease: 'power4.in',
          },
        );
        // Tactile collision squash + steady settle straight (no rubbery wobble)
        gsap.to(el, {
          rotation: 0,
          scaleY: 0.92,
          scaleX: 1.07,
          duration: 0.08,
          delay: 0.36,
          ease: 'power2.out',
        });
        gsap.to(el, {
          scaleY: 1,
          scaleX: 1,
          duration: 0.24,
          delay: 0.44,
          ease: 'power3.out',
        });
        // Enable subtle cursor tilt only after collision settles
        if (idx === letters.length - 1) {
          gsap.delayedCall(0.62, () => {
            tiltReady = true;
          });
        }
        // Clean gravity release & fade right as page reassembles
        gsap.to(el, {
          y: vh * 0.24,
          rotation: (idx % 2 === 0 ? -1 : 1) * (12 + idx * 3),
          opacity: 0,
          scale: 0.86,
          duration: 0.52,
          delay: 2.95 + idx * 0.03,
          ease: 'power3.in',
        });
      });

      // Horizontal slash & dual expanding shockwave rings at exact collision time (0.36s)
      gsap.fromTo(
        '[data-wrong-slash]',
        { scaleX: 0, opacity: 1 },
        { scaleX: 1.5, opacity: 0, duration: 0.48, delay: 0.35, ease: 'expo.out' },
      );
      gsap.fromTo(
        '[data-wrong-impact-ring]',
        { scale: 0.2, opacity: 0.92 },
        { scale: 3.4, opacity: 0, duration: 0.78, delay: 0.35, ease: 'expo.out' },
      );
      gsap.fromTo(
        '[data-wrong-impact-ring-2]',
        { scale: 0.15, opacity: 0.65 },
        { scale: 2.4, opacity: 0, duration: 0.68, delay: 0.44, ease: 'expo.out' },
      );

      // Subtitle & credit loss
      gsap.fromTo(
        '[data-wrong-meta]',
        { y: 14, opacity: 0, scale: 0.92 },
        { y: 0, opacity: 1, scale: 1, duration: 0.32, delay: 0.48, ease: 'power3.out' },
      );
      gsap.to('[data-wrong-meta]', {
        y: 22,
        opacity: 0,
        duration: 0.38,
        delay: 2.9,
        ease: 'power2.in',
      });
    }, root);

    // Subtle 3D tilt engaged only after slam stabilizes
    const qRotX = wordRef.current
      ? gsap.quickTo(wordRef.current, 'rotationX', { duration: 0.4, ease: 'power3.out' })
      : null;
    const qRotY = wordRef.current
      ? gsap.quickTo(wordRef.current, 'rotationY', { duration: 0.4, ease: 'power3.out' })
      : null;

    const onMouseMove = (e: MouseEvent) => {
      if (!tiltReady || isReassembling || !qRotX || !qRotY) return;
      const nx = (e.clientX / Math.max(vw, 1) - 0.5) * 2;
      const ny = (e.clientY / Math.max(vh, 1) - 0.5) * 2;
      qRotY(nx * 7);
      qRotX(-ny * 5);
    };

    const onPointerDown = (e: PointerEvent) => {
      const layer = aftershockRef.current;
      if (!layer || isReassembling) return;
      playAftershockSfx();

      const ring = document.createElement('span');
      ring.style.cssText = `
        position:absolute;
        left:${e.clientX}px;
        top:${e.clientY}px;
        width:20px;
        height:20px;
        border:2.5px solid rgba(225,29,72,0.85);
        border-radius:999px;
        transform:translate(-50%,-50%);
        pointer-events:none;
      `;
      layer.appendChild(ring);
      gsap.to(ring, {
        scale: 4.8,
        opacity: 0,
        duration: 0.58,
        ease: 'power2.out',
        onComplete: () => ring.remove(),
      });

      for (let i = 0; i < 8; i++) {
        const angle = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.25;
        const dist = 42 + Math.random() * 58;
        const shard = document.createElement('span');
        shard.style.cssText = `
          position:absolute;
          left:${e.clientX}px;
          top:${e.clientY}px;
          width:8px;
          height:8px;
          background:${RUBBLE_COLORS[i % RUBBLE_COLORS.length]};
          border:1px solid #FFFDF9;
          border-radius:2px;
          transform:translate(-50%,-50%) rotate(45deg);
          pointer-events:none;
        `;
        layer.appendChild(shard);
        gsap.to(shard, {
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist + 38,
          rotation: 190 + Math.random() * 140,
          opacity: 0,
          scale: 0.25,
          duration: 0.62,
          ease: 'power2.out',
          onComplete: () => shard.remove(),
        });
      }

      if (wordRef.current && tiltReady) {
        gsap
          .timeline({ overwrite: 'auto' })
          .to(wordRef.current, { x: -7, y: 3, duration: 0.04, ease: 'none' })
          .to(wordRef.current, { x: 6, y: -2, duration: 0.045, ease: 'none' })
          .to(wordRef.current, { x: -3, y: 1, duration: 0.05, ease: 'none' })
          .to(wordRef.current, { x: 0, y: 0, duration: 0.14, ease: 'power3.out' });
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) restoreAll();
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (aftershockRef.current) aftershockRef.current.innerHTML = '';
      if (masterTl) masterTl.kill();
      restoreAll();
      ctx.revert();
    };
  }, [active, seed, rubble, floorPuffs, reducedMotion]);

  return (
    <AnimatePresence>
      {active && (
        <motion.div
          key={`quake-${seed}`}
          ref={overlayRef}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          aria-live="assertive"
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center overflow-hidden"
          style={{ perspective: '900px' }}
        >
          {!reducedMotion && (
            <>
              {/* Deep crimson seismic viewport edge vignette */}
              <div
                data-quake-vignette
                aria-hidden="true"
                className="absolute inset-0 opacity-0"
                style={{
                  boxShadow:
                    'inset 0 0 110px 28px rgba(190,18,60,0.5), inset 0 0 220px 44px rgba(15,23,42,0.34)',
                }}
              />

              {/* Crisp collision flash */}
              <div
                data-quake-flash
                aria-hidden="true"
                className="absolute inset-0 opacity-0 bg-gradient-to-br from-rose-500/40 via-red-400/20 to-slate-950/35"
              />

              {/* Ground impact contact shadow along bottom edge */}
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-slate-950/40 via-rose-950/15 to-transparent"
              />

              {/* Billowing floor dust puffs erupting when falling UI lands */}
              {floorPuffs.map((p) => (
                <span
                  key={p.id}
                  data-floor-puff
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-6 rounded-full opacity-0 will-change-transform"
                  style={{
                    left: `${p.xPct}%`,
                    width: p.size,
                    height: p.size * 0.65,
                    background: `radial-gradient(circle, ${p.color} 0%, transparent 72%)`,
                    transform: 'translateX(-50%)',
                  }}
                />
              ))}

              {/* Jagged SVG fault-line cracks radiating inward from edges */}
              <svg
                aria-hidden="true"
                viewBox="0 0 1440 900"
                preserveAspectRatio="none"
                className="absolute inset-0 h-full w-full"
              >
                <path
                  data-quake-crack
                  d="M0 130 L118 175 L182 132 L274 228 L352 204 L468 312 L540 340"
                  fill="none"
                  stroke="#FFFDF9"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'drop-shadow(0 0 6px rgba(225,29,72,0.88))' }}
                />
                <path
                  data-quake-crack
                  d="M1440 95 L1305 168 L1238 142 L1152 252 L1076 234 L968 348 L890 366"
                  fill="none"
                  stroke="#FFFDF9"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'drop-shadow(0 0 6px rgba(225,29,72,0.88))' }}
                />
                <path
                  data-quake-crack
                  d="M115 900 L198 784 L256 814 L348 686 L430 718 L512 630"
                  fill="none"
                  stroke="#FFFDF9"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'drop-shadow(0 0 6px rgba(225,29,72,0.88))' }}
                />
                <path
                  data-quake-crack
                  d="M1330 900 L1236 776 L1168 806 L1074 676 L998 704 L916 620"
                  fill="none"
                  stroke="#FFFDF9"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{ filter: 'drop-shadow(0 0 6px rgba(225,29,72,0.88))' }}
                />
              </svg>

              {/* Falling paper-cut debris & floating dust motes */}
              {rubble.map((r) => (
                <span
                  key={r.id}
                  data-rubble
                  className="absolute block will-change-transform"
                  style={{
                    width: r.size,
                    height: r.isDust ? r.size : r.shape === 'shard' ? r.size * 1.25 : r.size * 0.8,
                    borderRadius: r.isDust ? '9999px' : '2px',
                    clipPath:
                      !r.isDust && r.shape === 'tri'
                        ? 'polygon(50% 0%, 0% 100%, 100% 100%)'
                        : undefined,
                    backgroundColor: r.isDust ? 'rgba(203,213,225,0.62)' : r.color,
                    border: r.isDust || r.shape === 'tri' ? 'none' : '1px solid rgba(255,253,249,0.75)',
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
          >
            {!reducedMotion && (
              <>
                <span
                  data-wrong-slash
                  aria-hidden="true"
                  className="pointer-events-none absolute h-[4px] w-[88vw] rounded-full bg-gradient-to-r from-transparent via-white to-transparent opacity-0"
                  style={{ boxShadow: '0 0 22px 5px rgba(225,29,72,0.8)' }}
                />
                <span
                  data-wrong-impact-ring
                  aria-hidden="true"
                  className="pointer-events-none absolute h-44 w-44 rounded-full border-[5px] border-rose-500 opacity-0"
                  style={{ boxShadow: '0 0 28px rgba(225,29,72,0.58)' }}
                />
                <span
                  data-wrong-impact-ring-2
                  aria-hidden="true"
                  className="pointer-events-none absolute h-40 w-40 rounded-full border-[3px] border-white/90 opacity-0"
                />
              </>
            )}

            {subtitle && (
              <div
                data-wrong-meta
                className="mb-2 flex items-center gap-1.5 text-rose-700"
                style={{
                  textShadow:
                    '0 2px 0 #FFFDF9, 0 -2px 0 #FFFDF9, 2px 0 0 #FFFDF9, -2px 0 0 #FFFDF9, 0 6px 14px rgba(15,23,42,0.32)',
                }}
              >
                <AlertTriangle className="h-5 w-5" />
                <span className="font-mono text-sm font-extrabold uppercase tracking-[0.26em] sm:text-base">
                  {subtitle}
                </span>
              </div>
            )}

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
                    filter: 'drop-shadow(0 8px 0 rgba(136,19,55,0.9)) drop-shadow(0 16px 20px rgba(15,23,42,0.38))',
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
                    '0 2px 0 #FFFDF9, 0 -2px 0 #FFFDF9, 2px 0 0 #FFFDF9, -2px 0 0 #FFFDF9, 0 8px 16px rgba(15,23,42,0.32)',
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
