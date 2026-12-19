'use client';

import { useEffect, useRef, useState, type ComponentProps } from 'react';
import { ResponsiveContainer } from 'recharts';

/**
 * `ResponsiveContainer` that mounts its chart when it scrolls into view, so the
 * chart's draw-in animation plays when the person reaches it, not while it is
 * still off-screen. The wrapper keeps the chart's height (a number, or the
 * parent's via h-full) so nothing jumps when it mounts. Reduced motion is
 * recharts' own default (`isAnimationActive: 'auto'`).
 */
export function InViewResponsiveContainer(props: ComponentProps<typeof ResponsiveContainer>) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (typeof IntersectionObserver === 'undefined') {
      const id = requestAnimationFrame(() => setSeen(true));
      return () => cancelAnimationFrame(id);
    }
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setSeen(true); io.disconnect(); }
    });
    io.observe(el);
    return () => io.disconnect();
  }, [seen]);

  const fixed = typeof props.height === 'number' ? props.height : undefined;
  return (
    <div ref={ref} className="h-full w-full" style={fixed ? { height: fixed } : undefined}>
      {seen && <ResponsiveContainer {...props} />}
    </div>
  );
}
