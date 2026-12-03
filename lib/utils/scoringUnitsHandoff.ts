import { useEffect, useEffectEvent, useMemo, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import type { BreadcrumbCrumb } from '@/components/PageBreadcrumb';
import type { Job, Resume } from '@/lib/types/types';
import { readPageCrumbs } from './inviteUnitsHandoff';

/**
 * The Resume Scoring popup → Add-ons → Usage & Quotas → back to the popup.
 * The same round trip as the invite popup's (inviteUnitsHandoff).
 *
 * Before leaving, the popup saves itself here: the candidates it was given,
 * how far the recruiter got (the job picked, the candidates unticked, the
 * resume version chosen per candidate), which page's popup it was (`host`)
 * with that page's own data to reopen it (`payload`), the page and its
 * breadcrumb. Usage & Quotas (`?from=scoring`) reads it for its breadcrumb and
 * its "Back to scoring" banner; going back lands on the page with
 * `?scoring_units=1`, and that page (useScoringUnitsReturn) reopens the popup
 * as it was. sessionStorage: per tab, gone with the tab.
 */

/** Which page's Resume Scoring popup it was. */
export type ScoringUnitsHost =
  | 'my-resumes'
  | 'internal-db'
  | 'resume-view'
  | 'ai-talent-match'
  | 'job-details-match'
  | 'select-source';

/** How far the popup had got. */
export interface ScoringUnitsRestore {
  /** The job picked in the list (null with the job fixed, or none picked yet). */
  selection: { job: Job; lineage: string } | null;
  excludedIds: string[];
  versionChoice: Record<string, { id: string; number: number; total: number }>;
}

export interface ScoringUnitsHandoff {
  host: ScoringUnitsHost;
  /** The host page's own data to reopen its popup with. */
  payload?: unknown;
  /** The candidates the popup was given. */
  resumes: Resume[];
  restore: ScoringUnitsRestore;
  /** The page the popup was on (path + query), to go back to. */
  returnUrl: string;
  /** That page's breadcrumb, as it showed it. */
  crumbs: BreadcrumbCrumb[];
  /** Candidates still ticked when Add-ons was pressed. */
  candidateCount: number;
  createdAt: number;
}

const KEY = 'scoringUnitsHandoff';
/** Older than this is a forgotten tab, not a purchase. */
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

export const SCORING_UNITS_PARAM = 'scoring_units';
export const USAGE_QUOTAS_FROM_SCORING_URL = '/subscription/usage-quotas?from=scoring';

/** The page's URL without the return marker. */
const currentUrl = (): string => {
  const url = new URL(window.location.href);
  url.searchParams.delete(SCORING_UNITS_PARAM);
  return `${url.pathname}${url.search}`;
};

export function saveScoringUnitsHandoff(h: Omit<ScoringUnitsHandoff, 'createdAt' | 'returnUrl' | 'crumbs'>): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...h, returnUrl: currentUrl(), crumbs: readPageCrumbs(), createdAt: Date.now() }));
  } catch {
    /* storage blocked: Usage & Quotas still opens, the popup is not reopened */
  }
}

export function readScoringUnitsHandoff(): ScoringUnitsHandoff | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const h = JSON.parse(raw) as ScoringUnitsHandoff;
    // Only a same-app path is followed back.
    if (!h?.host || !Array.isArray(h.resumes) || !h.returnUrl?.startsWith('/') || h.returnUrl.startsWith('//')
      || Date.now() - (h.createdAt || 0) > MAX_AGE_MS) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    return h;
  } catch {
    return null;
  }
}

function clearScoringUnitsHandoff(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** The page to go back to, marked so the popup reopens there. */
export function scoringUnitsReturnUrl(h: ScoringUnitsHandoff): string {
  const [path, query = ''] = h.returnUrl.split('?');
  const p = new URLSearchParams(query);
  p.set(SCORING_UNITS_PARAM, '1');
  return `${path}?${p.toString()}`;
}

/** Usage & Quotas, opened from the popup: the hand-off — or null. */
export function useScoringUnitsHandoff(): ScoringUnitsHandoff | null {
  const raw = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        return new URLSearchParams(window.location.search).get('from') === 'scoring' ? sessionStorage.getItem(KEY) : null;
      } catch {
        return null;
      }
    },
    () => null,
  );
  return useMemo(() => (raw ? readScoringUnitsHandoff() : null), [raw]);
}

/**
 * On the host page: back from Usage & Quotas (`?scoring_units=1`) with this
 * host's hand-off — take the marker off the address, drop the record, and
 * hand it to `reopen`, which opens the popup again from it.
 */
export function useScoringUnitsReturn(host: ScoringUnitsHost, reopen: (h: ScoringUnitsHandoff) => void): void {
  const pathname = usePathname();
  const onReturn = useEffectEvent(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get(SCORING_UNITS_PARAM) !== '1') return;
    const h = readScoringUnitsHandoff();
    if (!h || h.host !== host) return; // another popup on this page owns it
    url.searchParams.delete(SCORING_UNITS_PARAM);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    clearScoringUnitsHandoff();
    reopen(h);
  });
  // The marker and the record live in the address / sessionStorage, read
  // after each navigation — browser-only, so not in render.
  useEffect(() => { onReturn(); }, [pathname]);
}
