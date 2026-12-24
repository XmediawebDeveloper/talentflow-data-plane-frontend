'use client';

import { useSyncExternalStore } from 'react';
import { WifiOff } from 'lucide-react';

const subscribe = (onChange: () => void) => {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
};

/** "You are offline" strip at the top of the page while the device has no
 *  connection; goes away by itself when it is back. The candidate exam and
 *  interview screens have their own message, so they don't mount this. */
export default function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);

  // The live region is always in the page, so screen readers announce the text.
  return (
    <div role="status" className="sticky top-0 z-50 shrink-0">
      {!online && (
        <p className="flex items-center justify-center gap-2 px-3 py-1.5 text-center text-sm font-medium bg-slate-900 text-white dark:!bg-slate-100 dark:text-slate-900">
          <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>You are offline. Check your internet connection.</span>
        </p>
      )}
    </div>
  );
}
