'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Keeps a table (or list) the height of its tallest page, so paging to a shorter
 * last page, or a page still loading, does not shrink the block and pull the
 * pager and everything below it up. Heights are measured only while `settled`
 * (not loading); `resetKey` (page size, total, filters…) starts a fresh measure.
 */
export default function KeepHeight({
  settled,
  resetKey,
  className,
  children,
  ...rest
}: {
  settled: boolean;
  resetKey?: string | number;
  className?: string;
  children: ReactNode;
} & Omit<React.HTMLAttributes<HTMLDivElement>, 'className' | 'children'>) {
  const ref = useRef<HTMLDivElement>(null);
  const maxRef = useRef(0);
  const keyRef = useRef(resetKey);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (keyRef.current !== resetKey) {
      keyRef.current = resetKey;
      maxRef.current = 0;
      el.style.minHeight = '';
    }
    if (!settled) return;
    const measure = () => {
      // Measure the content itself, not the min-height we set.
      const prev = el.style.minHeight;
      el.style.minHeight = '';
      const h = el.getBoundingClientRect().height;
      el.style.minHeight = prev;
      if (h > maxRef.current) {
        maxRef.current = h;
        el.style.minHeight = `${Math.ceil(h)}px`;
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [settled, resetKey]);

  return <div ref={ref} className={className} {...rest}>{children}</div>;
}
