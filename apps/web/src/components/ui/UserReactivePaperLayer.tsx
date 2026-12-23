import { useEffect, useMemo, useRef } from 'react';
import gsap from 'gsap';
import type { Stage } from '@cdc/shared';

type ShapeKind = 'plane' | 'star' | 'chevron' | 'diamond' | 'ring' | 'plus' | 'question' | 'spark';
type LayerVariant = 'login' | 'team' | 'handler';

interface ReactiveItem {
  id: number;
  kind: ShapeKind;
  left: string;
  top: string;
  size: number;
  color: string;
  rotate: number;
  depth: number;
}

const STAGE_ACCENTS: Record<Stage, [string, string, string, string]> = {
  EASY: ['#0284C7', '#06B6D4', '#F59E0B', '#FFFDF9'],
  MEDIUM: ['#4F46E5', '#2563EB', '#F59E0B', '#FFFDF9'],
  HARD: ['#EA580C', '#C2410C', '#F59E0B', '#FFFDF9'],
  VERY_HARD: ['#800020', '#5C0A1B', '#F59E0B', '#FFFDF9'],
  TRICK_OR_TREAT: ['#6D28D9', '#EA580C', '#F59E0B', '#FFFDF9'],
};

const LOGIN_ITEMS: ReactiveItem[] = [
  { id: 1, kind: 'star', left: '9%', top: '24%', size: 28, color: '#F59E0B', rotate: 12, depth: 0.9 },
  { id: 2, kind: 'diamond', left: '16%', top: '52%', size: 26, color: '#EA580C', rotate: 18, depth: 1.1 },
  { id: 3, kind: 'chevron', left: '8%', top: '68%', size: 24, color: '#1D4ED8', rotate: -14, depth: 0.75 },
  { id: 4, kind: 'ring', left: '24%', top: '34%', size: 30, color: '#2563EB', rotate: 0, depth: 0.6 },
  { id: 5, kind: 'plus', left: '14%', top: '39%', size: 20, color: '#0F172A', rotate: 22, depth: 0.85 },
  { id: 6, kind: 'star', left: '88%', top: '22%', size: 30, color: '#EA580C', rotate: -16, depth: 1.0 },
  { id: 7, kind: 'diamond', left: '80%', top: '44%', size: 24, color: '#2563EB', rotate: 28, depth: 0.8 },
  { id: 8, kind: 'chevron', left: '91%', top: '54%', size: 26, color: '#F59E0B', rotate: 10, depth: 1.15 },
  { id: 9, kind: 'ring', left: '75%', top: '26%', size: 28, color: '#0F172A', rotate: 0, depth: 0.7 },
  { id: 10, kind: 'plus', left: '84%', top: '34%', size: 22, color: '#1D4ED8', rotate: -20, depth: 0.95 },
  { id: 11, kind: 'diamond', left: '31%', top: '18%', size: 18, color: '#F59E0B', rotate: 10, depth: 0.65 },
  { id: 12, kind: 'star', left: '68%', top: '17%', size: 20, color: '#1D4ED8', rotate: -8, depth: 0.65 },
];

function buildTeamItems(stage: Stage): ReactiveItem[] {
  const [c1, c2, c3] = STAGE_ACCENTS[stage];
  return [
    { id: 1, kind: 'question', left: '3.5%', top: '26%', size: 26, color: c1, rotate: -12, depth: 0.9 },
    { id: 2, kind: 'star', left: '2.5%', top: '50%', size: 22, color: c3, rotate: 16, depth: 1.05 },
    { id: 3, kind: 'diamond', left: '4%', top: '74%', size: 20, color: c2, rotate: 24, depth: 0.8 },
    { id: 4, kind: 'ring', left: '16%', top: '16%', size: 24, color: c1, rotate: 0, depth: 0.65 },
    { id: 5, kind: 'plus', left: '82%', top: '16%', size: 18, color: c2, rotate: 18, depth: 0.75 },
    { id: 6, kind: 'question', left: '94%', top: '29%', size: 26, color: c2, rotate: 14, depth: 1.0 },
    { id: 7, kind: 'star', left: '95%', top: '54%', size: 22, color: c3, rotate: -18, depth: 0.95 },
    { id: 8, kind: 'diamond', left: '93%', top: '76%', size: 20, color: c1, rotate: -10, depth: 0.85 },
    { id: 9, kind: 'chevron', left: '32%', top: '91%', size: 20, color: c1, rotate: -8, depth: 0.7 },
    { id: 10, kind: 'chevron', left: '68%', top: '90%', size: 20, color: c3, rotate: 10, depth: 0.75 },
  ];
}

function buildHandlerItems(stage: Stage): ReactiveItem[] {
  const [c1, c2, c3] = STAGE_ACCENTS[stage];
  return [
    { id: 1, kind: 'spark', left: '4%', top: '22%', size: 22, color: c3, rotate: 12, depth: 0.95 },
    { id: 2, kind: 'ring', left: '3%', top: '46%', size: 24, color: c1, rotate: 0, depth: 0.8 },
    { id: 3, kind: 'diamond', left: '4.5%', top: '72%', size: 20, color: c2, rotate: 18, depth: 1.05 },
    { id: 4, kind: 'plus', left: '12%', top: '15%', size: 18, color: c3, rotate: 20, depth: 0.7 },
    { id: 5, kind: 'plus', left: '86%', top: '15%', size: 18, color: c1, rotate: -18, depth: 0.75 },
    { id: 6, kind: 'spark', left: '94%', top: '24%', size: 24, color: c3, rotate: -14, depth: 0.95 },
    { id: 7, kind: 'ring', left: '95%', top: '50%', size: 22, color: c2, rotate: 0, depth: 0.85 },
    { id: 8, kind: 'diamond', left: '93%', top: '74%', size: 20, color: c1, rotate: -12, depth: 1.0 },
    { id: 9, kind: 'star', left: '24%', top: '91%', size: 20, color: c3, rotate: 8, depth: 0.7 },
    { id: 10, kind: 'star', left: '76%', top: '91%', size: 20, color: c2, rotate: -8, depth: 0.75 },
  ];
}

function PaperShapeSvg({ kind, color, size }: { kind: ShapeKind; color: string; size: number }) {
  const shadow = 'drop-shadow(0 6px 8px rgba(15, 23, 42, 0.2))';

  if (kind === 'star') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ filter: shadow }}>
        <path
          d="M16 2 L20 12 L30 16 L20 20 L16 30 L12 20 L2 16 L12 12 Z"
          fill={color}
          stroke="#FFFDF9"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'spark') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ filter: shadow }}>
        <path
          d="M16 1 L19.2 12.8 L31 16 L19.2 19.2 L16 31 L12.8 19.2 L1 16 L12.8 12.8 Z"
          fill={color}
          stroke="#FFFDF9"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'question') {
    return (
      <div
        className="flex items-center justify-center rounded-lg border-2 border-[#FFFDF9] font-display font-extrabold text-white"
        style={{
          width: size,
          height: size,
          backgroundColor: color,
          fontSize: size * 0.56,
          boxShadow: '0 6px 12px rgba(15,23,42,0.2)',
        }}
      >
        ?
      </div>
    );
  }
  if (kind === 'chevron') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ filter: shadow }}>
        <path
          d="M5 22 L16 8 L27 22 L21 22 L16 15.5 L11 22 Z"
          fill={color}
          stroke="#FFFDF9"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'diamond') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ filter: shadow }}>
        <rect
          x="8"
          y="8"
          width="16"
          height="16"
          rx="3"
          transform="rotate(45 16 16)"
          fill={color}
          stroke="#FFFDF9"
          strokeWidth="2.2"
        />
      </svg>
    );
  }
  if (kind === 'ring') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ filter: shadow }}>
        <circle cx="16" cy="16" r="10" fill="none" stroke="#FFFDF9" strokeWidth="7" />
        <circle cx="16" cy="16" r="10" fill="none" stroke={color} strokeWidth="3.5" />
      </svg>
    );
  }
  if (kind === 'plus') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" style={{ filter: shadow }}>
        <path
          d="M13 4 H19 V13 H28 V19 H19 V28 H13 V19 H4 V13 H13 Z"
          fill={color}
          stroke="#FFFDF9"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" style={{ filter: shadow }}>
      <path
        d="M3 19 L37 5 L27 35 L19 23 Z"
        fill="#FFFDF9"
        stroke="#0F172A"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M37 5 L19 23 L16 32 Z" fill="#E2E8F0" />
      <path d="M3 19 L37 5 L19 23 Z" fill={color} opacity="0.92" />
    </svg>
  );
}

interface UserReactivePaperLayerProps {
  variant?: LayerVariant;
  stage?: Stage;
}

export function UserReactivePaperLayer({
  variant = 'login',
  stage = 'EASY',
}: UserReactivePaperLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null);
  const planeRef = useRef<HTMLDivElement>(null);
  const trailRef = useRef<HTMLDivElement>(null);

  const items = useMemo(() => {
    if (variant === 'team') return buildTeamItems(stage);
    if (variant === 'handler') return buildHandlerItems(stage);
    return LOGIN_ITEMS;
  }, [variant, stage]);

  const palette = useMemo(
    () =>
      variant === 'login'
        ? ['#FFFDF9', '#F59E0B', '#EA580C', '#2563EB']
        : STAGE_ACCENTS[stage],
    [variant, stage],
  );

  const planeColor = variant === 'login' ? '#EA580C' : palette[variant === 'handler' ? 2 : 0];
  const planeSize = variant === 'login' ? 34 : 26;
  const rippleBorderColor = variant === 'login' ? 'rgba(234,88,12,0.75)' : palette[0];

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  useEffect(() => {
    if (reducedMotion || !layerRef.current) return;

    const root = layerRef.current;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-reactive-item]'));
    const centers = nodes.map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });

    const updateCenters = () => {
      nodes.forEach((el, i) => {
        const r = el.getBoundingClientRect();
        centers[i] = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
    };

    const qX = nodes.map((el) => gsap.quickTo(el, 'x', { duration: 0.55, ease: 'power3.out' }));
    const qY = nodes.map((el) => gsap.quickTo(el, 'y', { duration: 0.55, ease: 'power3.out' }));
    const qRot = nodes.map((el) => gsap.quickTo(el, 'rotation', { duration: 0.65, ease: 'power2.out' }));
    const qScale = nodes.map((el) => gsap.quickTo(el, 'scale', { duration: 0.4, ease: 'back.out(1.7)' }));

    // Interactive origami paper plane smoothly following cursor with banking rotation
    const planeEl = planeRef.current;
    const pX = planeEl ? gsap.quickTo(planeEl, 'x', { duration: 0.9, ease: 'power3.out' }) : null;
    const pY = planeEl ? gsap.quickTo(planeEl, 'y', { duration: 0.9, ease: 'power3.out' }) : null;
    const pRot = planeEl ? gsap.quickTo(planeEl, 'rotation', { duration: 0.45, ease: 'power2.out' }) : null;

    let lastX = window.innerWidth * 0.25;
    let lastY = window.innerHeight * 0.35;
    let lastTrailAt = 0;

    if (planeEl) {
      gsap.set(planeEl, { x: lastX, y: lastY, opacity: variant === 'login' ? 0.9 : 0.72 });
    }

    const spawnTrailFleck = (x: number, y: number) => {
      const container = trailRef.current;
      if (!container) return;
      const dot = document.createElement('span');
      const color = palette[Math.floor(Math.random() * palette.length)];
      const sz = 5 + Math.random() * 5;
      dot.style.cssText = `
        position:absolute;
        left:${x}px;
        top:${y}px;
        width:${sz}px;
        height:${sz}px;
        background:${color};
        border:1px solid rgba(255,253,249,0.9);
        border-radius:${Math.random() > 0.5 ? '2px' : '999px'};
        box-shadow:0 3px 6px rgba(15,23,42,0.16);
        transform:translate(-50%,-50%) rotate(${Math.random() * 45}deg);
        pointer-events:none;
      `;
      container.appendChild(dot);
      gsap.to(dot, {
        y: -14 - Math.random() * 18,
        x: (Math.random() - 0.5) * 24,
        rotation: `+=${(Math.random() - 0.5) * 140}`,
        scale: 0.2,
        opacity: 0,
        duration: 0.68,
        ease: 'power2.out',
        onComplete: () => dot.remove(),
      });
    };

    const spawnClickBurst = (x: number, y: number) => {
      const container = trailRef.current;
      if (!container) return;

      const ring = document.createElement('span');
      ring.style.cssText = `
        position:absolute;
        left:${x}px;
        top:${y}px;
        width:18px;
        height:18px;
        border:2.5px solid ${rippleBorderColor};
        border-radius:999px;
        transform:translate(-50%,-50%);
        box-shadow:0 0 0 2px rgba(255,253,249,0.65);
        pointer-events:none;
      `;
      container.appendChild(ring);
      gsap.to(ring, {
        scale: variant === 'login' ? 5.5 : 4.2,
        opacity: 0,
        duration: 0.65,
        ease: 'power2.out',
        onComplete: () => ring.remove(),
      });

      const count = variant === 'login' ? 6 : 5;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const dist = 34 + Math.random() * 28;
        const shard = document.createElement('span');
        shard.style.cssText = `
          position:absolute;
          left:${x}px;
          top:${y}px;
          width:8px;
          height:8px;
          background:${palette[i % palette.length]};
          border:1px solid #FFFDF9;
          border-radius:2px;
          transform:translate(-50%,-50%) rotate(45deg);
          box-shadow:0 3px 6px rgba(15,23,42,0.18);
          pointer-events:none;
        `;
        container.appendChild(shard);
        gsap.to(shard, {
          x: Math.cos(angle) * dist,
          y: Math.sin(angle) * dist - 10,
          rotation: 180 + Math.random() * 140,
          scale: 0,
          opacity: 0,
          duration: 0.62,
          ease: 'power3.out',
          onComplete: () => shard.remove(),
        });
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      const mx = e.clientX;
      const my = e.clientY;
      const dx = mx - lastX;
      const dy = my - lastY;

      if (pX && pY && pRot) {
        pX(mx - 22);
        pY(my - 26);
        const heading = Math.atan2(dy, dx) * (180 / Math.PI);
        if (Math.hypot(dx, dy) > 1.5) {
          pRot(Math.max(-35, Math.min(35, heading * 0.45)));
        }
      }

      nodes.forEach((el, i) => {
        const c = centers[i];
        const depth = Number(el.dataset.depth || 0.8);
        const baseRot = Number(el.dataset.rot || 0);
        const rx = c.x - mx;
        const ry = c.y - my;
        const dist = Math.hypot(rx, ry);
        const radius = 210;

        if (dist < radius && dist > 1) {
          const force = (1 - dist / radius) * 32 * depth;
          qX[i]((rx / dist) * force);
          qY[i]((ry / dist) * force);
          qRot[i](baseRot + (rx / dist) * 26);
          qScale[i](1 + (1 - dist / radius) * 0.22);
        } else {
          const nx = (mx / Math.max(window.innerWidth, 1) - 0.5) * 14 * depth;
          const ny = (my / Math.max(window.innerHeight, 1) - 0.5) * 10 * depth;
          qX[i](nx);
          qY[i](ny);
          qRot[i](baseRot);
          qScale[i](1);
        }
      });

      const now = performance.now();
      if (now - lastTrailAt > 56 && Math.hypot(dx, dy) > 10) {
        lastTrailAt = now;
        spawnTrailFleck(mx, my);
      }

      lastX = mx;
      lastY = my;
    };

    const onClick = (e: MouseEvent) => {
      spawnClickBurst(e.clientX, e.clientY);
      nodes.forEach((el, i) => {
        const c = centers[i];
        if (Math.hypot(c.x - e.clientX, c.y - e.clientY) < 280) {
          gsap.fromTo(
            el,
            { scale: 1.3 },
            { scale: 1, duration: 0.52, ease: 'elastic.out(1, 0.45)', overwrite: 'auto' },
          );
        }
      });
    };

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('click', onClick, { passive: true });
    window.addEventListener('resize', updateCenters, { passive: true });

    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('click', onClick);
      window.removeEventListener('resize', updateCenters);
      if (trailRef.current) {
        trailRef.current.innerHTML = '';
      }
      nodes.forEach((el) => gsap.killTweensOf(el));
      if (planeEl) gsap.killTweensOf(planeEl);
    };
  }, [reducedMotion, variant, palette, rippleBorderColor]);

  return (
    <div
      ref={layerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[2] overflow-hidden select-none"
    >
      {/* Floating user-reactive paper-cut accents */}
      {items.map((item) => (
        <div
          key={`${variant}-${item.id}`}
          data-reactive-item
          data-depth={item.depth}
          data-rot={item.rotate}
          className="absolute will-change-transform"
          style={{
            left: item.left,
            top: item.top,
            transform: `rotate(${item.rotate}deg)`,
          }}
        >
          <PaperShapeSvg kind={item.kind} color={item.color} size={item.size} />
        </div>
      ))}

      {/* Interactive origami paper-plane follower */}
      {!reducedMotion && (
        <div
          ref={planeRef}
          className="absolute left-0 top-0 opacity-0 will-change-transform"
        >
          <PaperShapeSvg kind="plane" color={planeColor} size={planeSize} />
        </div>
      )}

      {/* Transient paper flecks & click burst ripples */}
      <div ref={trailRef} className="absolute inset-0 overflow-hidden" />
    </div>
  );
}
