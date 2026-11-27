'use client'

import { useEffect, useState } from 'react';

/** Length of the header menus' close animation (`duration-150`). */
export const MENU_EXIT_MS = 150;

/** Panel classes while a header menu plays its close animation. */
export const MENU_EXIT_CLASS =
  'animate-out fade-out zoom-out-95 slide-out-to-top-1 duration-150 ease-in fill-mode-forwards pointer-events-none';

/**
 * Keeps a header dropdown mounted for its close animation after `open`
 * turns false. `closing` is true during that window. Under reduced motion
 * it unmounts straight away (the panel has `motion-reduce:animate-none`).
 */
export function useMenuPresence(open: boolean) {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (open || !mounted) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = setTimeout(() => setMounted(false), reduce ? 0 : MENU_EXIT_MS);
    return () => clearTimeout(t);
  }, [open, mounted]);

  return { mounted, closing: mounted && !open };
}
