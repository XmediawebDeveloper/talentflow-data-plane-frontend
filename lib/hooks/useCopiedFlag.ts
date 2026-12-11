'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** `[copied, flash]`: `flash()` turns `copied` on and back off after `ms` (1.5s).
 *  Calling it again restarts the timer; the timer is cleared on unmount. */
export function useCopiedFlag(ms = 1500) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const flash = useCallback(() => {
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), ms);
  }, [ms]);
  return [copied, flash] as const;
}
