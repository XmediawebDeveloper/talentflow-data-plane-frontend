'use client'

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { isForcedNavigation } from '@/lib/utils/forcedNavigation';

/** `pendingHref` while the browser's Back button is being held. */
export const LEAVE_BACK = '__back__';

const TRAP_STATE = { __leaveGuardTrap: true };
const onTrapEntry = () => Boolean((window.history.state as { __leaveGuardTrap?: boolean } | null)?.__leaveGuardTrap);

/**
 * Unsaved-changes guard. While `active`:
 *   - reloading or closing the tab gets the browser's "Leave site?" prompt
 *     (unless `unload: false` - for a page with its own beforeunload handling),
 *   - clicking an in-app link to another page is held,
 *   - the browser's Back button is held (a same-URL history entry is planted
 *     once there is something to lose; Back lands on it instead of leaving).
 * A held leave sets `pendingHref` (LEAVE_BACK for Back) so the page can ask
 * first, then `leave()` or `clearPending()`. Buttons that navigate with
 * router.push are not caught. Forced sign-out redirects are never blocked.
 */
export function useLeaveGuard(active: boolean, { unload = true }: { unload?: boolean } = {}) {
  const router = useRouter();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const activeRef = useRef(active);
  /* Our same-URL entry is in the history (planted here, or by an earlier visit
     that left with it in place). */
  const trapRef = useRef(false);
  /* The next popstate comes from our own history.back()/go() call. */
  const skipPopRef = useRef(false);
  useEffect(() => {
    activeRef.current = active;
  });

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
    if (unload) window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      if (unload) window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [active, unload]);

  // Plant the Back trap the first time there is something to lose.
  useEffect(() => {
    if (!active || trapRef.current) return;
    if (!onTrapEntry()) window.history.pushState(TRAP_STATE, '', window.location.href);
    trapRef.current = true;
  }, [active]);

  useEffect(() => {
    // Came back onto an entry an earlier visit planted: Back from here must
    // pass through it, not stop on it.
    if (onTrapEntry()) trapRef.current = true;
    const onPopState = () => {
      if (skipPopRef.current) { skipPopRef.current = false; return; }
      if (onTrapEntry()) { trapRef.current = true; return; } // Forward onto our entry
      if (!trapRef.current) return;
      if (activeRef.current && !isForcedNavigation()) {
        // Back popped our entry: step forward onto it again (it keeps the
        // address as it was, steps written with replaceState included) and ask.
        window.history.forward();
        setPendingHref(LEAVE_BACK);
        return;
      }
      // Nothing to lose (saved since): finish the Back press past our entry.
      trapRef.current = false;
      skipPopRef.current = true;
      window.history.back();
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      // Closed in place (same address, no navigation): drop our entry so the
      // next Back is not a dead press.
      if (trapRef.current && onTrapEntry()) window.history.back();
    };
  }, []);

  /** Carry out the held leave. */
  const leave = () => {
    const href = pendingHref;
    setPendingHref(null);
    if (!href) return;
    activeRef.current = false;
    if (href === LEAVE_BACK) {
      // Our entry and this page's own entry: both are this page.
      trapRef.current = false;
      skipPopRef.current = true;
      window.history.go(-2);
      return;
    }
    // Standing on our entry: replace it, so Back from the next page comes here.
    if (onTrapEntry()) {
      trapRef.current = false;
      router.replace(href);
    } else {
      router.push(href);
    }
  };

  return { pendingHref, clearPending: () => setPendingHref(null), leave };
}
