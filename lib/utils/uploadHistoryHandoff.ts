import type { BreadcrumbCrumb } from '@/components/PageBreadcrumb';
import type { UploadHistoryItem } from '@/components/UploadHistoryDetailModal';
import { readPageCrumbs } from './inviteUnitsHandoff';

/**
 * Upload History popup → a file's View Resume → Resume View → back to the popup.
 * The same round trip as the invite popup's Add units (inviteUnitsHandoff).
 *
 * Before leaving, the popup saves itself here: its tab, view, status pill,
 * opened uploads, each file table's search / page, and the file whose details
 * were open — with the page it was on and that page's breadcrumb. Resume View
 * (`?source=upload-history`) reads it for its breadcrumb (the page's own
 * crumbs, then Upload History). Going back — the breadcrumb or the browser's
 * Back — lands on the page with `?upload_history=1`, and the page's upload
 * flow (useResumeUploadFlow) reopens the popup as it was.
 * sessionStorage: per tab, gone with the tab.
 */

export interface UploadHistoryRestore {
  tab: 'current' | 'completed';
  view: 'table' | 'batches';
  filter: 'completed' | 'duplicated' | 'versioned' | 'error' | 'pending' | 'cancelled' | null;
  expandedBatches: string[];
  tableUi: Record<string, { page: number; perPage: number; q: string }>;
  /** The file whose details popup View Resume was pressed in. */
  item: UploadHistoryItem | null;
}

export interface UploadHistoryHandoff {
  restore: UploadHistoryRestore;
  /** The page the popup was on (path + query, without the marker). */
  returnUrl: string;
  /** That page's breadcrumb, as it showed it. */
  crumbs: BreadcrumbCrumb[];
  createdAt: number;
}

const KEY = 'uploadHistoryHandoff';
/** Older than this is a forgotten tab, not a trip to a resume and back. */
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

/** On the page's URL: "reopen Upload History from the hand-off". */
export const UPLOAD_HISTORY_RETURN_PARAM = 'upload_history';
/** `?source=` value on the Resume View link. */
export const RESUME_VIEW_FROM_UPLOAD_HISTORY = 'upload-history';

/** The page's URL without the return marker. */
const currentUrl = (): string => {
  const url = new URL(window.location.href);
  url.searchParams.delete(UPLOAD_HISTORY_RETURN_PARAM);
  return `${url.pathname}${url.search}`;
};

/** The page to go back to, marked so the popup reopens there. */
export function uploadHistoryReturnUrl(h: Pick<UploadHistoryHandoff, 'returnUrl'>): string {
  const [path, query = ''] = h.returnUrl.split('?');
  const p = new URLSearchParams(query);
  p.set(UPLOAD_HISTORY_RETURN_PARAM, '1');
  return `${path}?${p.toString()}`;
}

/**
 * Saves the popup and marks the current history entry, so the browser's Back
 * from Resume View reopens it too (not only the breadcrumb).
 */
export function saveUploadHistoryHandoff(restore: UploadHistoryRestore): void {
  const returnUrl = currentUrl();
  const crumbs = readPageCrumbs();
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ restore, returnUrl, crumbs, createdAt: Date.now() }));
    window.history.replaceState(window.history.state, '', `${uploadHistoryReturnUrl({ returnUrl })}${window.location.hash}`);
  } catch {
    /* storage blocked: Resume View still opens, the popup is not reopened */
  }
}

export function readUploadHistoryHandoff(): UploadHistoryHandoff | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const h = JSON.parse(raw) as UploadHistoryHandoff;
    if (!h?.restore || !h.returnUrl?.startsWith('/') || h.returnUrl.startsWith('//')
      || Date.now() - (h.createdAt || 0) > MAX_AGE_MS) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    return h;
  } catch {
    return null;
  }
}

/**
 * On a page that hosts Upload History: the hand-off to reopen, when this page
 * was reached by going back to it (`?upload_history=1` on the URL, the saved
 * page's path). The marker comes off the URL either way.
 */
export function takeUploadHistoryReturn(): UploadHistoryRestore | null {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has(UPLOAD_HISTORY_RETURN_PARAM)) return null;
    url.searchParams.delete(UPLOAD_HISTORY_RETURN_PARAM);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    const h = readUploadHistoryHandoff();
    if (!h || h.returnUrl.split('?')[0] !== url.pathname) return null;
    return h.restore;
  } catch {
    return null;
  }
}
