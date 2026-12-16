import { useEffect, useState } from 'react';

/** Outline for the job card just created (see useCreatedJobHighlight). */
export const CREATED_JOB_HIGHLIGHT_CLASS = 'ring-2 ring-brand-blue/50 ring-offset-2 ring-offset-white dark:ring-offset-slate-900';

/**
 * Job pickers opened back from Create New Job: JD creation's publish returns
 * with `?created=<jd id>`. Reads that once on mount, takes it off the address
 * (so a refresh does not highlight again) and returns the id for 4 seconds
 * after `ready` (the job list has loaded), then null.
 *
 * `onCreated` runs once when the param is found, e.g. to drop a remembered
 * page/search. Call this hook after any list-state restore so it wins.
 */
export function useCreatedJobHighlight(ready: boolean, onCreated?: () => void): string | null {
  const [createdJobId, setCreatedJobId] = useState<string | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const created = url.searchParams.get('created');
    if (!created) return;
    url.searchParams.delete('created');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCreatedJobId(created);
    onCreated?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!createdJobId || !ready) return;
    const timer = setTimeout(() => setCreatedJobId(null), 4000);
    return () => clearTimeout(timer);
  }, [createdJobId, ready]);

  return createdJobId;
}
