'use client';

import { useEffect, useRef } from 'react';

/**
 * Send a list back to page 1 when its filters, search or sort change — but not
 * when `useListStatePersistence` puts the saved ones back on return from a
 * detail page.
 *
 * A plain `useEffect(() => setPage(1), [filters])` cannot tell the two apart:
 * the restored filters land a render after mount (a restored search a debounce
 * later), the effect sees a "change", and the saved page is thrown away — the
 * user comes back on page 1 instead of the page they left. Here the first
 * settled value after `ready` is the baseline, and only a change from it resets.
 *
 * @param values What narrows the list (filters, applied search, sort …). Compared
 *               by value, so arrays / objects are fine.
 * @param reset  Usually `() => setCurrentPage(1)`.
 * @param ready  False until the saved state is restored and a debounced search
 *               has caught up — typically `listStateRestored && search === debouncedSearch`.
 */
export function useResetPageOnChange(values: unknown[], reset: () => void, ready = true): void {
  const key = JSON.stringify(values);
  const baselineRef = useRef<string | null>(null);
  const resetRef = useRef(reset);
  useEffect(() => {
    resetRef.current = reset;
  });
  useEffect(() => {
    if (!ready) return;
    if (baselineRef.current === null) { baselineRef.current = key; return; }
    if (baselineRef.current === key) return;
    baselineRef.current = key;
    resetRef.current();
  }, [key, ready]);
}
