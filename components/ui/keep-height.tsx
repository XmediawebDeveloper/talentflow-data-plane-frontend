'use client';

import { useEffect, useRef, type ReactNode } from 'react';

/**
 * Holds a table (or list) at its last loaded height while the next page is
 * loading (`settled` false), so the skeleton / refresh does not collapse the
 * block and make the pager jump. Once the rows are in, the block fits them: a
 * short last page ends where its rows end, with the pager right below and no
 * empty gap. `resetKey` (page size, total, filters…) forgets the held height.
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
  const lastRef = useRef(0);
  const keyRef = useRef(resetKey);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (keyRef.current !== resetKey) {
      keyRef.current = resetKey;
      lastRef.current = 0;
    }
    if (!settled) {
      el.style.minHeight = lastRef.current ? `${Math.ceil(lastRef.current)}px` : '';
      return;
    }
    el.style.minHeight = '';
    const measure = () => {
      lastRef.current = el.getBoundingClientRect().height;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [settled, resetKey]);

  return <div ref={ref} className={className} {...rest}>{children}</div>;
}
