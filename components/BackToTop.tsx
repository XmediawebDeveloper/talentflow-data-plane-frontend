'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ArrowUp } from 'lucide-react';

/* "Back to top" pill, bottom centre of the page column. On phones (below md) it is a
   half circle docked flush on the bottom edge of the SCREEN instead (fixed: the scroller's
   own bottom padding, kept for the My Activities button, would lift a sticky one), arrow
   only. Lives as the last
   child of #main-content (the page's real scroller): a zero-height sticky
   strip keeps it at the bottom of that column, so it centres on the content
   rather than on the screen with the sidebar, and stays clear of the
   background-tasks dock in the bottom-right corner.
   Shows after ~1.5 screens of scrolling; fades in and out. */
export function BackToTop() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [launching, setLaunching] = useState(false);
  const launchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const el = document.getElementById('main-content');
    if (!el) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      setVisible(el.scrollTop > el.clientHeight * 1.5);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    // Recheck on route change: the new page may start at a different offset.
    frame = requestAnimationFrame(update);
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [pathname]);

  useEffect(() => () => {
    if (launchTimer.current) clearTimeout(launchTimer.current);
  }, []);

  const toTop = () => {
    const el = document.getElementById('main-content');
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    // Keyboard users continue from the top of the page.
    el.focus({ preventScroll: true });
    if (!reduce) {
      setLaunching(true);
      if (launchTimer.current) clearTimeout(launchTimer.current);
      launchTimer.current = setTimeout(() => setLaunching(false), 450);
    }
  };

  return (
    <div className="sticky bottom-0 z-30 h-0 shrink-0 pointer-events-none">
      <button
        type="button"
        onClick={toTop}
        tabIndex={visible ? 0 : -1}
        aria-hidden={!visible}
        className={`tf-back-to-top group absolute bottom-6 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white border border-gray-200 text-sm font-medium text-gray-700 whitespace-nowrap shadow-lg
          max-md:fixed max-md:bottom-0 max-md:h-8 max-md:w-16 max-md:justify-center max-md:gap-0 max-md:px-0 max-md:rounded-b-none max-md:rounded-t-full max-md:border-b-0 max-md:shadow-[0_-4px_12px_-4px_color-mix(in_srgb,var(--foreground)_22%,transparent)]
          transition-[opacity,translate,scale,visibility,box-shadow,background-color] duration-200 ease-[cubic-bezier(.22,1,.36,1)]
          hover:-translate-y-0.5 hover:shadow-xl hover:bg-gray-50 hover:text-gray-900 active:scale-95 active:translate-y-0
          max-md:hover:translate-y-0 max-md:active:scale-100
          motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100
          ${visible ? 'opacity-100 visible pointer-events-auto' : 'opacity-0 invisible translate-y-3 scale-95 max-md:translate-y-full max-md:scale-100'}`}
      >
        <ArrowUp
          aria-hidden
          className={`w-4 h-4 max-md:w-5 max-md:h-5 max-md:mt-0.5 shrink-0 transition-[translate,opacity] duration-300 ease-out motion-reduce:transition-none ${launching ? '-translate-y-3 opacity-0' : 'group-hover:-translate-y-0.5 motion-reduce:group-hover:translate-y-0'}`}
        />
        <span className="max-md:sr-only">Back to top</span>
      </button>
    </div>
  );
}
