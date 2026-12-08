import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';

interface PreloaderProps {
  onComplete: () => void;
}

export function Preloader({ onComplete }: PreloaderProps) {
  const [count, setCount] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || /jsdom/i.test(navigator.userAgent)) {
      setCount(100);
      setDone(true);
      onComplete();
      return;
    }

    let frame = 0;
    const start = performance.now();
    const duration = 1250;

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setCount(Math.round(eased * 100));

      if (p < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        setTimeout(() => {
          setDone(true);
          setTimeout(onComplete, 520);
        }, 120);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [onComplete]);

  return (
    <AnimatePresence>
      {!done && (
        <motion.div
          aria-label="Loading KDesk-Catalog"
          initial={{ y: 0 }}
          exit={{
            y: '-100%',
            transition: { duration: 0.7, ease: [0.77, 0, 0.175, 1] },
          }}
          className="fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden bg-[#14143A] px-6 py-8 text-[#FAFAFC] md:px-14 md:py-12"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{
              background:
                'radial-gradient(circle at 25% 30%, rgba(75,79,191,0.6), transparent 55%), radial-gradient(circle at 75% 70%, rgba(46,47,143,0.75), transparent 55%)',
              filter: 'blur(40px)',
            }}
          />

          <div className="relative z-10 flex items-center justify-between text-xs font-semibold uppercase tracking-[0.2em] text-[#DEDCF0]">
            <span>Universal Trust &amp; Compatibility Layer</span>
            <span>Init</span>
          </div>

          <div className="relative z-10 flex flex-col items-start gap-4">
            <div
              style={{
                opacity: 0.25 + (count / 100) * 0.75,
                filter: `blur(${Math.max(0, 10 - (count / 100) * 10)}px)`,
              }}
              className="font-display text-4xl font-bold tracking-tight sm:text-6xl md:text-7xl"
            >
              KDesk-Catalog
            </div>

            <div className="h-[2px] w-full max-w-md overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full bg-[#DEDCF0] transition-[width] duration-75"
                style={{ width: `${count}%` }}
              />
            </div>
          </div>

          <div className="relative z-10 flex items-end justify-between">
            <span className="text-xs uppercase tracking-[0.18em] text-[#DEDCF0]/70">
              Loading shaders &amp; catalog
            </span>
            <span className="font-display text-5xl font-bold tabular-nums md:text-7xl">
              {String(count).padStart(3, '0')}
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
