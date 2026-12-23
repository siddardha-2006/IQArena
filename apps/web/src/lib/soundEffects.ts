import { useEffect, useState } from 'react';

export type CheerSoundTheme = 'confetti' | 'fireworks' | 'cyber' | 'trophy';

const MUTE_STORAGE_KEY = 'iq-arena-sfx-muted';

let audioCtx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let noiseBuffer: AudioBuffer | null = null;
let mutedState = readInitialMute();
const muteListeners = new Set<(muted: boolean) => void>();

function readInitialMute(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function isSfxMuted(): boolean {
  return mutedState;
}

export function setSfxMuted(muted: boolean): void {
  mutedState = muted;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? 'true' : 'false');
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }
  if (masterGain && audioCtx) {
    try {
      masterGain.gain.setTargetAtTime(muted ? 0 : 0.62, audioCtx.currentTime, 0.02);
    } catch {
      // Ignore audio state errors
    }
  }
  muteListeners.forEach((fn) => fn(muted));
}

export function toggleSfxMuted(): boolean {
  const next = !mutedState;
  setSfxMuted(next);
  return next;
}

export function useSfxMuted(): [boolean, () => void] {
  const [muted, setMuted] = useState<boolean>(mutedState);
  useEffect(() => {
    muteListeners.add(setMuted);
    return () => {
      muteListeners.delete(setMuted);
    };
  }, []);
  return [muted, () => toggleSfxMuted()];
}

function getAudioContext(): { ctx: AudioContext; out: GainNode } | null {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;

  try {
    if (!audioCtx) {
      audioCtx = new AudioCtor();
      const compressor = audioCtx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.18;

      masterGain = audioCtx.createGain();
      masterGain.gain.value = mutedState ? 0 : 0.62;

      masterGain.connect(compressor);
      compressor.connect(audioCtx.destination);
    }

    if (audioCtx.state === 'suspended') {
      void audioCtx.resume().catch(() => {
        // Autoplay policy may block until next user gesture
      });
    }

    if (!masterGain) return null;
    return { ctx: audioCtx, out: masterGain };
  } catch {
    return null;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 2.0);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

// Unlock AudioContext automatically on the first user interaction anywhere in the app
if (typeof window !== 'undefined') {
  const unlock = () => {
    const engine = getAudioContext();
    if (engine && engine.ctx.state === 'running') {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    }
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

interface ToneOpts {
  freq: number;
  endFreq?: number;
  start: number;
  duration: number;
  gain?: number;
  type?: OscillatorType;
  attack?: number;
  filterFreq?: number;
  filterEndFreq?: number;
  filterType?: BiquadFilterType;
  detune?: number;
}

function playTone(ctx: AudioContext, out: AudioNode, opts: ToneOpts): void {
  const osc = ctx.createOscillator();
  const env = ctx.createGain();

  osc.type = opts.type ?? 'triangle';
  osc.frequency.setValueAtTime(opts.freq, opts.start);
  if (opts.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.endFreq), opts.start + opts.duration);
  }
  if (opts.detune) {
    osc.detune.setValueAtTime(opts.detune, opts.start);
  }

  const peak = opts.gain ?? 0.2;
  const attack = Math.min(opts.attack ?? 0.012, opts.duration * 0.4);
  env.gain.setValueAtTime(0.0001, opts.start);
  env.gain.linearRampToValueAtTime(peak, opts.start + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.duration);

  if (opts.filterFreq) {
    const filter = ctx.createBiquadFilter();
    filter.type = opts.filterType ?? 'lowpass';
    filter.frequency.setValueAtTime(opts.filterFreq, opts.start);
    if (opts.filterEndFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, opts.filterEndFreq),
        opts.start + opts.duration,
      );
    }
    osc.connect(filter);
    filter.connect(env);
  } else {
    osc.connect(env);
  }

  env.connect(out);
  osc.start(opts.start);
  osc.stop(opts.start + opts.duration + 0.04);
}

interface NoiseOpts {
  start: number;
  duration: number;
  gain?: number;
  filterType?: BiquadFilterType;
  freq: number;
  endFreq?: number;
  q?: number;
  attack?: number;
}

function playNoise(ctx: AudioContext, out: AudioNode, opts: NoiseOpts): void {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType ?? 'bandpass';
  filter.frequency.setValueAtTime(opts.freq, opts.start);
  if (opts.endFreq !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(30, opts.endFreq),
      opts.start + opts.duration,
    );
  }
  filter.Q.setValueAtTime(opts.q ?? 1.2, opts.start);

  const env = ctx.createGain();
  const peak = opts.gain ?? 0.2;
  const attack = Math.min(opts.attack ?? 0.01, opts.duration * 0.45);
  env.gain.setValueAtTime(0.0001, opts.start);
  env.gain.linearRampToValueAtTime(peak, opts.start + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, opts.start + opts.duration);

  src.connect(filter);
  filter.connect(env);
  env.connect(out);

  const offset = Math.random() * 0.6;
  src.start(opts.start, offset);
  src.stop(opts.start + opts.duration + 0.05);
}

function playFireworkPop(ctx: AudioContext, out: AudioNode, t: number, intensity = 1): void {
  // Initial boom thump
  playTone(ctx, out, {
    freq: 155,
    endFreq: 42,
    start: t,
    duration: 0.24,
    gain: 0.22 * intensity,
    type: 'sine',
    attack: 0.005,
  });
  // Crisp aerial burst
  playNoise(ctx, out, {
    start: t,
    duration: 0.34,
    gain: 0.2 * intensity,
    filterType: 'bandpass',
    freq: 1850,
    endFreq: 520,
    q: 0.9,
    attack: 0.004,
  });
  // Tiny crackle sparkles
  for (let i = 0; i < 6; i++) {
    const dt = 0.06 + i * 0.042 + Math.random() * 0.025;
    playNoise(ctx, out, {
      start: t + dt,
      duration: 0.055,
      gain: (0.09 - i * 0.01) * intensity,
      filterType: 'highpass',
      freq: 3600 + Math.random() * 2400,
      q: 1.5,
      attack: 0.002,
    });
  }
}

function playApplauseShimmer(ctx: AudioContext, out: AudioNode, start: number, duration: number): void {
  // Soft layered rhythmic filtered noise bursts evoking cheering confetti & crowd clap shimmer
  const count = 18;
  for (let i = 0; i < count; i++) {
    const progress = i / count;
    const t = start + progress * duration + Math.random() * 0.045;
    const swell = Math.sin(progress * Math.PI);
    playNoise(ctx, out, {
      start: t,
      duration: 0.09 + Math.random() * 0.05,
      gain: 0.042 * (0.4 + swell * 0.85),
      filterType: 'bandpass',
      freq: 1100 + Math.random() * 1400,
      q: 1.6,
      attack: 0.008,
    });
  }
}

/**
 * Plays a rich, themed victory soundscape synchronized with VictoryCheerOverlay.
 */
export function playCorrectSfx(
  theme: CheerSoundTheme = 'confetti',
  options?: { hasCredits?: boolean; subtle?: boolean },
): void {
  if (mutedState) return;
  const engine = getAudioContext();
  if (!engine) return;
  const { ctx, out } = engine;
  const now = ctx.currentTime + 0.01;
  const hasCredits = options?.hasCredits ?? false;
  const subtle = options?.subtle ?? false;

  try {
    // 1. Dual confetti-cannon pop punch at 0.0s & 0.09s
    if (!subtle) {
      playNoise(ctx, out, {
        start: now,
        duration: 0.12,
        gain: 0.24,
        filterType: 'bandpass',
        freq: 1450,
        endFreq: 420,
        q: 1.1,
        attack: 0.003,
      });
      playTone(ctx, out, {
        freq: 210,
        endFreq: 75,
        start: now,
        duration: 0.12,
        gain: 0.2,
        type: 'sine',
        attack: 0.003,
      });
      playNoise(ctx, out, {
        start: now + 0.09,
        duration: 0.1,
        gain: 0.16,
        filterType: 'bandpass',
        freq: 1900,
        endFreq: 680,
        q: 1.3,
        attack: 0.003,
      });
    }

    // 2. Themed melodic victory fanfare
    if (theme === 'trophy') {
      // Regal brassy fanfare (G4 -> C5 -> E5 -> G5 chord!)
      const notes = [
        { f: 392.0, t: 0.0, d: 0.18 },
        { f: 523.25, t: 0.12, d: 0.18 },
        { f: 659.25, t: 0.24, d: 0.2 },
        { f: 783.99, t: 0.36, d: 0.78 },
      ];
      notes.forEach(({ f, t, d }) => {
        playTone(ctx, out, {
          freq: f,
          start: now + t,
          duration: d,
          gain: 0.16,
          type: 'sawtooth',
          attack: 0.015,
          filterFreq: 2100,
          filterEndFreq: 950,
        });
        playTone(ctx, out, {
          freq: f * 2,
          start: now + t,
          duration: d * 0.85,
          gain: 0.07,
          type: 'triangle',
          attack: 0.012,
        });
      });
      // Golden shimmer chord sustain
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        playTone(ctx, out, {
          freq: f,
          start: now + 0.36 + idx * 0.02,
          duration: 1.05,
          gain: 0.075,
          type: 'sine',
          attack: 0.03,
        });
      });
    } else if (theme === 'fireworks') {
      // Rising whistle + triple aerial firework explosions matching visual bursts!
      playTone(ctx, out, {
        freq: 520,
        endFreq: 1960,
        start: now + 0.02,
        duration: 0.22,
        gain: 0.09,
        type: 'sine',
        attack: 0.02,
      });
      if (!subtle) {
        playFireworkPop(ctx, out, now + 0.18, 0.95);
        playFireworkPop(ctx, out, now + 0.38, 0.85);
        playFireworkPop(ctx, out, now + 0.58, 0.9);
      }
      // Bright sparkling major chord on top
      [523.25, 659.25, 783.99, 987.77, 1318.5].forEach((f, idx) => {
        playTone(ctx, out, {
          freq: f,
          start: now + 0.06 + idx * 0.075,
          duration: 0.72,
          gain: 0.14,
          type: 'triangle',
          attack: 0.01,
        });
      });
    } else if (theme === 'cyber') {
      // Sleek futuristic synth arpeggio (A4 -> C#5 -> E5 -> A5 -> E6)
      const seq = [440, 554.37, 659.25, 880, 1108.73, 1318.51];
      seq.forEach((f, idx) => {
        const t = now + idx * 0.068;
        playTone(ctx, out, {
          freq: f,
          start: t,
          duration: 0.42 + idx * 0.08,
          gain: 0.13,
          type: 'sawtooth',
          attack: 0.008,
          filterFreq: 3200,
          filterEndFreq: 900,
          detune: idx % 2 === 0 ? -4 : 4,
        });
      });
      // Sub-bass warm punch
      playTone(ctx, out, {
        freq: 110,
        endFreq: 55,
        start: now,
        duration: 0.55,
        gain: 0.22,
        type: 'sine',
        attack: 0.01,
      });
    } else {
      // 'confetti' — Joyful glockenspiel/bell major-9th cascade!
      const bell = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
      bell.forEach((f, idx) => {
        const t = now + idx * 0.065;
        playTone(ctx, out, {
          freq: f,
          start: t,
          duration: 0.52 + idx * 0.09,
          gain: 0.16,
          type: 'triangle',
          attack: 0.006,
        });
        playTone(ctx, out, {
          freq: f * 2,
          start: t,
          duration: 0.28,
          gain: 0.055,
          type: 'sine',
          attack: 0.004,
        });
      });
    }

    // 3. Coin / credit rolling ticks synchronized with counter (0.18s -> 1.05s)
    if (hasCredits && !subtle) {
      const tickCount = 7;
      for (let i = 0; i < tickCount; i++) {
        const t = now + 0.2 + i * 0.105;
        playTone(ctx, out, {
          freq: 1200 + i * 145,
          endFreq: 1380 + i * 160,
          start: t,
          duration: 0.085,
          gain: 0.065,
          type: 'sine',
          attack: 0.003,
        });
      }
      // Final triumphant cash-in "ding!"
      playTone(ctx, out, {
        freq: 1567.98,
        start: now + 0.98,
        duration: 0.65,
        gain: 0.13,
        type: 'sine',
        attack: 0.005,
      });
      playTone(ctx, out, {
        freq: 2093.0,
        start: now + 1.02,
        duration: 0.58,
        gain: 0.09,
        type: 'triangle',
        attack: 0.005,
      });
    }

    // 4. Warm celebratory applause/sparkle shimmer bed
    if (!subtle) {
      playApplauseShimmer(ctx, out, now + 0.16, 1.35);
    }
  } catch {
    // Ignore transient audio playback failures
  }
}

/**
 * Playful mini firework sparkle pop for interactive clicks during VictoryCheerOverlay.
 */
export function playCorrectBurstSfx(): void {
  if (mutedState) return;
  const engine = getAudioContext();
  if (!engine) return;
  const { ctx, out } = engine;
  const now = ctx.currentTime + 0.005;

  try {
    const base = 720 + Math.random() * 440;
    playTone(ctx, out, {
      freq: base,
      endFreq: base * 1.65,
      start: now,
      duration: 0.14,
      gain: 0.12,
      type: 'triangle',
      attack: 0.004,
    });
    playNoise(ctx, out, {
      start: now,
      duration: 0.1,
      gain: 0.08,
      filterType: 'highpass',
      freq: 2800,
      q: 1.4,
      attack: 0.002,
    });
  } catch {
    // Ignore
  }
}

/**
 * Plays a seismic earthquake + flying-word slam + game-show buzzer + ground thuds +
 * reassembly shimmer synchronized to WrongEarthquakeOverlay (0.0s -> 3.4s).
 */
export function playWrongSfx(options?: { subtle?: boolean }): void {
  if (mutedState) return;
  const engine = getAudioContext();
  if (!engine) return;
  const { ctx, out } = engine;
  const now = ctx.currentTime + 0.01;
  const subtle = options?.subtle ?? false;

  try {
    if (!subtle) {
      // ACT 1: Deep Seismic Earthquake Rumble (0.0s -> 1.05s)
      playNoise(ctx, out, {
        start: now,
        duration: 1.15,
        gain: 0.34,
        filterType: 'lowpass',
        freq: 155,
        endFreq: 52,
        q: 1.8,
        attack: 0.05,
      });
      playTone(ctx, out, {
        freq: 56,
        endFreq: 32,
        start: now,
        duration: 1.05,
        gain: 0.34,
        type: 'sawtooth',
        attack: 0.04,
        filterFreq: 110,
      });

      // Flying letter air whooshes right before collision (0.06s -> 0.35s)
      [0.05, 0.12, 0.18].forEach((offset, idx) => {
        playNoise(ctx, out, {
          start: now + offset,
          duration: 0.24,
          gain: 0.13 + idx * 0.02,
          filterType: 'bandpass',
          freq: 420 + idx * 140,
          endFreq: 1950 + idx * 240,
          q: 2.2,
          attack: 0.05,
        });
      });

      // Fault-line glass crack snaps (0.06s -> 0.42s)
      [0.08, 0.17, 0.29].forEach((dt) => {
        playNoise(ctx, out, {
          start: now + dt,
          duration: 0.075,
          gain: 0.15,
          filterType: 'highpass',
          freq: 2900 + Math.random() * 1100,
          q: 2.4,
          attack: 0.002,
        });
      });
    }

    // ACT 2: Massive WRONG Word Collision Slam (exact match at ~0.37s!)
    const slamAt = subtle ? now : now + 0.37;
    playTone(ctx, out, {
      freq: 145,
      endFreq: 32,
      start: slamAt,
      duration: 0.42,
      gain: subtle ? 0.2 : 0.42,
      type: 'sine',
      attack: 0.004,
    });
    playNoise(ctx, out, {
      start: slamAt,
      duration: 0.28,
      gain: subtle ? 0.14 : 0.32,
      filterType: 'lowpass',
      freq: 980,
      endFreq: 120,
      q: 1.4,
      attack: 0.003,
    });

    // Unmistakable classic descending game-show "WRONG" buzzer
    // First dissonant buzz stab
    [196.0, 207.65].forEach((f) => {
      playTone(ctx, out, {
        freq: f,
        endFreq: f * 0.94,
        start: slamAt + 0.02,
        duration: 0.26,
        gain: 0.13,
        type: 'sawtooth',
        attack: 0.008,
        filterFreq: 860,
        filterEndFreq: 480,
      });
    });
    // Lower second descending "wah-wah" drop buzzer
    [155.56, 164.81].forEach((f) => {
      playTone(ctx, out, {
        freq: f,
        endFreq: f * 0.72,
        start: slamAt + 0.27,
        duration: 0.62,
        gain: 0.15,
        type: 'sawtooth',
        attack: 0.012,
        filterFreq: 720,
        filterEndFreq: 260,
      });
    });

    if (!subtle) {
      // Ground impact thuds as falling UI pieces hit the floor & bounce (0.98s -> 1.62s)
      const thuds = [
        { t: 1.0, f: 96, g: 0.2 },
        { t: 1.14, f: 84, g: 0.16 },
        { t: 1.29, f: 74, g: 0.14 },
        { t: 1.46, f: 112, g: 0.1 },
        { t: 1.6, f: 68, g: 0.09 },
      ];
      thuds.forEach(({ t, f, g }) => {
        playTone(ctx, out, {
          freq: f,
          endFreq: 34,
          start: now + t,
          duration: 0.16,
          gain: g,
          type: 'sine',
          attack: 0.004,
        });
        playNoise(ctx, out, {
          start: now + t,
          duration: 0.08,
          gain: g * 0.45,
          filterType: 'lowpass',
          freq: 420,
          q: 1.2,
          attack: 0.003,
        });
      });

      // ACT 3: Airy reverse-suction shimmer as elements fly back into place (2.60s -> 3.35s)
      playNoise(ctx, out, {
        start: now + 2.58,
        duration: 0.72,
        gain: 0.1,
        filterType: 'bandpass',
        freq: 340,
        endFreq: 1650,
        q: 1.6,
        attack: 0.46,
      });
      [330, 440, 523.25].forEach((f, idx) => {
        playTone(ctx, out, {
          freq: f,
          endFreq: f * 1.12,
          start: now + 2.75 + idx * 0.12,
          duration: 0.36,
          gain: 0.05,
          type: 'sine',
          attack: 0.08,
        });
      });
    }
  } catch {
    // Ignore transient audio playback failures
  }
}

/**
 * Punchy tremor thud for interactive clicks during WrongEarthquakeOverlay.
 */
export function playAftershockSfx(): void {
  if (mutedState) return;
  const engine = getAudioContext();
  if (!engine) return;
  const { ctx, out } = engine;
  const now = ctx.currentTime + 0.005;

  try {
    playTone(ctx, out, {
      freq: 108,
      endFreq: 36,
      start: now,
      duration: 0.2,
      gain: 0.22,
      type: 'sine',
      attack: 0.004,
    });
    playNoise(ctx, out, {
      start: now,
      duration: 0.12,
      gain: 0.12,
      filterType: 'bandpass',
      freq: 920,
      endFreq: 300,
      q: 1.5,
      attack: 0.003,
    });
  } catch {
    // Ignore
  }
}
