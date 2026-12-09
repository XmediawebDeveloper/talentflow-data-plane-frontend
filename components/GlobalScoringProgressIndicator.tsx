'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useScoringProgress, ScoringJob } from '@/contexts/ScoringProgressContext';
import { applyBatchStatusToRun } from '@/lib/utils/trackScoringBatch';
import { Check, CheckCircle2, Loader2, Layers, ChevronDown, ChevronRight, Maximize2, Search, Trash2, Sparkles, Play, FileText, ClipboardList, Video, Upload, X } from 'lucide-react';
import ActivitiesOverviewModal, { ACTIVITY_MODULE, type ActivitiesOverviewView, type ActivityKind, type ActivityRow } from '@/components/activities/ActivitiesOverviewModal';
import type { ActivityItemLine } from '@/components/activities/ActivityHistoryList';
import AppModal from '@/components/ui/app-modal';
import { bulkInviteService } from '@/lib/services/bulkInviteService';
import { scoringService } from '@/lib/services/scoringService';
import { pollBackoffDelay, shouldStopPolling } from '@/lib/utils/pollBackoff';
import { useBulkInviteActions } from '@/components/bulk-invite/useBulkInviteActions';
import { inviteStateOf, inviteVersionOf } from '@/components/bulk-invite/BulkInviteProgressIndicator';
import { bulkInviteNeedsLook, formatTimeLeft, isBulkInviteActive } from '@/lib/services/bulkInviteService';
import type { TrackedBulkInvite } from '@/contexts/BulkInviteProgressContext';
import { getUploadHistoryOpener, useExternalBackgroundTasks, useLocalTalentMatchJds, wasLocalTalentMatch, type ExternalBackgroundTask } from '@/lib/backgroundTasks';
import { useOptionalActivityFeed } from '@/contexts/ActivityFeedContext';
import { activityService, isActivityRunning, type ActivityItem, type ActivityRef } from '@/lib/services/activityService';
import type { BulkInviteJob } from '@/lib/services/bulkInviteService';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import JobIdBadge from '@/components/jobs/JobIdBadge';
import { jdService } from '@/lib/services/jdService';
import { isResumeDatabaseRun, resumeDatabaseCandidateScoreUrl, runResultsUrl } from '@/lib/utils/scoringLinks';
import { markHintSeen, wasHintSeen } from '@/components/ui/first-time-hint';
import { useOptionalBulkInviteProgress } from '@/contexts/BulkInviteProgressContext';

const WIDGET_HINT = 'scoring-widget';
import dynamic from 'next/dynamic';
import type { ScoringProgressItem } from '@/components/BulkScoringProgressModal';
import type { BatchScoringStatus } from '@/lib/services/scoringService';

/* On demand: mounted from the dashboard layout, opened only while scoring runs. */
const BulkScoringProgressModal = dynamic(() => import('@/components/BulkScoringProgressModal'), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-6 max-sm:items-end max-sm:p-0">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-gray-100 dark:border-slate-700/60 w-full max-w-[95vw] sm:max-w-[min(95vw,1400px)] h-[calc(100dvh-1.5rem)] sm:h-[calc(100dvh-3rem)] max-h-[880px] p-4 sm:p-6 space-y-3 overflow-hidden max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0" aria-busy="true" aria-label="Loading scoring progress">
        <Skeleton className="h-6 w-56 max-w-full mb-5" />
        {[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10 w-full rounded-lg" />)}
      </div>
    </div>
  ),
});
import { Button } from '@/components/ui/button';
import { IconButton } from '@/components/ui/icon-button';
import { Skeleton } from '@/components/ui/skeleton';
import { Collapse } from '@/components/ui/collapse';

/** One candidate's scorecard: the job page's Scored Resumes tab, opened on that resume. */
export const scorecardUrl = (jobId: string, resumeId: string) =>
  `/recruitment/job-details?id=${encodeURIComponent(jobId)}&tab=scored-resumes&resume=${encodeURIComponent(resumeId)}`;

/* Set when a result is opened from inside this widget's run popup: which run,
   the page it was open on, and whether it came from Overall Activity. Back
   on that page the popup reopens with its view as left. */
const RUN_REOPEN_KEY = 'scoringProgress:reopenRun';
type RunReopen = { jobId: string; path: string; back: ActivityKind | null };

export default function GlobalScoringProgressIndicator() {
  const router = useRouter();
  const {
    activeScoringJobs,
    isMainPanelOpen,
    setMinimized,
    clearJob,
    clearCompletedJobs,
    updateItemStatus,
    onRestorePanel,
    restoredFor,
    markAnnounced
  } = useScoringProgress();
  /* ONE dock for every background task: scoring runs (this context), bulk
     invite sends (BulkInviteProgressContext) and AI Talent Match runs that
     were minimized (lib/backgroundTasks). One round button, one list, always
     bottom-right. */
  const rightCls = 'right-3 sm:right-6';
  const invite = useOptionalBulkInviteProgress();
  const inviteActions = useBulkInviteActions();
  const externalTasks = useExternalBackgroundTasks();
  /* AI Talent Match runs and resume upload batches, from the server — the
     same rows on every device (ActivityFeedContext). A match whose popup is
     open in this tab is left out (that popup, or its minimized row, is it). */
  const feed = useOptionalActivityFeed();
  const localMatchJds = useLocalTalentMatchJds();
  const feedItems = feed?.items;
  const feedDismiss = feed?.dismiss;
  const feedTasks = useMemo<ExternalBackgroundTask[]>(() => (feedItems ?? [])
    .filter(a => !a.dismissed && (a.type === 'talent_match' || a.type === 'resume_upload'))
    .filter(a => !(a.type === 'talent_match' && a.jd_id && localMatchJds.has(a.jd_id)))
    .map(a => feedTask(a, {
      openMatch: () => router.push(a.jd_id ? `/recruitment/ai-talent-match?jdId=${a.jd_id}&view=results` : '/recruitment/ai-talent-match'),
      openUploads: () => {
        const open = getUploadHistoryOpener();
        if (open) open(); else router.push('/recruitment/resume-database?tab=my-resumes&upload_history=1');
      },
      remove: () => feedDismiss?.([{ type: a.type, id: a.id }]),
    })),
  [feedItems, localMatchJds, router, feedDismiss]);
  const dockTasks = useMemo(() => [...externalTasks, ...feedTasks], [externalTasks, feedTasks]);

  /* Invite sends in the background: not removed, not open in their own popup —
     unless the recruiter closed them all (widget 'hidden'). */
  const inviteJobs: TrackedBulkInvite[] = invite && invite.widget !== 'hidden'
    ? invite.jobs.filter(j => !j.dismissed && !invite.inPopupIds.has(j.job_id))
    : [];

  /* Whether the My Activities list is open. Local, and closed by default:
     a popup that is minimised lands on the round button only — the list
     opens when the recruiter clicks it. (The context's `isMinimized` is still
     kept in step below for anything else that reads it, but this widget no
     longer derives its shape from it, so there is no frame where a panel
     flashes up between the popup closing and the flag catching up.) */
  const [listOpen, setListOpen] = useState(false);
  /* An AI Talent Match that finishes while this device watches — started on
     another device, or in another tab — says so, like the popup does where it
     ran. Only a running → finished change seen here: a match already finished
     when first seen (sign-in, reload, another laptop) is not announced. */
  const matchSeen = useRef<{ for: string | null; status: Map<string, string> }>({ for: null, status: new Map() });
  const feedSyncedFor = feed?.syncedFor ?? null;
  useEffect(() => {
    if (!feedSyncedFor || !feedItems) return;
    const seen = matchSeen.current;
    const first = seen.for !== feedSyncedFor;
    if (first) { seen.for = feedSyncedFor; seen.status = new Map(); }
    for (const a of feedItems) {
      if (a.type !== 'talent_match') continue;
      const before = seen.status.get(a.id);
      seen.status.set(a.id, a.status);
      if (first || before !== 'running' || a.status === 'running' || a.dismissed) continue;
      if (a.jd_id && wasLocalTalentMatch(a.jd_id)) continue; // this tab's popup announced it
      const matches = Number(a.extra?.matches ?? a.done ?? 0);
      const view = () => { setListOpen(false); router.push(a.jd_id ? `/recruitment/ai-talent-match?jdId=${a.jd_id}&view=results` : '/recruitment/ai-talent-match'); };
      if (a.status === 'completed') {
        toast.success(`AI matching finished — ${a.title}`, {
          description: `${matches} matching candidate${matches === 1 ? '' : 's'} found.`,
          duration: 10000,
          action: { label: 'View results', onClick: view },
        });
      } else if (a.status === 'failed') {
        toast.error(`AI matching failed — ${a.title}`, { description: a.error_message ?? undefined, duration: 10000 });
      }
    }
  }, [feedItems, feedSyncedFor, router]);
  /* The list and its button — a click anywhere else, or Escape, closes the
     list so it never sits over the page the recruiter went back to. */
  const listRef = useRef<HTMLElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!listOpen) return;
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (!t || listRef.current?.contains(t) || toggleRef.current?.contains(t)) return;
      // A menu / dialog opened from a row is not "outside".
      if ((t as Element).closest?.('[role="dialog"], [role="alertdialog"], [role="menu"], [data-radix-popper-content-wrapper]')) return;
      setListOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setListOpen(false); };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [listOpen]);
  /* Moving to another page (sidebar, breadcrumb, browser Back, a link inside
     a row) closes the list too — it must never stay open over the new page. */
  const pathname = usePathname();
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setListOpen(false);
  }, [pathname]);
  const wasMainPanelOpen = useRef(isMainPanelOpen);

  /* The full popup, opened right where the recruiter is — no page owns this
     instance, so it's built straight from the shared context's own job data
     instead of a page's `scoredHistory`. This is what `restore()` falls back
     to when no page has registered `onRestorePanel` (i.e. anywhere other than
     the page that started the run): previously that fell back to
     `router.push(...&show_progress=true)`, which took the recruiter away to
     the Resume Scoring page and needed a second click there to actually show
     anything. */
  /* Which run's popup is open here. One run at a time: several runs (different
     jobs or versions) each keep their own popup, opened from their own row. */
  const [modalJobId, setModalJobId] = useState<string | null>(null);
  const modalJob = modalJobId ? activeScoringJobs.find(job => job.jobId === modalJobId) : undefined;
  /* The open popup restores its saved view (RUN_REOPEN_KEY reopen only). */
  const [restoreModalView, setRestoreModalView] = useState(false);
  /* False from leaving a result until the page changes, so the reopen below
     waits for the way back instead of firing before the navigation. */
  const leftRunPageRef = useRef(true);
  const rememberRunForReturn = (jobId: string) => {
    leftRunPageRef.current = false;
    const saved: RunReopen = { jobId, path: pathname, back: backToOverview };
    try { sessionStorage.setItem(RUN_REOPEN_KEY, JSON.stringify(saved)); } catch { /* ignore */ }
  };
  /** Any other open (or a close) starts fresh and forgets a pending reopen. */
  const forgetRunReturn = () => {
    setRestoreModalView(false);
    try { sessionStorage.removeItem(RUN_REOPEN_KEY); } catch { /* ignore */ }
  };

  /* 25+ jobs: the list groups each module (AI Assessment / AI Interview /
     Resume Scoring) into one summary card, with status chips and a search;
     "View overall" opens every job of a module in one popup. */
  const [overviewKind, setOverviewKind] = useState<ActivityKind | null>(null);
  const [history, setHistory] = useState<ActivityItem[]>([]);
  const [historyOlder, setHistoryOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  /* The first history read has settled — until then the popup shows
     skeletons instead of "No … jobs yet" / zero counts. */
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const hoursSinceYesterday = () => {
    const d = new Date(); d.setDate(d.getDate() - 1); d.setHours(0, 0, 0, 0);
    return Math.ceil((Date.now() - d.getTime()) / 3_600_000);
  };
  const readHistory = async (older: boolean) => {
    try {
      setHistory(await activityService.mine(older ? 24 * 90 : hoursSinceYesterday()));
    } catch {
      /* the dock's own rows still show */
    } finally {
      setHistoryLoaded(true);
    }
  };
  useEffect(() => {
    if (overviewKind === null) return;
    // Opening the popup reads its history (state is set after the await); "Load more" widens it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void readHistory(historyOlder);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overviewKind !== null]);
  const loadOlderHistory = async () => {
    setLoadingOlder(true);
    setHistoryOlder(true);
    await readHistory(true);
    setLoadingOlder(false);
  };
  /* The run popup was opened from "Overall Activity" (this module's tab):
     its Back button returns there instead of to the page. */
  const [backToOverview, setBackToOverview] = useState<ActivityKind | null>(null);
  /* The overview's pill / search / page: it unmounts while a run's own popup
     is up, and "Back to Overall Activity" reopens it as it was left. */
  const [overviewView, setOverviewView] = useState<ActivitiesOverviewView | null>(null);
  /* Back on the page a result was opened from (RUN_REOPEN_KEY): reopen that
     run's popup, with its Back to Overall Activity if it had one. */
  useEffect(() => {
    let saved: RunReopen | null = null;
    try { saved = JSON.parse(sessionStorage.getItem(RUN_REOPEN_KEY) || 'null'); } catch { /* ignore */ }
    if (!saved) return;
    if (pathname !== saved.path) { leftRunPageRef.current = true; return; }
    const { jobId, back } = saved;
    if (!leftRunPageRef.current || !activeScoringJobs.some(job => job.jobId === jobId)) return;
    try { sessionStorage.removeItem(RUN_REOPEN_KEY); } catch { /* ignore */ }
    setRestoreModalView(true);
    setBackToOverview(back);
    setModalJobId(jobId);
  }, [pathname, activeScoringJobs]);
  const [dockFilter, setDockFilter] = useState<'all' | 'running' | 'done' | 'look'>('all');
  const [dockQuery, setDockQuery] = useState('');
  /* A group the recruiter opened / closed by hand; otherwise it is open while
     it has running work. */
  const [groupOpen, setGroupOpen] = useState<Partial<Record<ActivityKind, boolean>>>({});
  const [confirmScoringCancel, setConfirmScoringCancel] = useState<ScoringJob[] | null>(null);
  /* Settles the promise cancelOverviewRows returned for a scoring cancel:
     failed row keys ([] = all cancelled), or null for "Keep scoring". */
  const scoringCancelOutcomeRef = useRef<((failedKeys: string[] | null) => void) | null>(null);
  const [scoringBusy, setScoringBusy] = useState(false);

  /* A batch status from the server → this run's rows (only rows that changed). */
  // Shared with the in-page scoring popups (lib/utils/trackScoringBatch).
  const applyBatchStatus = (job: ScoringJob, status: BatchScoringStatus) =>
    applyBatchStatusToRun({ updateItemStatus }, job, status);

  /* Runs re-scored / cancelled from the overview: their page's poller may be
     gone, so follow them here until nothing is waiting. */
  const [followed, setFollowed] = useState<string[]>([]);
  const jobsRef = useRef(activeScoringJobs);
  useEffect(() => { jobsRef.current = activeScoringJobs; });
  const applyRef = useRef(applyBatchStatus);
  useEffect(() => { applyRef.current = applyBatchStatus; });
  useEffect(() => {
    if (!followed.length) return;
    const retry: Record<string, { failures: number; nextAt: number }> = {};
    const t = setInterval(() => {
      followed.forEach(jobId => {
        const job = jobsRef.current.find(j => j.jobId === jobId);
        if (!job?.batchId) { setFollowed(f => f.filter(x => x !== jobId)); return; }
        if (Date.now() < (retry[jobId]?.nextAt ?? 0)) return;
        scoringService.getBatchStatus(job.batchId)
          .then(status => {
            delete retry[jobId];
            applyRef.current(job, status);
            if ((status.queued ?? 0) === 0 && (status.processing ?? 0) === 0) setFollowed(f => f.filter(x => x !== jobId));
          })
          .catch(error => {
            const failures = (retry[jobId]?.failures ?? 0) + 1;
            if (shouldStopPolling(error, failures)) { setFollowed(f => f.filter(x => x !== jobId)); return; }
            retry[jobId] = { failures, nextAt: Date.now() + pollBackoffDelay(3000, failures) };
          });
      });
    }, 3000);
    return () => clearInterval(t);
  }, [followed]);

  /* A run's results — the page it named when it started. */
  const openResults = (job: ScoringJob) => {
    setModalJobId(null);
    setMinimized(true);
    router.push(runResultsUrl(job));
  };

  /* Every scoring run says when it finishes (2026-11-17), wherever the
     recruiter is: "<JD ID> <job title> v<version> — <n> resumes scored
     successfully" with View. Each run once; runs already finished when this mounts (a
     reload) are not announced again. The JD ID / version come from the run,
     else from the JD itself (fetched once).

     "Announced" is saved WITH the run (`announcedAt`), not only in this
     component's memory: an in-memory "finished at mount" snapshot depended on
     this widget mounting after the saved runs were read back, and when it
     didn't, every refresh announced every finished run again (2026-11-19).
     Nothing is looked at until the saved runs are back (`restoredFor`); runs
     already finished then, saved by a build without `announcedAt`, are marked
     announced without a toast. Starting the job again clears the mark. */
  const restoredSeenRef = useRef<string | null>(null);
  /* Toasted but `announcedAt` not saved yet (the next render has it) —
     stops a second toast from an effect re-run in between. */
  const announcingRef = useRef<Set<string>>(new Set());
  /* Runs seen at least once. A run that is ALREADY finished the first time it
     shows up (a reload, or a finished run picked up from the server in another
     browser) is not announced — the recruiter saw that toast where it ran. */
  const seenJobsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!restoredFor) return;
    const isDone = (job: ScoringJob) => job.total > 0 && job.queued === 0 && job.processing === 0;
    const seen = seenJobsRef.current;
    if (restoredSeenRef.current !== restoredFor) {
      restoredSeenRef.current = restoredFor;
      const finished = activeScoringJobs.filter(job => isDone(job) && !job.announcedAt).map(job => job.jobId);
      announcingRef.current = new Set(finished);
      markAnnounced(finished);
      activeScoringJobs.forEach(job => seen.add(job.jobId));
      return;
    }
    const announcing = announcingRef.current;
    const toAnnounce = activeScoringJobs.filter(job => {
      const firstSighting = !seen.has(job.jobId);
      seen.add(job.jobId);
      // Already finished when first seen (picked up from the server, finished
      // on another device): the baseline — marked announced, no toast.
      if (firstSighting && isDone(job)) {
        if (!job.announcedAt) { announcing.add(job.jobId); markAnnounced([job.jobId]); }
        return false;
      }
      if (!isDone(job)) { announcing.delete(job.jobId); return false; }
      return !job.announcedAt && !announcing.has(job.jobId);
    });
    if (!toAnnounce.length) return;
    toAnnounce.forEach(job => announcing.add(job.jobId));
    markAnnounced(toAnnounce.map(job => job.jobId));
    toAnnounce.forEach(job => {
      /* A Job Details run is keyed by its batch id; the JD id is on its rows. */
      const jdId = job.items[0]?.jobId || job.jobId;
      const cached = jdMetaCache.get(jdId) ?? jdMetaCache.get(job.jobId);
      const meta: Promise<{ code?: string; version?: number } | undefined> = job.jobCode && job.jobVersion != null
        ? Promise.resolve(undefined)
        : cached
          ? Promise.resolve(cached)
          : jdService.get(jdId)
            .then(jd => { const m = { code: jd.job_id || undefined, version: jd.version_number ?? undefined }; jdMetaCache.set(jdId, m); return m; })
            .catch(() => undefined);
      void meta.then(m => {
        const code = job.jobCode || m?.code;
        const version = job.jobVersion ?? m?.version;
        const subject = [code, job.jobTitle, version ? `v${version}` : ''].filter(Boolean).join(' ');
        const cancelled = job.items.filter(item => item.status === 'Cancelled').length;
        const resumes = (v: number) => `${n(v)} resume${v === 1 ? '' : 's'}`;
        const view = () => {
          setListOpen(false);
          if (job.completed > 0 && job.failed === 0) { openResults(job); return; }
          // Failures: that run's own popup, to review / re-score them.
          forgetRunReturn();
          if (!onRestorePanel?.(job.jobId)) setModalJobId(job.jobId);
        };
        const action = { label: 'View', onClick: view };
        if (job.completed > 0 && job.failed === 0) {
          toast.success(`${subject} — ${resumes(job.completed)} scored successfully`, {
            description: cancelled > 0 ? `${n(cancelled)} cancelled before scoring` : undefined,
            duration: 8000,
            action,
          });
        } else if (job.completed > 0) {
          toast.warning(`${subject} — ${resumes(job.completed)} scored, ${n(job.failed)} failed`, { duration: 10000, action });
        } else if (job.failed > 0) {
          toast.error(`${subject} — scoring failed for ${resumes(job.failed)}`, { duration: 10000, action });
        }
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeScoringJobs, restoredFor]);

  /** Context's own `ScoringProgressItem` -> the shape `BulkScoringProgressModal`
   *  renders. The two are almost identical (same run, same fields); only
   *  `scoredDateTime` needs converting from the ISO string the context stores
   *  to the `Date` the modal expects. */
  const toModalItems = (job: ScoringJob): ScoringProgressItem[] =>
    job.items.map(item => ({
      id: item.id,
      resumeId: item.resumeId,
      resumeVersion: item.resumeVersion,
      candidateName: item.candidateName,
      jobTitle: item.jobTitle,
      jobId: item.jobId,
      source: item.source,
      status: item.status,
      errorReason: item.errorReason,
      scoredDateTime: item.scoredDateTime ? new Date(item.scoredDateTime) : undefined,
      matchResult: item.matchResult,
      score: item.score,
      overallRating10: item.overallRating10,
    }));

  /* Minimising the main popup hands the run to this widget, which has TWO
     forms, the same as everywhere a background task is shown:

       button — a round progress button, bottom-right (`isMinimized`)
       list   — the "My Activities" panel above it (`!isMinimized`)

     The round button toggles the list; a row's Open reopens that run's
     own popup. No timers, no hover previews — it never changes shape on
     its own. */

  /* The first time a run drops into the corner: a one-time bubble saying the
     run carries on here and the recruiter can keep working. */
  const [widgetHintSeen, setWidgetHintSeen] = useState(true);
  useEffect(() => {
    // localStorage is browser-only, so it is read after the first render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setWidgetHintSeen(wasHintSeen(WIDGET_HINT));
  }, []);
  const dismissWidgetHint = () => {
    markHintSeen(WIDGET_HINT);
    setWidgetHintSeen(true);
  };

  /* Persists the real `isMinimized` context flag once a panel-close is
     confirmed, and advances `wasMainPanelOpen.current` for the NEXT
     transition. Render-time already reacted to this via `justReleased`
     above — this is what makes that reaction durable (survives this
     component re-rendering for an unrelated reason) rather than the only
     place it's decided. */
  useEffect(() => {
    const justMinimised = wasMainPanelOpen.current && !isMainPanelOpen;
    wasMainPanelOpen.current = isMainPanelOpen;
    if (!justMinimised) return;
    setMinimized(true);
  }, [isMainPanelOpen, setMinimized]);

  /* There is deliberately no auto-dismiss. This widget used to clear itself ten
     seconds after the last item finished, which is why the corner button kept
     disappearing on its own: the run was still worth opening, and the countdown
     took the only route back to it. Closing the popup with X is now the single
     way it goes away — that calls `clearCompletedJobs` — and a run nobody
     returns to is forgotten by the retention window in the context instead. */

  /* An invite popup's Close, or a "batches finished" toast's View, asks for
     the invite list ('mini'): that is this dock's list now. */
  const inviteWidget = invite?.widget;
  const setInviteWidget = invite?.setWidget;
  useEffect(() => {
    if (inviteWidget !== 'mini' || !setInviteWidget) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setListOpen(true);
    setInviteWidget('icon');
  }, [inviteWidget, setInviteWidget]);

  // Nothing tracked anywhere: no dock (an invite cancel confirm may still be open).
  // An open Overall Activity stays, though — hiding its last dock row from
  // inside it must not make the popup vanish mid-use.
  if (activeScoringJobs.length === 0 && inviteJobs.length === 0 && dockTasks.length === 0 && overviewKind === null) {
    return <>{inviteActions.cancelDialog}</>;
  }

  // The standalone popup takes over regardless of anything else — there's
  // nothing else for this widget to show while it's up. It shows ONE run.
  if (modalJob) {
    return (
      <BulkScoringProgressModal
        progressData={toModalItems(modalJob)}
        headerJobVersion={modalJob.jobVersion}
        showScoreColumn
        viewStateKey="global-scoring-progress"
        restoreViewState={restoreModalView}
        onBack={backToOverview ? () => {
          setModalJobId(null);
          setOverviewKind(backToOverview);
          setBackToOverview(null);
        } : undefined}
        backLabel="Back to Overall Activity"
        batchId={modalJob.batchId}
        /* Keep the corner widget's counts in step with Cancel / Retry —
           the run's own poller may already have stopped. */
        onBatchStatus={(status: BatchScoringStatus) => applyBatchStatus(modalJob, status)}
        onClose={() => {
          setModalJobId(null);
          forgetRunReturn();
          // A settled run goes; one still queued/processing keeps running and
          // stays reachable from the widget after this closes.
          if (modalJob.queued === 0 && modalJob.processing === 0) clearJob(modalJob.jobId);
        }}
        onMinimize={() => {
          setModalJobId(null);
          setMinimized(true);
        }}
        // Same tab: this popup's run lives in context, so leaving the page
        // loses nothing — it shrinks to the corner widget and carries on.
        // A scored row's View: that candidate's score — under Resume
        // Database's trail for a run started there, else the job page's
        // Scored Resumes tab with the resume open (`?resume=`).
        onViewResult={(item) => {
          if (!item.jobId || !item.resumeId) return;
          const { jobId, resumeId } = item;
          rememberRunForReturn(modalJob.jobId);
          setModalJobId(null);
          setMinimized(true);
          if (isResumeDatabaseRun(modalJob)) {
            void resumeDatabaseCandidateScoreUrl(jobId, resumeId).then(url => router.push(url));
          } else {
            router.push(scorecardUrl(jobId, resumeId));
          }
        }}
        onOpenResume={(resumeId) => {
          rememberRunForReturn(modalJob.jobId);
          setModalJobId(null);
          setMinimized(true);
          router.push(`/recruitment/resume-view/${resumeId}`);
        }}
      />
    );
  }

  // Don't render if the main scoring panel is open (center popup is visible)
  if (isMainPanelOpen) {
    return null;
  }

  const isRunDone = (job: ScoringJob) => job.queued === 0 && job.processing === 0;
  /* A run's settled rows: scored, failed, and anything else no longer waiting
     (cancelled / skipped) — so a finished run always reads 100%. */
  const settledOf = (job: ScoringJob) => Math.max(0, job.total - job.queued - job.processing);
  /* An invite send is "running" while it sends, waits, is paused or stalled. */
  const inviteRunning = (j: TrackedBulkInvite) => isBulkInviteActive(j) || j.status === 'paused' || !!j.stalled;

  /* Open one run's own popup: the page that owns THIS run reopens it in
     place; otherwise (another run, or no page) this widget builds it from
     the context. */
  const openRun = (job: ScoringJob) => {
    setListOpen(false);
    setBackToOverview(null);
    forgetRunReturn();
    if (onRestorePanel?.(job.jobId)) return;
    setModalJobId(job.jobId);
  };

  /* Every task as one list: running first, then finished; newest first. */
  type DockItem = {
    key: string; running: boolean; look: boolean; pct: number; at: number; node: React.ReactNode;
    /** No measurable progress (AI Talent Match): left out of the ring's average. */
    indeterminate?: boolean;
    /** Which module group it belongs to; page tasks (match / upload) stay ungrouped. */
    kind: ActivityKind | null;
    /** JD ID + title, for the dock search. */
    search: string;
    /** The overview popup's row. */
    row?: ActivityRow;
  };
  const scoringRow = (job: ScoringJob): ActivityRow => {
    const cancelled = job.items.filter(i => i.status === 'Cancelled').length;
    const meta = jdMetaCache.get(job.jobId);
    return {
      key: `score:${job.jobId}`, kind: 'scoring', code: job.jobCode || meta?.code, title: job.jobTitle,
      jdVersion: job.jobVersion ?? meta?.version, total: job.total, done: job.completed, failed: job.failed,
      skipped: 0, cancelled, queue: job.queued + job.processing, running: !isRunDone(job),
      look: isRunDone(job) && job.failed > 0, startedAt: job.startedAt, canManage: !!job.batchId,
      retryable: job.failed + cancelled, exact: job.items.filter(i => i.matchResult === 'Exact Match').length,
      href: runResultsUrl(job),
    };
  };
  const inviteRow = (j: TrackedBulkInvite): ActivityRow => ({
    key: `invite:${j.job_id}`, kind: j.kind === 'assessment' ? 'assessment' : 'interview',
    code: j.jdCode ?? j.jd_code, title: j.jdTitle || j.jd_title || j.version_label || 'Invitations',
    jdVersion: j.jobVersion ?? j.job_version ?? undefined, modVersion: inviteVersionOf(j) ?? undefined,
    total: j.total, done: j.sent, failed: j.failed, skipped: j.skipped, cancelled: j.cancelled ?? 0,
    queue: j.remaining, running: inviteRunning(j), look: bulkInviteNeedsLook(j), startedAt: j.created_at,
    canManage: j.can_manage !== false, retryable: j.failed + (j.cancelled ?? 0), by: j.sender_name ?? null,
  });
  const items: DockItem[] = [
    ...activeScoringJobs.map((job): DockItem => ({
      key: `score:${job.jobId}`,
      running: !isRunDone(job),
      look: isRunDone(job) && job.failed > 0,
      pct: job.total > 0 ? (settledOf(job) / job.total) * 100 : 0,
      at: new Date(job.startedAt).getTime() || 0,
      kind: 'scoring',
      search: `${job.jobCode ?? jdMetaCache.get(job.jobId)?.code ?? ''} ${job.jobTitle}`.toLowerCase(),
      row: scoringRow(job),
      node: (
        <RunRow
          key={`score:${job.jobId}`}
          job={job}
          settled={settledOf(job)}
          onOpen={() => openRun(job)}
          /* A finished run's View: Overall Activity on Resume Scoring (stays
             on this page; a job's eye there opens its popup, with Back). */
          onView={() => openOverview('scoring')}
          onClear={() => clearJob(job.jobId)}
        />
      ),
    })),
    ...inviteJobs.map((j): DockItem => ({
      key: `invite:${j.job_id}`,
      running: inviteRunning(j),
      look: bulkInviteNeedsLook(j),
      pct: j.total > 0 ? (j.processed / j.total) * 100 : 0,
      at: new Date(j.created_at ?? 0).getTime() || 0,
      kind: j.kind === 'assessment' ? 'assessment' : 'interview',
      search: `${j.jdCode ?? j.jd_code ?? ''} ${j.jdTitle || j.jd_title || j.version_label || ''}`.toLowerCase(),
      row: inviteRow(j),
      node: (
        <InviteRow
          key={`invite:${j.job_id}`}
          job={j}
          busy={inviteActions.busy}
          onOpen={() => { setListOpen(false); invite?.setOpenResultsFor(j.job_id, j.failed > 0 && !isBulkInviteActive(j) ? 'failed' : 'all'); }}
          onCancel={() => inviteActions.askCancel(j)}
          onResume={() => void inviteActions.resume(j)}
          onRemove={() => invite?.dismiss(j.job_id)}
        />
      ),
    })),
    ...dockTasks.map((t): DockItem => ({
      key: t.id,
      running: !t.done && !t.failed,
      look: !!t.failed,
      pct: t.indeterminate ? 0 : t.pct,
      indeterminate: !t.done && !t.failed && !!t.indeterminate,
      at: t.at ?? Number.MAX_SAFE_INTEGER,
      kind: null,
      search: t.title.toLowerCase(),
      node: <MatchRow key={t.id} task={t} onOpen={() => { setListOpen(false); t.onOpen(); }} />,
    })),
  ].sort((a, b) => Number(!a.running) - Number(!b.running) || b.at - a.at);

  const runningCount = items.filter(i => i.running).length;
  const lookCount = items.filter(i => i.look).length;
  /* The ring: how far the running tasks are (each counts the same); all
     finished → full. */
  const running = items.filter(i => i.running);
  const measured = running.filter(i => !i.indeterminate);
  const overallProgress = running.length
    ? (measured.length ? Math.min(99, Math.round(measured.reduce((n, i) => n + i.pct, 0) / measured.length)) : 0)
    : 100;
  const finishedScoring = activeScoringJobs.filter(isRunDone);
  const finishedInvites = inviteJobs.filter(j => !inviteRunning(j));
  const finishedFeedTasks = feedTasks.filter(t => (t.done || t.failed) && t.onRemove);
  /* Page tasks (e.g. a finished resume upload) that can be cleared. */
  const finishedExternal = externalTasks.filter(t => t.done && t.onDismiss);

  /* ✕ closes the list AND clears what finished cleanly. Running tasks stay on
     the round button; finished-with-failures ("Need a look") stay too, so they
     aren't missed. Nothing left → the whole dock goes. History keeps them all. */
  const okScoring = finishedScoring.filter(j => j.failed === 0);
  const okInvites = finishedInvites.filter(j => !bulkInviteNeedsLook(j));
  const okFeedTasks = finishedFeedTasks.filter(t => !t.failed);
  const okExternal = finishedExternal.filter(t => !t.failed);
  const clearableCount = okScoring.length + okInvites.length + okFeedTasks.length + okExternal.length;
  const closeTooltip = clearableCount
    ? `Close · clears ${clearableCount} finished${runningCount ? ` (${runningCount} still running)` : ''}`
    : 'Close (tasks keep running)';
  const closeDock = () => {
    setListOpen(false);
    setMinimized(true);
    if (clearableCount) {
      okScoring.forEach(j => clearJob(j.jobId));
      if (okInvites.length) invite?.dismiss(okInvites.map(j => j.job_id));
      const refs: ActivityRef[] = (feedItems ?? [])
        .filter(a => okFeedTasks.some(t => t.id === `feed:${a.type}:${a.id}`))
        .map(a => ({ type: a.type, id: a.id }));
      if (refs.length) feedDismiss?.(refs);
      okExternal.forEach(t => t.onDismiss?.());
      toast.success(`${clearableCount} finished task${clearableCount === 1 ? '' : 's'} cleared from My Activities`);
    }
    toggleRef.current?.focus();
  };

  const dockRows = items.flatMap(i => (i.row ? [i.row] : []));
  /* The popup is the history: sends / runs from Today and Yesterday (and
     older on "Load more"), cleared ones included — read from the server
     when the popup opens. Anything the dock already shows is taken from the
     dock (live progress); scoring runs of a JD the dock shows are merged
     there already. */
  const dockKeys = new Set(dockRows.map(r => r.key));
  const historyRef = new Map<string, ActivityRef>();
  const historyRows: ActivityRow[] = history.flatMap((a): ActivityRow[] => {
    const isInvite = a.type === 'assessment_invite' || a.type === 'interview_invite';
    if (!isInvite && a.type !== 'scoring') return [];
    const key = isInvite ? `invite:${a.id}` : `scorebatch:${a.id}`;
    if (dockKeys.has(key) || (a.type === 'scoring' && a.jd_id && dockKeys.has(`score:${a.jd_id}`))) return [];
    historyRef.set(key, { type: a.type, id: a.id });
    const j = isInvite ? (a.raw as BulkInviteJob | null) : null;
    const running = isActivityRunning(a);
    return [{
      key, kind: a.type === 'scoring' ? 'scoring' : a.type === 'assessment_invite' ? 'assessment' : 'interview',
      code: a.jd_code ?? j?.jd_code ?? null, title: a.title || j?.jd_title || 'Untitled job',
      jdVersion: a.jd_version, modVersion: a.module_version,
      total: a.total, done: a.done, failed: a.failed, skipped: a.skipped, cancelled: a.cancelled, queue: a.pending,
      running, look: !running && a.failed > 0, startedAt: a.started_at ?? j?.created_at ?? null,
      // History rows can be sent again / re-scored; live control (cancel) stays with the dock.
      canManage: !running && (j?.can_manage ?? true), retryable: a.failed + a.cancelled,
      by: j?.sender_name ?? null, cleared: a.dismissed, history: true,
      href: a.type === 'scoring' && a.jd_id ? `/recruitment/resume-scoring?jd_id=${encodeURIComponent(a.jd_id)}` : undefined,
    }];
  });
  const overviewRows = [...dockRows, ...historyRows];
  const scoringJobOf = (row: ActivityRow) => activeScoringJobs.find(j => `score:${j.jobId}` === row.key);
  const inviteJobOf = (row: ActivityRow) => inviteJobs.find(j => `invite:${j.job_id}` === row.key);
  const openOverview = (kind: ActivityKind) => { setListOpen(false); setOverviewKind(kind); };
  const firstKind = (['assessment', 'interview', 'scoring'] as const).find(k => overviewRows.some(r => r.kind === k)) ?? 'assessment';
  const openOverviewRow = (row: ActivityRow) => {
    setOverviewKind(null);
    const job = scoringJobOf(row);
    if (job) {
      /* Always this job's own popup (never a page's minimised one, which may
         be a different job), so Back to Overall Activity is always there. */
      setListOpen(false);
      forgetRunReturn();
      setModalJobId(job.jobId);
      setBackToOverview(row.kind);
      return;
    }
    const inv = inviteJobOf(row);
    if (inv) {
      const kind = row.kind;
      invite?.setOpenResultsFor(
        inv.job_id,
        inv.failed > 0 && !isBulkInviteActive(inv) ? 'failed' : 'all',
        () => setOverviewKind(kind),
      );
    }
  };
  const removeOverviewRow = (row: ActivityRow) => {
    const job = scoringJobOf(row);
    if (job) { clearJob(job.jobId); return; }
    const inv = inviteJobOf(row);
    if (inv) invite?.dismiss(inv.job_id);
  };
  /* Hide from / show again in My Activities. History keeps the row either way. */
  const toggleDockRow = async (row: ActivityRow) => {
    if (!row.cleared && dockKeys.has(row.key)) {
      removeOverviewRow(row);
    } else {
      const ref = historyRef.get(row.key);
      if (!ref) return;
      try {
        if (row.cleared) await activityService.restore([ref]);
        else await activityService.dismiss([ref]);
      } catch {
        toast.error(row.cleared ? "Couldn't show it in My Activities" : "Couldn't hide it from My Activities");
        return;
      }
    }
    window.dispatchEvent(new Event('tf:activity-changed'));
    void readHistory(historyOlder);
  };

  /* A send's candidates / a run's resumes, for the opened row. */
  const scoringStatus: Record<string, ActivityItemLine['status']> = {
    'Queued': 'queued', 'Scoring in progress': 'processing', 'Scored successfully': 'scored', 'Failed': 'failed', 'Cancelled': 'cancelled',
    queued: 'queued', processing: 'processing', completed: 'scored', failed: 'failed', cancelled: 'cancelled',
  };
  const prettyMatch = (m?: string | null) => (m ? m.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : null);
  const loadOverviewItems = async (row: ActivityRow): Promise<ActivityItemLine[]> => {
    if (row.key.startsWith('invite:')) {
      const page = await bulkInviteService.results(row.key.slice('invite:'.length), { page_size: 200 });
      return page.items.map(it => ({
        id: it.id, name: it.name || it.email || 'Unknown', sub: it.email, status: it.status, reason: it.reason,
      }));
    }
    const job = scoringJobOf(row);
    if (job) {
      return job.items.map(it => ({
        id: it.id, name: it.candidateName, sub: [it.source, it.resumeVersion ? `v${it.resumeVersion}` : null].filter(Boolean).join(' · '),
        status: scoringStatus[it.status] ?? 'queued', reason: it.errorReason ?? null, score: it.score ?? null, match: it.matchResult ?? null,
      }));
    }
    if (row.key.startsWith('scorebatch:')) {
      const status = await scoringService.getBatchStatus(row.key.slice('scorebatch:'.length));
      return status.items.map(it => ({
        id: it.resume_id, name: it.candidate_name || 'Resume', status: scoringStatus[it.status] ?? 'queued',
        reason: it.error_message ?? null, score: it.overall_score ?? null, match: prettyMatch(it.match_status),
      }));
    }
    return [];
  };

  /* Send again / Re-score every failed + cancelled row of the chosen jobs. */
  /* Returns the keys of the rows that could not be restarted, so the overview
     keeps only those ticked for another try. */
  const retryOverviewRows = async (rows: ActivityRow[]): Promise<string[]> => {
    let requeued = 0;
    let failedCalls = 0;
    const failedKeys: string[] = [];
    await Promise.all(rows.map(async row => {
      try {
        const job = scoringJobOf(row);
        if (job?.batchId) {
          const status = await scoringService.retryBatch(job.batchId);
          requeued += status.requeued ?? 0;
          applyBatchStatus(job, status);
          setFollowed(f => (f.includes(job.jobId) ? f : [...f, job.jobId]));
          return;
        }
        const inv = inviteJobOf(row);
        if (inv) {
          const fresh = await bulkInviteService.retry(inv.job_id);
          requeued += fresh.requeued ?? 0;
          invite?.sync(fresh);
          return;
        }
        // History rows (not tracked by the dock): by id.
        if (row.key.startsWith('invite:')) {
          const fresh = await bulkInviteService.retry(row.key.slice('invite:'.length));
          requeued += fresh.requeued ?? 0;
          invite?.sync(fresh);
        } else if (row.key.startsWith('scorebatch:')) {
          const status = await scoringService.retryBatch(row.key.slice('scorebatch:'.length));
          requeued += status.requeued ?? 0;
        }
      } catch {
        failedCalls += 1;
        failedKeys.push(row.key);
      }
    }));
    const word = rows[0]?.kind === 'scoring' ? 'Re-scoring' : 'Sending again to';
    if (requeued) toast.success(`${word} ${n(requeued)} across ${rows.length - failedCalls} job${rows.length - failedCalls === 1 ? '' : 's'}`);
    if (failedCalls) toast.error(`${failedCalls} job${failedCalls === 1 ? '' : 's'} could not be restarted. Please try again.`);
    return failedKeys;
  };
  const settleScoringCancel = (failedKeys: string[] | null) => {
    scoringCancelOutcomeRef.current?.(failedKeys);
    scoringCancelOutcomeRef.current = null;
  };
  /* Cancel running jobs: invites use their own confirm; scoring asks here.
     Resolves once the confirm is answered — the keys of rows whose cancel
     failed ([] = all cancelled), or null when nothing was cancelled (the user
     chose Keep sending / Keep scoring, or no row was cancellable) — so the
     overview only unticks rows that really were cancelled. */
  const cancelOverviewRows = async (rows: ActivityRow[]): Promise<string[] | null> => {
    const invites = rows.map(inviteJobOf).filter((j): j is TrackedBulkInvite => !!j);
    if (invites.length) {
      const failedJobIds = await inviteActions.askCancel(invites);
      return failedJobIds === null ? null : failedJobIds.map(id => `invite:${id}`);
    }
    const runs = rows.map(scoringJobOf).filter((j): j is ScoringJob => !!j?.batchId);
    if (!runs.length) return null;
    return new Promise<string[] | null>(resolve => {
      settleScoringCancel(null); // a superseded confirm counts as dismissed
      scoringCancelOutcomeRef.current = resolve;
      setConfirmScoringCancel(runs);
    });
  };
  const doCancelScoring = async () => {
    const runs = confirmScoringCancel ?? [];
    setScoringBusy(true);
    const results = await Promise.allSettled(runs.map(async job => {
      const status = await scoringService.cancelBatch(job.batchId!);
      applyBatchStatus(job, status);
      setFollowed(f => (f.includes(job.jobId) ? f : [...f, job.jobId]));
      return status.cancelled_now ?? 0;
    }));
    const stopped = results.reduce((t, r) => t + (r.status === 'fulfilled' ? r.value : 0), 0);
    const failedCalls = results.filter(r => r.status === 'rejected').length;
    if (failedCalls) toast.error(`${failedCalls} run${failedCalls === 1 ? '' : 's'} could not be cancelled. Please try again.`);
    else toast.success(`${n(stopped)} waiting resume${stopped === 1 ? '' : 's'} cancelled — finished scores stay`);
    setScoringBusy(false);
    setConfirmScoringCancel(null);
    settleScoringCancel(runs.filter((_, i) => results[i].status === 'rejected').map(job => `score:${job.jobId}`));
  };

  const query = dockQuery.trim().toLowerCase();
  const visibleItems = items.filter(i =>
    (dockFilter === 'all'
      || (dockFilter === 'running' && i.running)
      || (dockFilter === 'look' && i.look)
      || (dockFilter === 'done' && !i.running && !i.look))
    && (!query || i.search.includes(query)));
  const filterCounts = {
    all: items.length,
    running: runningCount,
    done: items.filter(i => !i.running && !i.look).length,
    look: lookCount,
  };
  const groupKinds = (['assessment', 'interview', 'scoring'] as const)
    .filter(k => visibleItems.some(i => i.kind === k))
    .sort((a, b) => Number(visibleItems.some(i => i.kind === b && i.running)) - Number(visibleItems.some(i => i.kind === a && i.running)));
  const ungrouped = visibleItems.filter(i => i.kind === null);

  const expanded = listOpen;
  /* No items: only Overall Activity is open (see the early return above) —
     no list, round button or hint under it. */
  const hasDock = items.length > 0;
  const widgetHint = hasDock && !widgetHintSeen && !expanded && (
    <div
      role="note"
      data-activity-layer=""
      className={`fixed bottom-[4.25rem] ${rightCls} z-40 w-52 rounded-lg bg-[var(--accent)] px-2.5 py-1.5 text-[11px] text-[var(--accent-foreground)] shadow-xl animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none`}
    >
      <p>Your scoring, invites and AI matching keep running here. Click to see them all.</p>
      <button type="button" onClick={dismissWidgetHint} className="mt-1 text-[10px] font-semibold text-brand-cyan hover:underline">
        Got it
      </button>
      <span className="absolute -bottom-1.5 right-5 h-3 w-3 rotate-45 bg-[var(--accent)]" aria-hidden="true" />
    </div>
  );

  return (
    <>
      {widgetHint}

      {hasDock && <>
      {/* The list — "My Activities": one row per task (scoring run, invite
          send, AI Talent Match), each with its progress, counts and actions. */}
      {/* Always mounted so it can animate both ways: it grows out of the
          round button on open and shrinks back into it on close. */}
        <section
          ref={listRef}
          aria-label="My Activities"
          data-activity-layer=""
          aria-hidden={!expanded}
          inert={!expanded}
          /* bottom-[4.75rem]: the round button is bottom-6 + h-10 = 4rem tall
             and its count badge pokes 4px above that, so bottom-16 sat the
             popup's bottom-right corner (the "Clear finished" footer) right
             on the badge. 76px leaves a clean 8px gap above the badge. */
          className={`fixed bottom-[4.75rem] ${rightCls} z-40 flex max-h-[min(480px,calc(100dvh-6.75rem))] w-[calc(100vw-1.5rem)] sm:w-[20rem] flex-col overflow-hidden rounded-xl border border-[var(--border-dark)] bg-[var(--muted)] text-[var(--popover-foreground)] shadow-2xl origin-bottom-right motion-reduce:transition-none motion-reduce:animate-none ${expanded ? 'visible opacity-100 animate-in fade-in zoom-in-95 duration-200' : 'invisible pointer-events-none translate-x-2 translate-y-3 scale-[0.12] opacity-0 transition-[translate,scale,opacity,visibility] duration-[260ms] ease-in'}`}
        >
          <header className="flex items-center gap-1 border-b border-[var(--info-line)] bg-[var(--info-subtle)] px-2.5 py-1.5">
            <Layers className="h-3 w-3 text-brand-blue" />
            <h3 className="min-w-0 flex-1 truncate text-xs font-semibold text-[var(--text-primary)]">My Activities</h3>
            {/* Phones: the counts sit in the filter chips below instead. */}
            {runningCount > 0 && <span className={`tf-stat-chip tf-stat-chip-info ${CHIP_SM} max-sm:!hidden`}>{runningCount} running</span>}
            {lookCount > 0 && <span className={`tf-stat-chip tf-stat-chip-warning ${CHIP_SM} max-sm:!hidden`}>{lookCount} need a look</span>}
            {overviewRows.length > 1 && (
              <Button variant="secondary" size="sm" className={BTN_SM} onClick={() => openOverview(firstKind)} title="Every job in one popup">
                <Maximize2 /><span className="max-2xs:sr-only">View all</span>
              </Button>
            )}
            {/* Close: hides the list back into the round button and clears
                tasks that finished cleanly (closeDock). */}
            <IconButton bare label="Close My Activities" tooltip={closeTooltip}
              type="button"
              onClick={closeDock}
              className="ml-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[var(--muted-foreground)] transition-colors hover:bg-destructive-subtle hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue/40"
            >
              <X className="h-3.5 w-3.5" />
            </IconButton>
          </header>
          {/* Status chips (4+ tasks) and a search (10+). */}
          {items.length >= 4 && (
            <div className="space-y-1.5 border-b border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5">
              <div className="flex flex-wrap gap-1" role="tablist" aria-label="Filter activities">
                {([['all', 'All'], ['running', 'Running'], ['done', 'Done'], ['look', 'Need a look']] as const).map(([k, label]) => (
                  <button key={k} type="button" role="tab" aria-selected={dockFilter === k} onClick={() => setDockFilter(k)}
                    className={`rounded-full border px-1.5 py-px text-[10px] transition-colors ${dockFilter === k
                      ? 'border-brand-blue/40 bg-brand-blue/[0.06] text-brand-blue ring-1 ring-brand-blue/20'
                      : 'border-[var(--border)] text-[var(--muted-foreground)] hover:border-brand-blue/30'}`}>
                    {label} <b className="tabular-nums">{filterCounts[k]}</b>
                  </button>
                ))}
              </div>
              {items.length >= 10 && (
                <label className="flex h-6 items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-1.5 focus-within:ring-2 focus-within:ring-brand-blue/40">
                  <Search className="h-3 w-3 shrink-0 text-[var(--muted-foreground)]" />
                  <input value={dockQuery} onChange={e => setDockQuery(e.target.value)} placeholder="Search JD ID / name…" aria-label="Search activities"
                    className="w-full bg-transparent text-[10px] outline-none placeholder:text-[var(--text-muted)]" />
                </label>
              )}
            </div>
          )}
          {/* Thin auto-hiding bar (the app's scrollbar-auto-hide) and
              overscroll-contain so the list never drags the page behind it. */}
          <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain scrollbar-auto-hide scrollbar-light p-1.5">
            {groupKinds.map(kind => {
              const group = visibleItems.filter(i => i.kind === kind);
              /* One job in a module: its own row, no group around it. */
              if (group.length < 2) return group.map(i => i.node);
              const rows = group.flatMap(i => (i.row ? [i.row] : []));
              const sum = rows.reduce((s, r) => ({ total: s.total + r.total, queue: s.queue + r.queue, done: s.done + r.done, failed: s.failed + r.failed }), { total: 0, queue: 0, done: 0, failed: 0 });
              const pct = sum.total > 0 ? Math.min(sum.queue ? 99 : 100, Math.round(((sum.total - sum.queue) / sum.total) * 100)) : 0;
              const groupRunning = group.filter(i => i.running).length;
              const tone: keyof typeof BADGE_TONE = groupRunning ? 'run' : group.some(i => i.look) ? 'warn' : 'ok';
              const isOpen = !!query || (groupOpen[kind] ?? groupRunning > 0);
              const shown = group.slice(0, 3);
              const am = ACTIVITY_MODULE[kind];
              const mod = MODULE[kind === 'scoring' ? 'score' : kind];
              return (
                <li key={`group:${kind}`} className="rounded-lg bg-[var(--card)] shadow-sm ring-1 ring-[var(--border)]">
                  <div className="px-2.5 py-2">
                    <div className="flex items-start gap-2">
                      <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ring-1 ${mod.chip}`}>
                        <mod.Icon className={`h-3 w-3 ${mod.text}`} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="flex-1 truncate text-2xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">{am.label} · {group.length} jobs</p>
                          <span className={`${BADGE_SM} ring-1 ${BADGE_TONE[tone]}`}>
                            {groupRunning ? `${groupRunning} running` : tone === 'warn' ? 'Need a look' : 'Done'}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                          <div className="h-1.5 w-10 sm:w-14 shrink-0 overflow-hidden rounded-full bg-[var(--border-dark)]">
                            <div className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${BAR_TONE[tone]}`} style={{ width: `${pct}%` }} />
                          </div>
                          <span className={`${META_SM} tabular-nums shrink-0 font-medium`}>{pct}%</span>
                          <p className={`${META_SM} min-w-0 flex-1 basis-20 truncate`}>
                            <span className={COUNT_TEXT}>({n(sum.total - sum.queue)}/{n(sum.total)} {kind === 'scoring' ? 'scored' : 'invited'}</span>
                            {sum.failed > 0 && <span className="text-destructive"> · {n(sum.failed)} failed</span>}
                            <span className={COUNT_TEXT}>)</span>
                          </p>
                        </div>
                        <div className="mt-1.5 flex items-center gap-1.5">
                          <Button variant="secondary" size="sm" className={BTN_SM} onClick={() => openOverview(kind)}>View overall</Button>
                          <button type="button" aria-expanded={isOpen} onClick={() => setGroupOpen(g => ({ ...g, [kind]: !isOpen }))}
                            className="ml-auto inline-flex items-center gap-0.5 text-[10px] text-[var(--muted-foreground)] hover:text-brand-blue">
                            {isOpen ? 'Hide jobs' : 'Show jobs'}
                            {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                  <Collapse open={isOpen}>
                    <ul className="space-y-1.5 border-t border-[var(--border)] bg-[var(--muted)] p-1.5">
                      {shown.map(i => i.node)}
                      {group.length > shown.length && (
                        <li>
                          <button type="button" onClick={() => openOverview(kind)} className="w-full px-1 py-0.5 text-left text-[10px] font-medium text-brand-blue hover:underline">
                            + {group.length - shown.length} more → View overall
                          </button>
                        </li>
                      )}
                    </ul>
                  </Collapse>
                </li>
              );
            })}
            {ungrouped.map(i => i.node)}
            {!visibleItems.length && (
              <li className="px-2 py-6 text-center text-[10px] text-[var(--muted-foreground)]">No activities match.</li>
            )}
          </ul>
          <footer className="flex items-center justify-between border-t border-[var(--border-dark)] bg-[var(--surface)] px-2.5 py-1">
            <span className="text-2xs text-[var(--text-muted)]">Keeps running even if you change pages.</span>
            {(finishedScoring.length > 0 || finishedInvites.length > 0 || finishedFeedTasks.length > 0 || finishedExternal.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  // One removal per module (saved on the server: every device).
                  if (finishedScoring.length) clearCompletedJobs();
                  if (finishedInvites.length) invite?.dismiss(finishedInvites.map(j => j.job_id));
                  const refs: ActivityRef[] = (feedItems ?? [])
                    .filter(a => finishedFeedTasks.some(t => t.id === `feed:${a.type}:${a.id}`))
                    .map(a => ({ type: a.type, id: a.id }));
                  if (refs.length) feedDismiss?.(refs);
                  finishedExternal.forEach(t => t.onDismiss?.());
                }}
                className="text-[10px] text-[var(--muted-foreground)] hover:text-brand-blue hover:underline"
              >
                Clear finished
              </button>
            )}
          </footer>
        </section>

      {/* The round button — here while any task is tracked. The ring is how
          far the running tasks are; the badge counts tasks; an orange dot
          means a finished one needs a look. Click: show / hide the list. */}
      <button
        type="button"
        ref={toggleRef}
        /* globals.css reads this to leave room under the page so the
           button never sits on top of the last row's buttons. */
        data-activity-dock=""
        data-activity-layer=""
        onClick={() => { setListOpen(!expanded); setMinimized(expanded); dismissWidgetHint(); }}
        aria-expanded={expanded}
        aria-label={runningCount
          ? `My Activities: ${runningCount} running, ${overallProgress}%. ${expanded ? 'Hide' : 'Show'} list.`
          : `My Activities: all finished. ${expanded ? 'Hide' : 'Show'} list.`}
        title={runningCount ? `${runningCount} running · ${overallProgress}%` : 'My Activities — all finished'}
        /* 2026-11-19: a 3px progress ring around a WHITE centre (it was a 2px
           ring around a blue disc of the same colour, so the progress could
           not be read), the % in the middle while running and one crisp
           check when done (the Lottie drew a third circle inside the ring,
           tiny and soft at 1x). The pulse only while something runs. The
           count badge sits on the button's corner, off the ring. */
        className={`fixed bottom-6 ${rightCls} z-40 h-10 w-10 rounded-full p-[3px] shadow-lg transition-[scale,box-shadow,background] duration-200 ease-out hover:scale-105 active:scale-95 animate-in zoom-in motion-reduce:animate-none motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100 ${runningCount ? 'shadow-brand-blue/30' : 'shadow-success/30'} ${!expanded && runningCount ? 'tf-call-ring' : ''}`}
        style={{ background: runningCount
          ? `conic-gradient(var(--brand-blue) ${overallProgress * 3.6}deg, var(--border-dark) 0deg)`
          : 'var(--success)' }}
      >
        <span className="flex h-full w-full items-center justify-center rounded-full bg-[var(--card)]">
          {runningCount
            ? <span className="text-[10px] font-bold leading-none tabular-nums text-brand-blue">{overallProgress}%</span>
            : <Check className="h-[18px] w-[18px] text-success" strokeWidth={3} />}
        </span>
        <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand-blue px-1 text-2xs font-bold leading-none tabular-nums text-white ring-2 ring-[var(--background)]">
          {items.length}
        </span>
        {lookCount > 0 && (
          <span aria-hidden className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-warning-strong ring-2 ring-[var(--background)]" />
        )}
      </button>
      </>}

      <ActivitiesOverviewModal
        open={overviewKind !== null}
        kind={overviewKind ?? firstKind}
        onKindChange={setOverviewKind}
        onClose={() => setOverviewKind(null)}
        rows={overviewRows}
        onOpenRow={openOverviewRow}
        onToggleDock={row => void toggleDockRow(row)}
        loadItems={loadOverviewItems}
        olderAvailable={!historyOlder}
        loading={!historyLoaded}
        loadingOlder={loadingOlder}
        onLoadOlder={() => void loadOlderHistory()}
        onRetry={retryOverviewRows}
        onCancel={cancelOverviewRows}
        onMinimize={() => setOverviewKind(null)}
        view={overviewView}
        onViewChange={setOverviewView}
      />

      <AppModal mobileSheet
        open={!!confirmScoringCancel}
        onCancel={() => { if (!scoringBusy) { setConfirmScoringCancel(null); settleScoringCancel(null); } }}
        cancelLabel="Keep scoring"
        size="sm"
        tone="warning"
        zIndexClass="z-[90]"
        title={`Cancel ${confirmScoringCancel?.length ?? 0} scoring run${confirmScoringCancel?.length === 1 ? '' : 's'}?`}
        actions={[{ label: 'Cancel scoring', variant: 'destructive', loading: scoringBusy, onClick: () => void doCancelScoring() }]}
      >
        <p className="tf-body-secondary">
          Resumes still waiting will not be scored and use no units. Resumes already being scored finish, and finished scores stay.
          You can re-score the cancelled ones later.
        </p>
      </AppModal>

      {inviteActions.cancelDialog}
    </>
  );
}

/* Badge tones, the same for every kind of task. */
/* Compact sizes for everything in the list. */
const CHIP_SM = '!text-2xs !px-1 !py-0 !gap-0.5';
const BADGE_SM = 'tf-badge !text-2xs !px-1 !py-0 !gap-0.5 [&_svg]:!h-2 [&_svg]:!w-2';
const BTN_SM = '!h-5 !px-1.5 !text-[10px] !gap-0.5 !rounded-md [&_svg]:!h-2.5 [&_svg]:!w-2.5';
const META_SM = 'text-[10px] text-[var(--muted-foreground)]';

const BADGE_TONE: Record<'run' | 'wait' | 'ok' | 'warn' | 'bad', string> = {
  run: 'bg-brand-blue/10 text-brand-blue ring-brand-blue/20',
  wait: 'bg-[var(--muted)] text-[var(--muted-foreground)] ring-[var(--border)]',
  ok: 'bg-success-subtle text-success ring-success-line',
  warn: 'bg-warning-subtle text-warning-strong ring-warning-line',
  bad: 'bg-destructive-subtle text-destructive ring-destructive-line',
};
const BAR_TONE: Record<'run' | 'wait' | 'ok' | 'warn' | 'bad', string> = {
  run: 'bg-brand-blue', wait: 'bg-[var(--secondary)]', ok: 'bg-success', warn: 'bg-warning-strong', bad: 'bg-destructive',
};

/* Each module's icon and colour exactly as the Dashboard shows them
   (app/(dashboard)/dashboard/page.tsx — activityAppearance / the KPI cards):
   Resume Scoring FileText cyan, AI Assessment ClipboardList orange,
   AI Interview Video cyan, AI Talent Match Sparkles cyan. */
const MODULE = {
  score: { label: 'Resume Scoring', Icon: FileText, chip: 'bg-brand-cyan/10 ring-brand-cyan/15', text: 'text-brand-cyan' },
  assessment: { label: 'AI Assessment', Icon: ClipboardList, chip: 'bg-brand-orange/10 ring-brand-orange/15', text: 'text-brand-orange' },
  interview: { label: 'AI Interview', Icon: Video, chip: 'bg-brand-cyan/10 ring-brand-cyan/15', text: 'text-brand-cyan' },
  match: { label: 'AI Talent Match', Icon: Sparkles, chip: 'bg-brand-cyan/10 ring-brand-cyan/15', text: 'text-brand-cyan' },
  upload: { label: 'Resume Upload', Icon: Upload, chip: 'bg-brand-cyan/10 ring-brand-cyan/15', text: 'text-brand-cyan' },
} as const;

/** The count beside the % — "(1,234 invited)", "(2 scored)" — in brand-blue,
 *  apart from the grey % and the green status badge. */
const COUNT_TEXT = 'font-medium text-brand-blue';

/** 1,234 — counts run into the thousands. */
const n = (v: number) => (v ?? 0).toLocaleString('en-IN');

/* JD ID + version for a scoring run that was started without them (the
   context only has the JD id): read once per JD from the JD itself, shared by
   every row, re-rendering the rows that asked when it lands. */
const jdMetaCache = new Map<string, { code?: string; version?: number }>();
const jdMetaLoading = new Set<string>();
const jdMetaListeners = new Set<() => void>();
function useJdMeta(jdId: string, needed: boolean) {
  const [, setTick] = useState(0);
  useEffect(() => {
    const listener = () => setTick(t => t + 1);
    jdMetaListeners.add(listener);
    return () => { jdMetaListeners.delete(listener); };
  }, []);
  useEffect(() => {
    if (!needed || !jdId || jdMetaCache.has(jdId) || jdMetaLoading.has(jdId)) return;
    jdMetaLoading.add(jdId);
    jdService.get(jdId)
      .then(jd => { jdMetaCache.set(jdId, { code: jd.job_id || undefined, version: jd.version_number ?? undefined }); })
      .catch(() => { /* no code — the row shows the title only; a later mount tries again */ })
      .finally(() => { jdMetaLoading.delete(jdId); jdMetaListeners.forEach(l => l()); });
  }, [jdId, needed]);
  return jdMetaCache.get(jdId);
}

/** The row's shell: module icon, then the module name + status badge, the
 *  job line, the counts, and one line holding a compact bar with its % and
 *  the row's buttons (View, …, delete). */
function TaskRow({
  module,
  badge,
  job,
  counts,
  countsTitle,
  pct,
  barTone,
  extra,
  actions,
}: {
  module: keyof typeof MODULE;
  badge: React.ReactNode;
  job: React.ReactNode;
  counts?: React.ReactNode;
  /** Plain-text counts, for the tooltip when the line is cut short. */
  countsTitle?: string;
  /** null: no measurable progress — a moving bar and no percentage. */
  pct: number | null;
  barTone: string;
  extra?: React.ReactNode;
  actions: React.ReactNode;
}) {
  const m = MODULE[module];
  return (
    <li className="rounded-lg bg-[var(--card)] px-2.5 py-2 shadow-sm ring-1 ring-[var(--border)]">
      <div className="flex items-start gap-2">
        <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ring-1 ${m.chip}`}>
          <m.Icon className={`h-3 w-3 ${m.text}`} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="flex-1 truncate text-2xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">{m.label}</p>
            {badge}
          </div>
          {job}
          {extra}
          {/* One line, in this order: progress bar → % → counts (cut short
              with a tooltip when they run long — 1,000+ is normal) → buttons. */}
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <div className="h-1.5 w-10 sm:w-14 shrink-0 overflow-hidden rounded-full bg-[var(--border-dark)]">
              {pct === null
                ? <div className={`h-full w-1/2 rounded-full animate-pulse motion-reduce:animate-none ${barTone}`} />
                : <div className={`h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none ${barTone}`} style={{ width: `${pct}%` }} />}
            </div>
            {pct !== null && <span className={`${META_SM} tabular-nums shrink-0 font-medium`}>{pct}%</span>}
            {/* In brackets after the %: "100% (1,234 invited)", "(2 scored)". */}
            <p className={`${META_SM} min-w-0 flex-1 basis-20 truncate`} title={countsTitle ? `(${countsTitle})` : undefined}>
              {counts ? <><span className={COUNT_TEXT}>(</span>{counts}<span className={COUNT_TEXT}>)</span></> : null}
            </p>
            <div className="ml-auto flex shrink-0 items-center gap-1.5">{actions}</div>
          </div>
        </div>
      </div>
    </li>
  );
}

/** The job line: JD ID · name · version, one line. */
function JobLine({ code, name, version, onOpen, title, after }: { code?: string | null; name: string; version?: number | null; onOpen: () => void; title: string; after?: React.ReactNode }) {
  return (
    <button type="button" onClick={onOpen} className="mt-0.5 flex max-w-full items-center gap-1 text-left hover:text-brand-blue" title={title}>
      {code && <JobIdBadge className="inline-flex h-3.5 items-center flex-shrink-0 !px-1 !text-2xs">{code}</JobIdBadge>}
      <span className="truncate text-[11px] font-medium text-[var(--text-primary)] hover:underline">{name}</span>
      {version != null && version > 0 && (
        <span className="px-1 rounded font-semibold text-2xs leading-[14px] text-brand-blue bg-brand-blue/10 ring-1 ring-brand-blue/20 flex-shrink-0">v{version}</span>
      )}
      {after}
    </button>
  );
}

/** Small delete (remove from this list) button. */
function RemoveButton({ onClick, what }: { onClick: () => void; what: string }) {
  return (
    <IconButton label={`Remove this ${what} from the list`} tooltip="Remove from this list" variant="secondary" size="sm" className="!h-5 !w-5 !px-0 !rounded-md" onClick={onClick}>
      <Trash2 className="h-2.5 w-2.5" />
    </IconButton>
  );
}

/** One scoring run in the list. */
function RunRow({
  job,
  settled,
  onOpen,
  onView,
  onClear,
}: {
  job: ScoringJob;
  settled: number;
  onOpen: () => void;
  onView: () => void;
  onClear: () => void;
}) {
  const isComplete = job.queued === 0 && job.processing === 0;
  // 99% until nothing is left queued / processing — 199/200 never reads 100%.
  const pct = job.total > 0 ? Math.min(isComplete ? 100 : 99, Math.round((settled / job.total) * 100)) : 0;
  const exact = job.items.filter(item => item.matchResult === 'Exact Match').length;
  const cancelled = job.items.filter(item => item.status === 'Cancelled').length;
  /* Time left, like an invite send's: the pace so far (settled rows since the
     run started) over what is still queued / processing. Re-read every 15s. */
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (isComplete) return;
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, [isComplete]);
  const elapsedSec = (now - (new Date(job.startedAt).getTime() || now)) / 1000;
  const timeLeft = !isComplete && settled > 0 && elapsedSec > 0
    ? formatTimeLeft((elapsedSec / settled) * (job.queued + job.processing))
    : null;

  // Surface *why* it failed instead of just a count — a missing API key and a
  // transient network error need different reactions from the user.
  const firstFailureReason = job.items.find(item => item.status === 'Failed' && item.errorReason)?.errorReason;
  const friendlyFailureReason = firstFailureReason
    ? /openai client|api key|RS_OPENAI_API_KEY/i.test(firstFailureReason)
      ? 'AI scoring is not configured — the OpenAI API key is missing on the server. Contact your administrator.'
      : firstFailureReason
    : undefined;

  // Every resume cancelled (none scored, none failed): a neutral Cancelled, not a green Complete.
  const tone: keyof typeof BADGE_TONE = !isComplete ? 'run'
    : job.completed === 0 && job.failed > 0 ? 'bad'
    : job.failed > 0 ? 'warn'
    : job.completed === 0 && cancelled > 0 ? 'wait' : 'ok';
  const label = !isComplete ? 'Running' : tone === 'bad' ? 'Failed' : tone === 'warn' ? 'Done with failures' : tone === 'wait' ? 'Cancelled' : 'Complete';
  const meta = useJdMeta(job.jobId, !job.jobCode || job.jobVersion == null);
  const code = job.jobCode || meta?.code;
  const version = job.jobVersion ?? meta?.version;
  const countsTitle = [
    isComplete ? `${n(job.completed)} scored` : `${n(settled)}/${n(job.total)} processed${timeLeft ? ` · ${timeLeft}` : ''}`,
    exact > 0 && `${n(exact)} Exact`,
    job.failed > 0 && `${n(job.failed)} failed`,
    cancelled > 0 && `${n(cancelled)} cancelled`,
  ].filter(Boolean).join(' · ');

  return (
    <TaskRow
      module="score"
      badge={<span className={`${BADGE_SM} ring-1 ${BADGE_TONE[tone]}`}>{label}</span>}
      job={<JobLine code={code} name={job.jobTitle} version={version} onOpen={onOpen} title="Open this run's progress" />}
      countsTitle={countsTitle}
      counts={<>
        {isComplete ? <span className={COUNT_TEXT}>{n(job.completed)} scored</span> : <span className={COUNT_TEXT}>{n(settled)}/{n(job.total)} processed{timeLeft ? ` · ${timeLeft}` : ''}</span>}
        {exact > 0 && <> · {n(exact)} Exact</>}
        {job.failed > 0 && <span className="text-destructive"> · {n(job.failed)} failed</span>}
        {cancelled > 0 && <span className="text-warning-strong"> · {n(cancelled)} cancelled</span>}
      </>}
      extra={isComplete && job.failed > 0 && friendlyFailureReason ? (
        <div className="mt-1.5 px-2 py-1 bg-destructive-subtle border border-destructive-line rounded tf-error !text-[10px]">{friendlyFailureReason}</div>
      ) : undefined}
      pct={pct}
      barTone={BAR_TONE[tone]}
      actions={<>
        {isComplete && job.completed > 0 && job.failed === 0
          ? <Button variant="secondary" size="sm" className={BTN_SM} onClick={onView} title="Open Overall Activity">View</Button>
          : <Button variant="secondary" size="sm" className={BTN_SM} onClick={onOpen} title="Open this run's progress">{isComplete && job.failed > 0 ? 'Review' : 'View'}</Button>}
        {isComplete && <RemoveButton onClick={onClear} what="run" />}
      </>}
    />
  );
}

/** One bulk invite send in the list. */
function InviteRow({
  job,
  busy,
  onOpen,
  onCancel,
  onResume,
  onRemove,
}: {
  job: TrackedBulkInvite;
  busy: string | null;
  onOpen: () => void;
  onCancel: () => void;
  onResume: () => void;
  onRemove: () => void;
}) {
  const interview = job.kind !== 'assessment';
  const state = inviteStateOf(job);
  const active = isBulkInviteActive(job);
  const canManage = job.can_manage !== false;
  const finished = !active && job.status !== 'paused' && !job.stalled;
  const pct = job.total > 0 ? Math.min(finished ? 100 : 99, Math.round((job.processed / job.total) * 100)) : 0;
  const timeLeft = active && !job.stalled && (job.is_sending !== false || job.waiting_turn) ? formatTimeLeft(job.eta_seconds) : null;
  const doneWord = job.mode === 'resend' ? 'new links' : job.mode === 'reshare' ? 're-shared' : 'invited';
  /* The assessment / AI interview version sent (the JD's own version is on the JD chip). */
  const moduleVersion = inviteVersionOf(job);
  const countsTitle = [
    finished ? `${n(job.sent)} ${doneWord}` : `${n(job.processed)}/${n(job.total)} processed${timeLeft ? ` · ${timeLeft}` : ''}`,
    job.skipped > 0 && `${n(job.skipped)} skipped`,
    job.failed > 0 && `${n(job.failed)} failed`,
    (job.cancelled ?? 0) > 0 && `${n(job.cancelled ?? 0)} cancelled`,
  ].filter(Boolean).join(' · ');

  return (
    <TaskRow
      module={interview ? 'interview' : 'assessment'}
      badge={<span className={`${BADGE_SM} ring-1 ${BADGE_TONE[state.tone]}`}>{state.icon}{state.label}</span>}
      job={
        <JobLine
          code={job.jdCode ?? job.jd_code}
          name={job.jdTitle || job.jd_title || job.version_label || 'Invitations'}
          version={job.jobVersion ?? job.job_version ?? undefined}
          onOpen={onOpen}
          title="Open this send's results"
          after={moduleVersion ? (
            interview
              ? <span className="inline-flex shrink-0 whitespace-nowrap items-center rounded px-1 text-2xs leading-[14px] font-semibold tabular-nums ring-1 text-[var(--info-strong)] bg-[var(--info-subtle)] ring-[var(--info-line)]">AI Interview V{moduleVersion}</span>
              : <span className="inline-flex shrink-0 whitespace-nowrap items-center rounded px-1 text-2xs leading-[14px] font-semibold tabular-nums ring-1 text-brand-cyan bg-brand-cyan/10 ring-brand-cyan/20">Assessment V{moduleVersion}</span>
          ) : undefined}
        />
      }
      countsTitle={countsTitle}
      counts={<>
        {finished ? <span className={COUNT_TEXT}>{n(job.sent)} {doneWord}</span> : <span className={COUNT_TEXT}>{n(job.processed)}/{n(job.total)} processed{timeLeft ? ` · ${timeLeft}` : ''}</span>}
        {job.skipped > 0 && <> · {n(job.skipped)} skipped</>}
        {job.failed > 0 && <span className="text-destructive"> · {n(job.failed)} failed</span>}
        {(job.cancelled ?? 0) > 0 && <span className="text-warning-strong"> · {n(job.cancelled ?? 0)} cancelled</span>}
      </>}
      extra={job.status === 'paused' && job.paused_reason ? (
        <p className="mt-1 text-[10px] text-warning-strong [overflow-wrap:anywhere]">{job.paused_reason}</p>
      ) : undefined}
      pct={pct}
      barTone={BAR_TONE[state.tone]}
      actions={<>
        <Button variant="secondary" size="sm" className={BTN_SM} onClick={onOpen}>{finished && job.failed > 0 ? 'Review' : 'View'}</Button>
        {canManage && job.can_resume && (
          <Button variant="primary" size="sm" className={BTN_SM} onClick={onResume} disabled={busy === `resume:${job.job_id}`}>
            <Play className="h-3 w-3" />Resume
          </Button>
        )}
        {canManage && active && (
          <Button variant="secondary" size="sm" className={BTN_SM} onClick={onCancel} title="Stop — what has gone out stays sent">Cancel</Button>
        )}
        {finished && <RemoveButton onClick={onRemove} what="batch" />}
      </>}
    />
  );
}

/** A task a page registered (lib/backgroundTasks): a minimized AI Talent
 *  Match run, or resume uploads still processing. */
function MatchRow({ task, onOpen }: { task: ExternalBackgroundTask; onOpen: () => void }) {
  const upload = task.kind === 'resume-upload';
  const finished = task.done || !!task.failed;
  const pct = !finished && task.indeterminate ? null : task.done ? 100 : Math.min(99, Math.round(task.pct));
  return (
    <TaskRow
      module={upload ? 'upload' : 'match'}
      badge={
        <span className={`${BADGE_SM} ring-1 ${task.failed ? BADGE_TONE.bad : task.done ? BADGE_TONE.ok : BADGE_TONE.run}`}>
          {task.failed ? <X className="w-3 h-3" /> : task.done ? <CheckCircle2 className="w-3 h-3" /> : <Loader2 className="w-3 h-3 animate-spin motion-reduce:animate-none" />}
          {task.failed ? 'Failed' : task.done ? 'Complete' : upload ? 'Uploading' : 'Matching…'}
        </span>
      }
      job={<JobLine name={task.title} onOpen={onOpen} title={upload ? 'Open Upload History' : task.done ? 'See the matches' : 'Open'} />}
      countsTitle={task.detail}
      counts={task.detail ? <span className={COUNT_TEXT}>{task.detail}</span> : undefined}
      pct={pct}
      barTone={task.failed ? 'bg-destructive' : task.done ? 'bg-success' : 'bg-brand-blue'}
      actions={<>
        <Button variant={task.done ? 'primary' : 'secondary'} size="sm" className={BTN_SM} onClick={onOpen}>View</Button>
        {finished && task.onRemove && <RemoveButton onClick={task.onRemove} what={upload ? 'upload' : 'match'} />}
      </>}
    />
  );
}

/** A server activity (AI Talent Match run / resume upload batch) → a dock row. */
function feedTask(a: ActivityItem, act: { openMatch: () => void; openUploads: () => void; remove: () => void }): ExternalBackgroundTask {
  const upload = a.type === 'resume_upload';
  const running = a.status === 'running' || a.status === 'paused';
  const failed = !running && (a.status === 'failed' || a.status === 'cancelled');
  const fmt = (v: number) => (v ?? 0).toLocaleString('en-IN');
  let detail: string | undefined;
  if (upload) {
    const uploaded = Number(a.extra?.uploaded ?? a.done) || 0;
    const parts = running
      ? [`${fmt(a.total - a.pending)}/${fmt(a.total)} processed`]
      : [`${fmt(uploaded)} uploaded`, a.skipped ? `${fmt(a.skipped)} duplicate${a.skipped === 1 ? '' : 's'}` : '', a.failed ? `${fmt(a.failed)} failed` : '', a.cancelled ? `${fmt(a.cancelled)} cancelled` : ''];
    detail = parts.filter(Boolean).join(' · ');
    if (failed && a.error_message) detail = `${detail} — ${a.error_message}`;
  } else if (running) {
    detail = undefined;
  } else if (failed) {
    detail = a.error_message || 'Matching failed';
  } else {
    const m = Number(a.extra?.matches ?? a.done) || 0;
    detail = `${fmt(m)} matching candidate${m === 1 ? '' : 's'} found`;
  }
  return {
    id: `feed:${a.type}:${a.id}`,
    kind: upload ? 'resume-upload' : 'talent-match',
    title: [a.jd_code, a.title].filter(Boolean).join(' '),
    pct: a.progress_pct ?? (running ? 0 : 100),
    done: !running && !failed,
    failed,
    indeterminate: running && a.progress_pct === null,
    detail,
    onOpen: upload ? act.openUploads : act.openMatch,
    onRemove: running ? undefined : act.remove,
    at: a.started_at ? new Date(a.started_at).getTime() || 0 : 0,
  };
}
