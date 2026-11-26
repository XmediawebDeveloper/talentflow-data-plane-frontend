'use client';

import { useLayoutEffect, useRef, useState } from 'react';

/**
 * The blue underline under a tab strip's current tab, sliding to the next tab
 * instead of jumping. Drop it as the last child of the strip, which must be
 * `relative` — it is positioned inside the strip, so it scrolls sideways with
 * the tabs. Defaults fit the details pages' `.tf-detail-nav` (current tab is
 * `aria-current="page"`, hidden from lg where the nav is a rail); `.tf-tab-line`
 * strips pass `activeSelector=".tf-tab-line-active"` and mark the strip
 * `data-sliding-tabs` so the tab's own underline gives way (globals.css).
 */
export function SlidingTabIndicator({
  activeKey,
  activeSelector = '[aria-current="page"]',
  className = 'lg:hidden',
}: {
  activeKey: string;
  activeSelector?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [box, setBox] = useState<{ left: number; width: number } | null>(null);
  // No slide on first paint: the line appears under the current tab, then moves.
  const [animate, setAnimate] = useState(false);

  useLayoutEffect(() => {
    const strip = ref.current?.parentElement;
    if (!strip) return;
    const measure = () => {
      const tab = strip.querySelector<HTMLElement>(activeSelector);
      setBox(tab ? { left: tab.offsetLeft, width: tab.offsetWidth } : null);
    };
    measure();
    const frame = requestAnimationFrame(() => setAnimate(true));
    const observer = new ResizeObserver(measure);
    observer.observe(strip);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [activeKey, activeSelector]);

  return (
    <span
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none absolute bottom-0 left-0 h-0.5 rounded-full bg-brand-blue dark:bg-blue-600 ${className} ${
        animate ? 'transition-[translate,width] duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none' : ''
      }`}
      style={box ? { width: box.width, translate: `${box.left}px 0` } : { width: 0 }}
    />
  );
}
