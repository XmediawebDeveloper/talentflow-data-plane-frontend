'use client';

import { useEffect } from 'react';

/**
 * Phones: the on-screen keyboard covers the bottom of the page without resizing it
 * (iOS Safari, Android Chrome), so a bottom-sheet popup with a focused input ended
 * up under the keyboard. This keeps `--kb-inset` on <html> = how much of the
 * screen's bottom the keyboard hides (0 when closed). The Dialog / AlertDialog
 * bottom sheet sits above it (`bottom-[var(--kb-inset,0px)]`). Mounted once in
 * the root layout; renders nothing.
 */
export default function KeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const root = document.documentElement;
    let last = -1;
    const update = () => {
      const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      if (inset === last) return;
      last = inset;
      root.style.setProperty('--kb-inset', `${inset}px`);
      // Once the popup has moved up, keep the field being typed in on screen.
      const el = document.activeElement as HTMLElement | null;
      if (inset > 0 && el?.closest('[role="dialog"],[role="alertdialog"]')) {
        requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest' }));
      }
    };
    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      root.style.removeProperty('--kb-inset');
    };
  }, []);
  return null;
}
