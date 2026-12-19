'use client';

import { useEffect, useRef, useState } from 'react';

const reducedMotion = () =>
  typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Eases a number from the value it showed last to `target` (about half a
 * second) — a stat that loads as 0 and then arrives counts up to it. The first
 * value shows as it is. Returns `target` itself under reduced motion and for
 * values that aren't finite numbers. With `from` (e.g. 0) it also counts up
 * on its first appearance, instead of showing the final value at once.
 */
export function useCountUp(target: number, duration = 600, from?: number): number {
  const [shown, setShown] = useState(from ?? target);
  const live = useRef(from ?? target); // the value on screen right now

  useEffect(() => {
    const origin = live.current;
    if (!Number.isFinite(target) || !Number.isFinite(origin) || origin === target || reducedMotion()) {
      live.current = target;
      const id = requestAnimationFrame(() => setShown(target));
      return () => cancelAnimationFrame(id);
    }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      // A frame's timestamp can be a touch earlier than `start`: never below 0.
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      const eased = 1 - Math.pow(1 - t, 3);
      const v = t === 1 ? target : Math.round(origin + (target - origin) * eased);
      live.current = v;
      setShown(v);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);

  return !Number.isFinite(target) || reducedMotion() ? target : shown;
}
