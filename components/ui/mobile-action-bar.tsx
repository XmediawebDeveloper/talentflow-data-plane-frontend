'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Phones and tablets (below `lg`): the page's primary action pinned to the
 * bottom of the screen, in thumb reach. From `lg` up it renders nothing that
 * shows — the page header keeps the button (give that one `max-lg:hidden`).
 *
 *   <Button className="max-lg:hidden" onClick={create}>Create Role</Button>
 *   <MobileActionBar>
 *     <Button onClick={create}>Create Role</Button>
 *   </MobileActionBar>
 *
 * Portalled to <body>, so it sits at the bottom whatever the page layout. While
 * it is mounted, app/globals.css gives the page scroller room at the bottom
 * (so the last row is never hidden under it) and lifts the My Activities
 * button above it. The child button stretches to the full width.
 */
const noopSubscribe = () => () => {};

export function MobileActionBar({ children }: { children: ReactNode }) {
  // false on the server and during hydration, true after: the portal needs document.body.
  const onClient = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!onClient) return null;
  return createPortal(
    <div
      data-mobile-action-bar=""
      className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white/95 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden dark:border-slate-700 dark:bg-slate-900/95 [&>*]:h-11 [&>*]:w-full short:pt-1.5 short:pb-[max(0.375rem,env(safe-area-inset-bottom))] short:[&>*]:h-9"
    >
      {children}
    </div>,
    document.body,
  );
}
