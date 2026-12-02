'use client';

/* "Overall Activity" — every job in My Activities for one module (AI
   Assessment / AI Interview / Resume Scoring) in one popup: totals, one
   overall bar, a job table with per-row Send again / Re-score / Cancel,
   and Select All for doing that to many jobs at once. Opened from the My Activities dock; the
   page underneath never changes.

   The jobs are grouped Job → day → send / run (time · who · how many), each
   with its actions in a ⋯ menu; a send opens to its candidates / resumes.
   The popup is the history: sends cleared from My Activities stay here
   (marked), Today and Yesterday show first and older ones load on request.
   A cross-job candidate list needs a backend list API that does not exist
   yet, so it is not shown. */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle, CheckCircle2, ClipboardList, FileText, Layers, Loader2, Minus, RotateCcw, Search, Square, Video, XCircle,
} from 'lucide-react';
import AppModal from '@/components/ui/app-modal';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import ListPagination from '@/components/ListPagination';
import ActivityHistoryList, { type ActivityItemLine } from './ActivityHistoryList';
import { useModuleQuota } from '@/contexts/QuotaContext';
import { UnitsCost, UnitsNotice } from '@/components/ui/units';

export type ActivityKind = 'assessment' | 'interview' | 'scoring';

/** One job (one send / one scoring run) as the overview shows it. */
export interface ActivityRow {
  key: string;
  kind: ActivityKind;
  code?: string | null;
  title: string;
  jdVersion?: number | null;
  /** Assessment / AI interview version sent. */
  modVersion?: number | null;
  total: number;
  done: number;
  failed: number;
  skipped: number;
  cancelled: number;
  queue: number;
  running: boolean;
  /** Finished with failures. */
  look: boolean;
  startedAt?: string | null;
  /** May cancel / send again / re-score (owner or admin). */
  canManage: boolean;
  /** Rows that Send again / Re-score would put back (failed + cancelled). */
  retryable: number;
  /** Scoring only: Exact Match count. */
  exact?: number;
  /** Who started it (invites carry the sender's name). */
  by?: string | null;
  /** Cleared from My Activities — still shown here as history. */
  cleared?: boolean;
  /** History only (not tracked by this browser): no live progress popup. */
  history?: boolean;
  /** Scoring: the Resume Scoring page for this JD. */
  href?: string;
}

export const ACTIVITY_MODULE: Record<ActivityKind, {
  label: string; short: string; Icon: typeof FileText; text: string; verb: string; unit: 'AS' | 'AIU' | 'RS'; again: string;
}> = {
  assessment: { label: 'AI Assessment', short: 'Assessment', Icon: ClipboardList, text: 'text-brand-orange', verb: 'Sent', unit: 'AS', again: 'Send again' },
  interview: { label: 'AI Interview', short: 'AI Interview', Icon: Video, text: 'text-brand-cyan', verb: 'Sent', unit: 'AIU', again: 'Send again' },
  scoring: { label: 'Resume Scoring', short: 'Scoring', Icon: FileText, text: 'text-brand-cyan', verb: 'Scored', unit: 'RS', again: 'Re-score' },
};
const KINDS: ActivityKind[] = ['assessment', 'interview', 'scoring'];
const UNIT_NOUN: Record<ActivityKind, string> = { assessment: 'Assessment',interview: 'AI Interview', scoring: 'Resume Scoring' };

const n = (v: number) => (v ?? 0).toLocaleString('en-IN');
const pctOf = (r: Pick<ActivityRow, 'total' | 'queue'>) => (r.total > 0 ? Math.round(((r.total - r.queue) / r.total) * 100) : 0);
const stateOf = (r: ActivityRow) => (r.running ? 'running' : r.look ? 'look' : 'done');

type Pill = 'all' | 'running' | 'done' | 'look' | 'cancelled';

/** The list as it was left — the host keeps it while a job's own popup
 *  replaces this one, so "Back to Overall Activity" comes back to it. */
export interface ActivitiesOverviewView {
  kind: ActivityKind;
  pill: Pill;
  q: string;
  page: number;
  perPage: number;
  showOlder: boolean;
  showCleared: boolean;
}

export default function ActivitiesOverviewModal({
  open,
  kind,
  onKindChange,
  onClose,
  rows,
  onOpenRow,
  onRetry,
  onCancel,
  onMinimize,
  loadItems,
  onToggleDock,
  olderAvailable = false,
  loading = false,
  loadingOlder = false,
  onLoadOlder,
  view,
  onViewChange,
}: {
  open: boolean;
  kind: ActivityKind;
  onKindChange: (k: ActivityKind) => void;
  onClose: () => void;
  rows: ActivityRow[];
  /** That job's own progress popup. */
  onOpenRow: (row: ActivityRow) => void;
  /** Send again / Re-score every failed + cancelled row of these jobs.
   *  Resolves with the keys of rows that could not be restarted (kept ticked). */
  onRetry: (rows: ActivityRow[]) => Promise<string[] | void>;
  /** Stop these running jobs (what is done stays done). Resolves once the
   *  host's confirm is answered: keys of rows whose cancel failed ([] = all
   *  cancelled), or null when nothing was cancelled ("Keep …" chosen). */
  onCancel: (rows: ActivityRow[]) => Promise<string[] | null> | void;
  /** Hide the popup; everything keeps running in My Activities. */
  onMinimize: () => void;
  /** A send's candidates / a run's resumes, when its row is opened. */
  loadItems?: (row: ActivityRow) => Promise<ActivityItemLine[]>;
  /** Hide from / show again in My Activities (history stays either way). */
  onToggleDock?: (row: ActivityRow) => void;
  /** Sends older than yesterday exist (or may exist) on the server. */
  olderAvailable?: boolean;
  /** The history's first read is still in flight. */
  loading?: boolean;
  loadingOlder?: boolean;
  /** Fetch the sends older than yesterday. */
  onLoadOlder?: () => void;
  /** The list as last left (pill, search, page …), to open on again. */
  view?: ActivitiesOverviewView | null;
  onViewChange?: (view: ActivitiesOverviewView) => void;
}) {
  const router = useRouter();
  // The saved filters belong to one module; the layout choices to all.
  const saved = view?.kind === kind ? view : null;
  const [pill, setPill] = useState<Pill>(saved?.pill ?? 'all');
  const [q, setQ] = useState(saved?.q ?? '');
  const [page, setPage] = useState(saved?.page ?? 1);
  const [perPage, setPerPage] = useState(view?.perPage ?? 10);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirmRetry, setConfirmRetry] = useState<ActivityRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  // History window: Today + Yesterday first; cleared sends shown (marked).
  const [showOlder, setShowOlder] = useState(view?.showOlder ?? false);
  const [showCleared, setShowCleared] = useState(view?.showCleared ?? true);
  // Reported only while open: a closed mount shows the fallback module, which
  // must not overwrite what was left.
  useEffect(() => {
    if (open) onViewChange?.({ kind, pill, q, page, perPage, showOlder, showCleared });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, kind, pill, q, page, perPage, showOlder, showCleared]);

  const m = ACTIVITY_MODULE[kind];
  const quota = useModuleQuota(m.unit);
  const since = (() => { const d = new Date(); d.setDate(d.getDate() - 1); d.setHours(0, 0, 0, 0); return d.getTime(); })();
  const recent = (r: ActivityRow) => !r.startedAt || new Date(r.startedAt).getTime() >= since;
  const inKind = rows.filter(r => r.kind === kind && (showCleared || !r.cleared));
  const olderCount = inKind.filter(r => !recent(r)).length;
  const mine = showOlder ? inKind : inKind.filter(recent);
  const sum = mine.reduce((s, r) => ({
    total: s.total + r.total, done: s.done + r.done, failed: s.failed + r.failed, skipped: s.skipped + r.skipped,
    cancelled: s.cancelled + r.cancelled, queue: s.queue + r.queue, running: s.running + (r.running ? 1 : 0), exact: s.exact + (r.exact ?? 0),
  }), { total: 0, done: 0, failed: 0, skipped: 0, cancelled: 0, queue: 0, running: 0, exact: 0 });
  const overall = pctOf(sum);
  /* Nothing of this module on screen yet and the history is still loading:
     skeletons, not zero counts and "No … jobs yet". */
  const pending = loading && mine.length === 0;

  const reset = () => { setPage(1); setPicked(new Set()); };
  const switchKind = (k: ActivityKind) => { onKindChange(k); setPill('all'); setQ(''); reset(); };

  const list = mine
    .filter(r => pill === 'all' || (pill === 'cancelled' ? r.cancelled > 0 : stateOf(r) === pill))
    .filter(r => !q || `${r.code ?? ''} ${r.title}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => Number(b.running) - Number(a.running) || String(b.startedAt ?? '').localeCompare(String(a.startedAt ?? '')));
  /* Grouped by job (JD ID, else title); paging is by job. A page past the end
     (a job removed, a filter changed) shows the last one. */
  const jobOf = (r: ActivityRow) => r.code || r.title;
  const jobs = [...new Set(list.map(jobOf))];
  const lastPage = Math.max(1, Math.ceil(jobs.length / perPage));
  const curPage = Math.min(page, lastPage);
  const pageJobs = jobs.slice((curPage - 1) * perPage, curPage * perPage);

  /* Send again / Re-score works two ways: per row (a job with failed /
     cancelled rows), and in bulk for the ticked jobs. The confirm counts
     whichever set it was opened with. */
  const retryCount = (confirmRetry ?? []).reduce((t, r) => t + r.retryable, 0);

  /* A job can be ticked only when a bulk action applies to it: cancel (still
     running) or Send again / Re-score (has failed / cancelled rows). Select
     All and the checkbox column hide when no job qualifies. */
  const actionable = (r: ActivityRow) => r.canManage && (r.running || r.retryable > 0);
  const manageable = list.filter(actionable);
  const canSelect = mine.some(actionable);
  const allPicked = manageable.length > 0 && manageable.every(r => picked.has(r.key));
  const toggleAll = () => setPicked(allPicked ? new Set() : new Set(manageable.map(r => r.key)));
  const toggle = (key: string) => setPicked(prev => { const nx = new Set(prev); if (nx.has(key)) nx.delete(key); else nx.add(key); return nx; });
  /* Only ticks that still apply: a job that finished cleanly while ticked
     drops out instead of leaving a stale "1 selected". */
  const pickedRows = mine.filter(r => picked.has(r.key) && actionable(r));
  const retryRows = pickedRows.filter(r => r.retryable > 0 && !r.running);
  const bulkRetryCount = retryRows.reduce((t, r) => t + r.retryable, 0);
  const cancelRows = pickedRows.filter(r => r.running);

  const PILLS: { k: Pill; label: string; v: number; icon: React.ReactNode; tone: string }[] = [
    { k: 'all', label: 'All', v: mine.length, icon: <Layers />, tone: 'text-[var(--muted-foreground)]' },
    { k: 'running', label: 'Running', v: mine.filter(r => r.running).length, icon: <Loader2 />, tone: 'text-brand-blue' },
    { k: 'done', label: 'Done', v: mine.filter(r => stateOf(r) === 'done').length, icon: <CheckCircle2 />, tone: 'text-success' },
    { k: 'look', label: 'Need a look', v: mine.filter(r => stateOf(r) === 'look').length, icon: <AlertTriangle />, tone: 'text-warning-strong' },
    { k: 'cancelled', label: 'Cancelled', v: mine.filter(r => r.cancelled > 0).length, icon: <XCircle />, tone: 'text-warning-strong' },
  ];
  const pillCls = (on: boolean) => `inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-1 text-xs sm:px-3 sm:py-1.5 sm:text-sm transition-all [&_svg]:h-3.5 [&_svg]:w-3.5 ${on
    ? 'border-brand-blue/40 ring-2 ring-brand-blue/20 bg-brand-blue/[0.05]'
    : 'border-[var(--border)] bg-[var(--card)] hover:border-brand-blue/30 hover:shadow-sm'}`;

  const available = quota.availableUnits;
  const knownUnits = !quota.isUnlimited && available !== null && available >= 0;
  const shortUnits = !!confirmRetry && knownUnits && retryCount > (available ?? 0);

  /* The summary bar: every candidate of this module, by outcome. */
  const segments = [
    { key: 'done', label: m.verb, v: sum.done, bar: 'bg-success', dot: 'bg-success' },
    { key: 'failed', label: 'Failed', v: sum.failed, bar: 'bg-destructive', dot: 'bg-destructive' },
    { key: 'skipped', label: 'Skipped', v: sum.skipped, bar: 'bg-brand-orange', dot: 'bg-brand-orange' },
    { key: 'cancelled', label: 'Cancelled', v: sum.cancelled, bar: 'bg-warning-strong', dot: 'bg-warning-strong' },
    { key: 'queue', label: 'Queue', v: sum.queue, bar: '', dot: 'bg-[var(--border-dark)]' },
  ];
  const share = (v: number) => (sum.total > 0 ? (v / sum.total) * 100 : 0);
  const runningJobs = mine.filter(r => r.running).length;
  const lookJobs = mine.filter(r => stateOf(r) === 'look').length;
  const headState = runningJobs ? 'running' : lookJobs ? 'look' : 'done';
  const allRunning = rows.filter(r => r.running).length;

  return (
    <>
      <AppModal
        open={open}
        onCancel={onClose}
        size="xl"
        mobileSheet
        tone="plain"
        icon={<Layers className="h-5 w-5" />}
        title="Overall Activity"
        subtitle={loading && !rows.length ? 'Loading your activity…' : `${rows.length} job${rows.length === 1 ? '' : 's'} in My Activities${allRunning ? ` · ${allRunning} running` : ' · all finished'}`}
        headerExtra={
          <Button
            variant="secondary"
            size="sm"
            onClick={onMinimize}
            className="px-2 sm:px-3"
            aria-label="Minimize"
            title="Minimize — everything keeps running. Open it again from My Activities at the bottom-right."
          >
            <Minus className="h-4 w-4" />
            <span className="hidden sm:inline">Minimize</span>
          </Button>
        }
        cancelLabel="Close"
        footerStart="Jobs keep running in the background — you can leave this popup at any time."
        bodyClassName="!pt-4"
      >
        <div className="space-y-4">
          {/* Module cards — pick one; each shows its own jobs and progress. */}
          <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Module" data-tf-tabs="cards">
            {KINDS.map(k => {
              const mm = ACTIVITY_MODULE[k];
              const kr = rows.filter(r => r.kind === k);
              const kt = kr.reduce((t, r) => ({ total: t.total + r.total, queue: t.queue + r.queue }), { total: 0, queue: 0 });
              const kp = pctOf(kt);
              const kRun = kr.filter(r => r.running).length;
              const kLook = kr.some(r => stateOf(r) === 'look');
              const on = k === kind;
              return (
                <button key={k} type="button" role="tab" aria-selected={on} disabled={!kr.length} onClick={() => switchKind(k)}
                  className={`flex min-w-0 flex-col items-start gap-2 rounded-xl border px-2.5 py-2 text-left transition-all disabled:cursor-not-allowed disabled:opacity-50 sm:flex-row sm:items-center sm:gap-3 sm:px-3 sm:py-2.5 ${on
                    ? 'border-brand-blue/40 bg-brand-blue/[0.04] ring-2 ring-brand-blue/20'
                    : 'border-[var(--border)] bg-[var(--card)] hover:border-brand-blue/30 hover:shadow-sm'}`}>
                  <span className={`flex h-7 w-7 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-lg ring-1 ${k === 'assessment' ? 'bg-brand-orange/10 ring-brand-orange/15' : 'bg-brand-cyan/10 ring-brand-cyan/15'}`}>
                    <mm.Icon className={`h-4 w-4 ${mm.text}`} />
                  </span>
                  <span className="w-full min-w-0 flex-1">
                    <span className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2">
                      <span className={`truncate text-xs sm:text-sm ${on ? 'font-semibold text-brand-blue' : 'font-medium text-[var(--text-primary)]'}`}>
                        <span className="sm:hidden">{mm.short}</span><span className="hidden sm:inline">{mm.label}</span>
                      </span>
                      {loading && !kr.length
                        ? <Skeleton className="h-3 w-12 shrink-0" />
                        : <span className="tf-meta shrink-0 tabular-nums">{kr.length} job{kr.length === 1 ? '' : 's'}<span className="hidden lg:inline">{kRun ? ` · ${kRun} running` : ''}</span></span>}
                    </span>
                    <span className="mt-1.5 flex items-center gap-2">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--border-dark)]">
                        <span className={`block h-full rounded-full transition-[width] duration-500 ${kRun ? 'bg-brand-blue' : kLook ? 'bg-warning-strong' : 'bg-success'}`} style={{ width: `${kr.length ? kp : 0}%` }} />
                      </span>
                      <span className="tf-meta w-9 shrink-0 text-right tabular-nums">{kr.length ? `${kp}%` : '—'}</span>
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Summary — the same status card as the live progress popups. */}
          <div className="rounded-xl border border-[var(--border)] px-4 py-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              {pending ? (
                <div className="flex min-w-0 flex-1 items-start gap-3" role="status" aria-label="Loading activity">
                  <Skeleton className="mt-0.5 h-8 w-8 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-1.5 pt-0.5">
                    <Skeleton className="h-4 w-56 max-w-full" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                  <Skeleton className="h-7 w-14 shrink-0" />
                </div>
              ) : (<>
              <div className="flex min-w-0 items-start gap-3">
                <span className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${headState === 'running'
                  ? 'bg-brand-blue/10 text-brand-blue' : headState === 'look' ? 'bg-warning-subtle text-warning-strong' : 'bg-success-subtle text-success'}`}>
                  {headState === 'running' ? <Loader2 className="h-4 w-4 animate-spin" /> : headState === 'look' ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                </span>
                <div className="min-w-0" aria-live="polite">
                  <p className="tf-section-title leading-tight">
                    {m.label}: {n(sum.done)} of {n(sum.total)} {m.verb.toLowerCase()}
                  </p>
                  <p className="tf-meta">
                    {mine.length} job{mine.length === 1 ? '' : 's'}
                    {runningJobs ? ` · ${runningJobs} running` : ''}
                    {lookJobs ? ` · ${lookJobs} need a look` : ''}
                    {kind === 'scoring' && sum.exact > 0 ? ` · ${n(sum.exact)} Exact Match` : ''}
                  </p>
                </div>
              </div>
              <span className={`text-2xl font-semibold tabular-nums ${headState === 'running' ? 'text-brand-blue' : headState === 'look' ? 'text-warning-strong' : 'text-success'}`}>{overall}%</span>
              </>)}
            </div>
            <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-[var(--border-dark)]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={overall}
              aria-label={`${n(sum.total - sum.queue)} of ${n(sum.total)} processed`}>
              {segments.filter(sg => sg.bar).map(sg => (
                <div key={sg.key} className={`${sg.bar} h-full transition-[width] duration-500`} style={{ width: `${share(sg.v)}%` }} />
              ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              {segments.map(sg => (
                <span key={sg.key} className="inline-flex items-center gap-1.5 tf-meta">
                  <span className={`h-2 w-2 rounded-full ${sg.dot}`} />
                  {sg.label} {pending ? <Skeleton className="h-3 w-5" /> : <b className="tabular-nums text-[var(--text-primary)]">{n(sg.v)}</b>}
                </span>
              ))}
            </div>
          </div>


          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Status">
            {PILLS.map(x => (
              <button key={x.k} type="button" role="tab" aria-selected={pill === x.k} className={pillCls(pill === x.k)} onClick={() => { setPill(x.k); reset(); }}>
                <span className={x.tone}>{x.icon}</span>
                <span className="text-[var(--muted-foreground)]">{x.label}:</span>
                {pending ? <Skeleton className="h-3.5 w-4" /> : <b className="tabular-nums">{x.v}</b>}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canSelect && (
              <label className={`inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] pl-[11px] pr-3 text-sm ${manageable.length ? '' : 'opacity-50'}`}>
                <input type="checkbox" className="tf-checkbox" checked={allPicked} disabled={!manageable.length} onChange={toggleAll} aria-label="Select all jobs" />
                Select All <span className="tf-meta">({n(manageable.length)})</span>
              </label>
            )}
            <label className="flex h-9 min-w-[10rem] flex-1 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 sm:max-w-xs">
              <Search className="h-4 w-4 shrink-0 text-[var(--muted-foreground)]" />
              <input value={q} onChange={e => { setQ(e.target.value); reset(); }} placeholder="Search JD ID or job…" className="w-full bg-transparent text-sm outline-none" aria-label="Search jobs" />
            </label>
            <label className="inline-flex items-center gap-2 text-xs text-gray-600 dark:text-slate-300">
              <input type="checkbox" className="tf-checkbox" checked={showCleared} onChange={e => { setShowCleared(e.target.checked); reset(); }} />
              Include cleared
            </label>
            {pickedRows.length > 0 && (
              <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto max-sm:[&>button]:flex-1">
                <span className="tf-meta max-sm:basis-full">{pickedRows.length} selected</span>
                {bulkRetryCount > 0 && (
                  <Button variant="primary" size="sm" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => setConfirmRetry(retryRows)}>
                    {m.again} ({n(bulkRetryCount)})
                  </Button>
                )}
                {cancelRows.length > 0 && (
                  <Button variant="secondary" size="sm" icon={<Square className="h-3.5 w-3.5" />} onClick={async () => {
                    // Untick only once the cancel is confirmed and done; "Keep
                    // scoring/sending" keeps the ticks, failed rows stay ticked.
                    const acted = cancelRows.map(r => r.key);
                    const failed = await onCancel(cancelRows);
                    if (!failed) return;
                    setPicked(prev => new Set([...prev].filter(k => !acted.includes(k) || failed.includes(k))));
                  }}>
                    Cancel running ({cancelRows.length})
                  </Button>
                )}
                <Button variant="secondary" size="sm" onClick={() => setPicked(new Set())}>Clear</Button>
              </div>
            )}
          </div>

          {pageJobs.length === 0 && (loading || loadingOlder) ? (
            /* Job cards, as bars, while the history (or "Load more") is read. */
            <div className="space-y-2" role="status" aria-label="Loading jobs">
              {[0, 1, 2].map(i => (
                <div key={i} className="overflow-hidden rounded-xl border border-gray-200 dark:border-slate-700">
                  <div className="flex items-center gap-2 bg-gray-50 px-3 py-2.5 dark:bg-slate-800/60">
                    <Skeleton className="h-4 w-4 shrink-0" />
                    <Skeleton className="h-5 w-16 shrink-0" />
                    <Skeleton className={`h-4 ${i % 2 ? 'w-1/4' : 'w-1/3'}`} />
                    <Skeleton className="ml-auto h-3 w-24 shrink-0" />
                  </div>
                  <div className="flex items-center gap-2 border-t border-gray-100 px-3 py-2 pl-8 dark:border-slate-800">
                    <Skeleton className="h-3 w-16" />
                    <Skeleton className="ml-auto h-3 w-20" />
                  </div>
                </div>
              ))}
            </div>
          ) : pageJobs.length === 0 ? (
            <p className="rounded-xl border border-[var(--border)] px-4 py-10 text-center tf-meta">
              {mine.length ? 'No job matches this filter.'
                : inKind.length ? 'Nothing from Today or Yesterday — use “Load more” below.'
                  : rows.some(r => r.kind === kind) ? 'Everything here is cleared from My Activities — tick “Include cleared”.'
                    : `No ${m.label} jobs yet.`}
            </p>
          ) : (
            <ActivityHistoryList
              kind={kind}
              jobs={pageJobs}
              rowsOfJob={job => list.filter(r => jobOf(r) === job)}
              search={q}
              picked={picked}
              actionable={actionable}
              onPick={toggle}
              again={m.again}
              onOpenRow={onOpenRow}
              onRetry={r => setConfirmRetry([r])}
              onCancel={r => { void onCancel([r]); }}
              onToggleDock={onToggleDock}
              loadItems={loadItems}
              onOpenHref={href => { onClose(); router.push(href); }}
            />
          )}

          {(olderCount > 0 || olderAvailable || showOlder) && (
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-xs text-gray-600 dark:text-slate-300">
              {showOlder ? (
                <>Showing all loaded history
                  <Button variant="secondary" size="sm" className="!h-7 !px-2 text-xs" onClick={() => { setShowOlder(false); reset(); }}>Show Today and Yesterday only</Button>
                </>
              ) : (
                <>Showing Today and Yesterday
                  <Button variant="secondary" size="sm" className="!h-7 !px-2 text-xs" disabled={loadingOlder}
                    icon={loadingOlder ? <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" /> : undefined}
                    onClick={() => { setShowOlder(true); reset(); onLoadOlder?.(); }}>
                    Load more{olderCount ? ` (${olderCount} older)` : ''}
                  </Button>
                </>
              )}
            </div>
          )}

          <ListPagination
            currentPage={curPage}
            itemsPerPage={perPage}
            totalItems={jobs.length}
            onPageChange={setPage}
            onItemsPerPageChange={v => { setPerPage(v); setPage(1); }}
            itemLabel="jobs"
            pageSizeOptions={[10, 25, 50]}
          />
        </div>
      </AppModal>

      {/* Units confirm for Send again / Re-score across jobs. */}
      <AppModal mobileSheet
        open={!!confirmRetry}
        onCancel={() => { if (!busy) setConfirmRetry(null); }}
        size="sm"
        tone="warning"
        zIndexClass="z-[70]"
        title={`${m.again} across ${confirmRetry?.length ?? 0} job${confirmRetry?.length === 1 ? '' : 's'}?`}
        actions={[{
          label: `${m.again} ${n(retryCount)}`,
          variant: 'primary',
          disabled: shortUnits,
          loading: busy,
          onClick: async () => {
            if (!confirmRetry) return;
            setBusy(true);
            try {
              const failed = ((await onRetry(confirmRetry)) as string[] | undefined) ?? [];
              // Untick the rows that restarted; rows that could not be
              // restarted stay ticked for another try (a throw keeps them all).
              setPicked(new Set(failed));
            } finally {
              setBusy(false); setConfirmRetry(null);
            }
          },
        }]}
      >
        <div className="space-y-2">
          <p className="tf-body-secondary">
            {n(retryCount)} failed or cancelled {kind === 'scoring' ? 'resumes are scored again' : 'candidates are sent again'}.
            {!quota.isUnlimited && !knownUnits && <> This uses up to <b>{n(retryCount)} {UNIT_NOUN[kind]} units</b>.</>}
          </p>
          {(quota.isUnlimited || knownUnits) && (
            <UnitsCost module={UNIT_NOUN[kind]} uses={retryCount} available={available ?? 0} unlimited={quota.isUnlimited} />
          )}
          {shortUnits && <UnitsNotice kind="short" module={UNIT_NOUN[kind]} available={available ?? 0} need={retryCount} />}
        </div>
      </AppModal>
    </>
  );
}
