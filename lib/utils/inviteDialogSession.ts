import type { InviteUnitsRequest, InviteUnitsRestore } from './inviteUnitsHandoff';

/**
 * The open invite popup, kept for a page refresh.
 *
 * Once the recruiter has done something in the Invite to Assessment / AI
 * Interview popup, it saves here what it was opened with and how far they got
 * (step, version, picks, typed rows, message) on every change. After a refresh
 * of the same page InviteDialogProvider asks: Continue (reopen as it was) or
 * Discard (reopen fresh). Closing, sending or leaving the page removes it, so
 * it is never offered later.
 *
 * Same shape as the Add units hand-off (inviteUnitsHandoff). sessionStorage:
 * per tab, gone with the tab.
 */
export interface InviteDialogSession {
  request: InviteUnitsRequest;
  restore: InviteUnitsRestore;
  /** What the Continue / Discard question names. */
  summary: {
    jobTitle: string;
    /** "Assessment v2". */
    version: string;
    /** "Step 3 of 4 · Review candidates". */
    step: string;
    candidates: number;
  };
  /** Kept with "Keep changes and refresh": reopen without asking again. */
  autoResume?: boolean;
  /** The page it was open on (path + query). */
  url: string;
  createdAt: number;
}

const KEY = 'inviteDialogSession';
/** Older than this is a forgotten tab, not a refresh. */
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

export function saveInviteDialogSession(s: Omit<InviteDialogSession, 'url' | 'createdAt'>): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...s, url: `${window.location.pathname}${window.location.search}`, createdAt: Date.now() }));
  } catch {
    /* storage blocked or full: a refresh simply closes the popup */
  }
}

export function clearInviteDialogSession(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* storage blocked */
  }
}

/** The popup saved on THIS page, or null (and a stale record is removed). */
export function takeInviteDialogSession(): InviteDialogSession | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as InviteDialogSession;
    const here = `${window.location.pathname}${window.location.search}`;
    if (!s?.request?.kind || s.url !== here || Date.now() - (s.createdAt || 0) > MAX_AGE_MS) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}
