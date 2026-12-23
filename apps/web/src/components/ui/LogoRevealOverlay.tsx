import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Volume2, VolumeX } from 'lucide-react';

interface LogoRevealOverlayProps {
  visible: boolean;
  onComplete: () => void;
}

const VIDEO_SRC = '/videos/coding-club-reveal.mp4';

export function LogoRevealOverlay({ visible, onComplete }: LogoRevealOverlayProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const doneRef = useRef(false);
  const [muted, setMuted] = useState(false);

  const reducedMotion = useMemo(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }, []);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    onComplete();
  };

  useEffect(() => {
    if (!visible) {
      doneRef.current = false;
      return;
    }

    if (reducedMotion) {
      finish();
      return;
    }

    const video = videoRef.current;
    if (!video) return;

    // Reset & attempt unmuted playback first (usually allowed right after clicking Sign In).
    // Automatically fall back to muted playback if the browser blocks audio autoplay.
    video.currentTime = 0;
    video.muted = false;
    setMuted(false);

    const playPromise = video.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        video.muted = true;
        setMuted(true);
        video.play().catch(() => {
          // If playback still fails (e.g. codec/network issue), reveal the dashboard immediately
          finish();
        });
      });
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKeyDown);

    // Safety fallback so a slow/stalled network can never trap a user on the intro screen
    const fallbackTimer = window.setTimeout(() => {
      finish();
    }, 15000);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(fallbackTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, reducedMotion]);

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  };

  return (
    <AnimatePresence>
      {visible && !reducedMotion && (
        <motion.div
          key="coding-club-reveal"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.04 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black"
          role="dialog"
          aria-modal="true"
          aria-label="Coding Club logo reveal"
        >
          <video
            ref={videoRef}
            src={VIDEO_SRC}
            playsInline
            preload="auto"
            onEnded={finish}
            onError={finish}
            className="h-full w-full object-contain sm:object-cover"
          />

          {/* Subtle translucent controls (sound toggle + skip) */}
          <div className="pointer-events-auto absolute bottom-5 right-5 flex items-center gap-2">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute intro audio' : 'Mute intro audio'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/30 bg-black/45 text-white/90 backdrop-blur-md transition hover:bg-black/70 hover:text-white"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={finish}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-black/45 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white/90 backdrop-blur-md transition hover:bg-black/70 hover:text-white"
            >
              Skip
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
