import { useEffect, useState } from 'react';
import { motion, useSpring } from 'framer-motion';

type CursorMode = 'default' | 'link' | 'drag' | 'view';

export function CustomCursor() {
  const [enabled, setEnabled] = useState(false);
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState<CursorMode>('default');

  const dotX = useSpring(-100, { stiffness: 780, damping: 42 });
  const dotY = useSpring(-100, { stiffness: 780, damping: 42 });
  const ringX = useSpring(-100, { stiffness: 220, damping: 24, mass: 0.45 });
  const ringY = useSpring(-100, { stiffness: 220, damping: 24, mass: 0.45 });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const isFine = window.matchMedia('(pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isSmall = window.innerWidth < 768;

    const active = isFine && !reduced && !isSmall;
    setEnabled(active);
    if (!active) return;

    document.body.classList.add('kdesk-custom-cursor');

    const onMove = (e: PointerEvent) => {
      setVisible(true);
      dotX.set(e.clientX);
      dotY.set(e.clientY);
      ringX.set(e.clientX);
      ringY.set(e.clientY);

      const target = e.target as HTMLElement | null;
      const custom = target?.closest<HTMLElement>('[data-cursor]');
      if (custom?.dataset.cursor) {
        setMode(custom.dataset.cursor as CursorMode);
        return;
      }
      if (target?.closest('a, button, select, input, textarea, [role="button"], [role="tab"]')) {
        setMode('link');
        return;
      }
      setMode('default');
    };

    const onLeave = () => setVisible(false);

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);

    return () => {
      document.body.classList.remove('kdesk-custom-cursor');
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [dotX, dotY, ringX, ringY]);

  if (!enabled || !visible) return null;

  const hasLabel = mode === 'drag' || mode === 'view';
  const expanded = mode !== 'default';

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[90]">
      <motion.div
        style={{ x: dotX, y: dotY, translateX: '-50%', translateY: '-50%' }}
        animate={{ scale: hasLabel ? 0 : mode === 'link' ? 0.55 : 1 }}
        className="fixed left-0 top-0 h-2 w-2 rounded-full bg-[#4B4FBF]"
      />
      <motion.div
        style={{ x: ringX, y: ringY, translateX: '-50%', translateY: '-50%' }}
        animate={{
          width: hasLabel ? 64 : expanded ? 46 : 30,
          height: hasLabel ? 64 : expanded ? 46 : 30,
          backgroundColor: hasLabel
            ? 'rgba(75, 79, 191, 0.92)'
            : expanded
            ? 'rgba(75, 79, 191, 0.12)'
            : 'rgba(75, 79, 191, 0)',
          borderColor: hasLabel ? 'rgba(255, 255, 255, 0.7)' : '#4B4FBF',
        }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        className="fixed left-0 top-0 flex items-center justify-center rounded-full border-[1.5px] text-[10px] font-bold uppercase tracking-[0.14em] text-white"
      >
        {hasLabel ? mode : null}
      </motion.div>
    </div>
  );
}
