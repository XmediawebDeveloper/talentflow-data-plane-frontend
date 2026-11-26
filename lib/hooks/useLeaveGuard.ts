'use client'

import { useEffect, useState } from 'react';
import { isForcedNavigation } from '@/lib/utils/forcedNavigation';

/**
 * Unsaved-changes guard. While `active`, reloading or closing the tab gets the
 * browser's "Leave site?" prompt, and clicking an in-app link to another page
 * is held: `pendingHref` is set so the page can ask first (then
 * `router.push(pendingHref)` or `clearPending()`). Buttons that navigate with
 * router.push are not caught. Forced sign-out redirects are never blocked.
 */
export function useLeaveGuard(active: boolean) {
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isForcedNavigation()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      e.preventDefault();
      e.stopPropagation();
      setPendingHref(url.pathname + url.search + url.hash);
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [active]);

  return { pendingHref, clearPending: () => setPendingHref(null) };
}
