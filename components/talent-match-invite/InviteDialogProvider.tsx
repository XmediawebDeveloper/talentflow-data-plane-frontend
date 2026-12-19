'use client';

import { createContext, useCallback, useContext, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/lib/hooks/useAuth';
import { clearInviteUnitsHandoff, INVITE_UNITS_PARAM, readInviteUnitsHandoff, type InviteUnitsRestore } from '@/lib/utils/inviteUnitsHandoff';
import { clearInviteDialogSession, takeInviteDialogSession, type InviteDialogSession } from '@/lib/utils/inviteDialogSession';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import dynamic from 'next/dynamic';

/* Loaded on demand. This provider sits in the dashboard layout, and a static
   import pulled the whole invite popup tree — AI-interview details/results,
   the evaluation report, recharts, jsPDF, AssessmentCreation (~300 modules) —
   into the JS every dashboard page downloads before it can render. The chunk
   is warmed once the page is idle (below), so the first open stays instant. */
const loadVersionInviteDialog = () => import('./VersionInviteDialog');
const VersionInviteDialog = dynamic(loadVersionInviteDialog, { ssr: false, loading: () => null });
import type { InviteCandidate, InviteKind } from './inviteVersions';

/** The job an invite is for. */
export interface InviteDialogJob {
  jdId: string;
  jdTitle: string;
  /** The display ID (JD-133). */
  jdCode?: string;
  /** The job version (V2). */
  versionNumber?: number;
  /** 'Disabled' turns both types off, as on Job Details. */
  status?: string;
}

/** One opening of THE invite popup. */
export interface OpenInviteRequest {
  kind: InviteKind;
  /** Omitted: the popup starts on the list of every published assessment /
   *  AI interview, and the pick names the job and version. */
  job?: InviteDialogJob;
  /** The assessment id / AI interview config id the button is for (a
   *  version row's Invite, Invite More): its version cards are left out. */
  versionId?: string;
  /** Ticked on the page; omitted / [] = none. */
  candidates?: InviteCandidate[];
  /** False = list `candidates` unticked. */
  preselect?: boolean;
  /** Opened from the Resume Database's My Resumes / Shared Database table:
   *  `candidates` are ticked in that list and its tab opens first. */
  pickInto?: 'my-resumes' | 'internal-db';
  /** Opened from the AI Talent Match / Score Resume page: its tab opens first. */
  openOn?: 'talent-match' | 'score-resume';
  /** Back from Usage & Quotas: how far the popup had got. */
  restore?: InviteUnitsRestore;
  /** Host-specific entry-point gate (AI Talent Match's own invite permission). */
  inviteGate?: { allowed: boolean; reason?: string };
  hideDuplicate?: boolean;
  /** No job given: offer "+ Create new" (pick a job, then create) over the list. */
  offerCreate?: boolean;
  /** Invitations went out (also after the popup closed). */
  onSent?: (kind: InviteKind, sentCount: number) => void;
  /** The popup closed. */
  onClose?: () => void;
}

const InviteDialogContext = createContext<{ open: (req: OpenInviteRequest) => void } | null>(null);

/**
 * Every Assessment / AI Interview invite button in the app opens the one
 * popup through this: `useInviteDialog().open({ kind, job, versionId,
 * candidates, onSent })`. Mounted once in the dashboard layout.
 */
export function InviteDialogProvider({ children }: { children: ReactNode }) {
  const [req, setReq] = useState<OpenInviteRequest | null>(null);
  const open = useCallback((r: OpenInviteRequest) => setReq(r), []);
  /* Back from Usage & Quotas (the popup's Add units): the page carries
     `?invite_units=1`; the popup reopens as it was left, and the marker is
     taken off the address. A page refresh with work in the popup: the page
     asks first (`resumable`) — Continue reopens it as it was; Discard (or
     closing the question) drops the work and leaves the popup closed
     (checked once, on the page's load). */
  const pathname = usePathname();
  const refreshChecked = useRef(false);
  const [resumable, setResumable] = useState<InviteDialogSession | null>(null);
  /* Continue / Discard also close the question (onOpenChange): handled once. */
  const answered = useRef(false);
  const resume = () => {
    answered.current = true;
    const s = resumable;
    setResumable(null);
    if (s) setReq({ ...s.request, restore: s.restore });
  };
  /* Discard, or closed without an answer (Escape / X): nothing reopens, the
     work is dropped, and the popup's Back entry from before the refresh is
     taken off. */
  const dismissResume = () => {
    answered.current = true;
    setResumable(null);
    clearInviteDialogSession();
    if ((window.history.state as { tfInvite?: string } | null)?.tfInvite) window.history.back();
  };
  const reopenFromUnits = useEffectEvent(() => {
    const url = new URL(window.location.href);
    const firstLoad = !refreshChecked.current;
    refreshChecked.current = true;
    if (url.searchParams.get(INVITE_UNITS_PARAM) !== '1') {
      const s = firstLoad ? takeInviteDialogSession() : null;
      // Kept from the popup's own refresh question: back as it was, no question.
      if (s?.restore && s.autoResume) setReq({ ...s.request, restore: s.restore });
      else if (s?.restore && s.summary) setResumable(s);
      return;
    }
    url.searchParams.delete(INVITE_UNITS_PARAM);
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    const h = readInviteUnitsHandoff();
    clearInviteUnitsHandoff();
    if (h) setReq({ ...h.request, restore: h.restore });
  });
  // The marker and the record live in the address / sessionStorage, read
  // after each navigation — browser-only, so not in render.
  useEffect(() => { reopenFromUnits(); }, [pathname]);
  // Warm the popup's chunk after the page has settled, off the critical path.
  useEffect(() => {
    const warm = () => { loadVersionInviteDialog().catch(() => { /* retried on open */ }); };
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(warm, { timeout: 8000 });
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(warm, 4000);
    return () => clearTimeout(t);
  }, []);
  const value = useMemo(() => ({ open }), [open]);
  return (
    <InviteDialogContext.Provider value={value}>
      {children}
      {req && <InviteDialogMount request={req} onClose={() => { req.onClose?.(); setReq(null); }} />}
      <AlertDialog open={!!resumable} onOpenChange={(o) => { if (!o && !answered.current) dismissResume(); }}>
        <AlertDialogContent className="sm:max-w-md">
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle>
              Continue your {resumable?.request.kind === 'interview' ? 'AI interview' : 'assessment'} invite?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The page was refreshed while you were sending an invite. Continue where you left off, or discard your changes and close it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {resumable && (
            <dl className="rounded-lg border border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-800/60 px-3 py-2.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
              {resumable.summary.jobTitle && (
                <>
                  <dt className="text-gray-500">Job</dt>
                  <dd className="truncate font-medium text-gray-900 dark:text-slate-50" title={resumable.summary.jobTitle}>{resumable.summary.jobTitle}</dd>
                </>
              )}
              <dt className="text-gray-500">Version</dt>
              <dd className="font-medium text-gray-900 dark:text-slate-50">{resumable.summary.version}</dd>
              <dt className="text-gray-500">Where</dt>
              <dd className="font-medium text-gray-900 dark:text-slate-50">{resumable.summary.step}</dd>
              <dt className="text-gray-500">Candidates</dt>
              <dd className="font-medium text-gray-900 dark:text-slate-50 tabular-nums">{resumable.summary.candidates.toLocaleString()} selected</dd>
            </dl>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel onClick={dismissResume}>Discard changes</AlertDialogCancel>
            <AlertDialogAction onClick={resume}>Continue</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </InviteDialogContext.Provider>
  );
}

export function useInviteDialog() {
  const ctx = useContext(InviteDialogContext);
  if (!ctx) throw new Error('useInviteDialog must be used inside InviteDialogProvider');
  return ctx;
}

/** The popup for one request, with the workspace / job "turned off" reasons. */
export function InviteDialogMount({ request, onClose }: { request: OpenInviteRequest; onClose: () => void }) {
  const { tenant } = useAuth();
  const { kind, job } = request;
  // No tenant flags at all means enabled (Job Details' isFeatureEnabled).
  const features = tenant?.features as Record<string, unknown> | undefined;
  const featureOn = !features || features[kind === 'assessment' ? 'assessment' : 'ai_interview'] === true;
  const disabledReason = !featureOn
    ? `${kind === 'assessment' ? 'Assessments are' : 'AI Interviews are'} not enabled for your workspace.`
    : job?.status === 'Disabled'
      ? 'This job description is disabled, so nothing can be sent for it.'
      : null;
  return (
    <VersionInviteDialog
      kind={kind}
      onClose={onClose}
      jdId={job?.jdId}
      jdCode={job?.jdCode}
      jdTitle={job?.jdTitle}
      jobVersionNumber={job?.versionNumber && job.versionNumber > 0 ? job.versionNumber : undefined}
      candidates={request.candidates ?? []}
      versionId={request.versionId}
      preselect={request.preselect ?? true}
      pickInto={request.pickInto}
      openOn={request.openOn}
      restore={request.restore}
      disabledReason={disabledReason}
      hideDuplicate={request.hideDuplicate}
      offerCreate={request.offerCreate}
      inviteAllowed={request.inviteGate ? request.inviteGate.allowed : true}
      inviteDeniedReason={request.inviteGate?.reason}
      onSent={request.onSent}
    />
  );
}
