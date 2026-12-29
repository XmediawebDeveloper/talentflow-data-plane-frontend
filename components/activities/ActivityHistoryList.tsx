'use client';

/**
 * Overall Activity — the jobs list, grouped Job → day → send / run.
 *
 * One row per send (invites) or run (scoring): time · who · how many, one
 * progress bar, a status badge only when it needs attention (Running / Need a
 * look), and every action in a ⋯ menu. A row opens to its candidates /
 * resumes (loaded on demand through `loadItems`). Sends cleared from My
 * Activities stay here, marked — the popup is the history, the dock is not.
 */

import { useState } from 'react';
import {
  AlertTriangle, ChevronDown, ChevronRight, Eye, EyeOff, FileText, Loader2, MoreVertical, RotateCcw, Square, Users,
} from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import JobIdBadge, { JOB_ID_BADGE_FIT } from '@/components/jobs/JobIdBadge';
import NameAvatar from '@/components/ui/name-avatar';
import { Skeleton } from '@/components/ui/skeleton';
import type { ActivityKind, ActivityRow } from './ActivitiesOverviewModal';
import { Collapse } from '@/components/ui/collapse';

/** One candidate (invite) or resume (scoring) inside a send / run. */
export interface ActivityItemLine {
  id: string;
  name: string;
  /** Email (invites) or resume source / version (scoring). */
  sub?: string | null;
  status: 'queued' | 'processing' | 'sent' | 'scored' | 'skipped' | 'failed' | 'cancelled';
  reason?: string | null;
  /** Scoring: 0–100 and the verdict. */
  score?: number | null;
  match?: string | null;
}

const STATUS: Record<ActivityItemLine['status'], { label: string; chip: string }> = {
  queued: { label: 'In queue', chip: 'bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-300' },
  processing: { label: 'In progress', chip: 'bg-brand-blue/10 text-brand-blue' },
  sent: { label: 'Sent', chip: 'bg-success-subtle text-success' },
  scored: { label: 'Scored', chip: 'bg-success-subtle text-success' },
  skipped: { label: 'Skipped', chip: 'bg-brand-orange/10 text-brand-orange-deep' },
  failed: { label: 'Failed', chip: 'bg-destructive-subtle text-destructive' },
  cancelled: { label: 'Cancelled', chip: 'bg-warning-subtle text-warning-strong' },
};
const matchChip = (match: string) =>
  /exact/i.test(match) ? 'bg-success-subtle text-success'
    : /partial|strong/i.test(match) ? 'bg-warning-subtle text-warning-strong'
      : 'bg-gray-100 text-gray-600 dark:bg-slate-800 dark:text-slate-300';

const dayKey = (iso?: string | null) => (iso ? new Date(iso).toDateString() : 'unknown');
const dayLabel = (iso?: string | null) => {
  if (!iso) return 'Earlier';
  const d = new Date(iso);
  const date = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const today = new Date();
  const yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return `Today · ${date}`;
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday · ${date}`;
  return date;
};
const timeOf = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—');
const pctOf = (r: ActivityRow) => (r.total > 0 ? Math.round(((r.total - r.queue) / r.total) * 100) : 0);
const stateOf = (r: ActivityRow) => (r.running ? 'running' : r.look ? 'look' : 'done');
const barTone = (s: string) => (s === 'running' ? 'bg-brand-blue' : s === 'look' ? 'bg-warning-strong' : 'bg-success');

function StateBadge({ state }: { state: string }) {
  const cls = 'tf-badge ring-1 shrink-0 [&_svg]:h-3 [&_svg]:w-3';
  if (state === 'running') return <span className={`${cls} bg-brand-blue/10 text-brand-blue ring-brand-blue/20`}><Loader2 className="animate-spin motion-reduce:animate-none" />Running</span>;
  return <span className={`${cls} bg-warning-subtle text-warning-strong ring-warning-line`}><AlertTriangle />Need a look</span>;
}

const toggle = (set: Set<string>, v: string) => { const next = new Set(set); if (next.has(v)) next.delete(v); else next.add(v); return next; };

export default function ActivityHistoryList({
  kind, jobs, rowsOfJob, search, picked, actionable, onPick, again,
  onOpenRow, onRetry, onCancel, onToggleDock, loadItems, onOpenHref,
}: {
  kind: ActivityKind;
  /** The job keys on this page (JD code or title), newest activity first. */
  jobs: string[];
  rowsOfJob: (job: string) => ActivityRow[];
  search: string;
  picked: Set<string>;
  actionable: (r: ActivityRow) => boolean;
  onPick: (key: string) => void;
  again: string;
  onOpenRow: (r: ActivityRow) => void;
  onRetry: (r: ActivityRow) => void;
  onCancel: (r: ActivityRow) => void;
  /** Hide from / show again in My Activities (history stays either way). */
  onToggleDock?: (r: ActivityRow) => void;
  loadItems?: (r: ActivityRow) => Promise<ActivityItemLine[]>;
  /** "Open in Resume Scoring": the caller closes itself and moves there in-app (no page reload). */
  onOpenHref?: (href: string) => void;
}) {
  const scoring = kind === 'scoring';
  const noun = scoring ? 'resumes' : 'candidates';
  const runWord = scoring ? 'run' : 'send';
  const today = new Date().toDateString();
  // Jobs and today's day start open; a search opens everything it matched.
  const [closedJobs, setClosedJobs] = useState<Set<string>>(new Set());
  const [openDays, setOpenDays] = useState<Set<string>>(new Set());
  const [closedDays, setClosedDays] = useState<Set<string>>(new Set());
  const [openRows, setOpenRows] = useState<Set<string>>(new Set());
  const [lines, setLines] = useState<Record<string, ActivityItemLine[] | 'loading' | 'error'>>({});
  const searching = !!search.trim();

  const expand = (r: ActivityRow) => {
    setOpenRows(prev => toggle(prev, r.key));
    if (!loadItems || (lines[r.key] && lines[r.key] !== 'error')) return;
    setLines(prev => ({ ...prev, [r.key]: 'loading' }));
    loadItems(r)
      .then(items => setLines(prev => ({ ...prev, [r.key]: items })))
      .catch(() => setLines(prev => ({ ...prev, [r.key]: 'error' })));
  };

  const menu = (r: ActivityRow) => (
    <DropdownMenu modal={false} mobileSheet>
      <DropdownMenuTrigger asChild>
        <button type="button" aria-label={`Actions for the ${timeOf(r.startedAt)} ${runWord}`} title="Actions"
          className="tf-kebab-btn">
          <MoreVertical className="w-4 h-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        {!r.history && <DropdownMenuItem onSelect={() => onOpenRow(r)}><Eye className="h-4 w-4 text-menu-icon-view" />View progress</DropdownMenuItem>}
        {loadItems && <DropdownMenuItem onSelect={() => expand(r)}><Users className="h-4 w-4 text-menu-icon-secondary" />{openRows.has(r.key) ? `Hide ${noun}` : `View ${noun} (${r.total})`}</DropdownMenuItem>}
        {r.canManage && !r.running && r.retryable > 0 && (
          <DropdownMenuItem onSelect={() => onRetry(r)}><RotateCcw className="h-4 w-4 text-menu-icon-share" />{again} ({r.retryable} failed / cancelled)</DropdownMenuItem>
        )}
        {scoring && r.href && onOpenHref && <DropdownMenuItem onSelect={() => onOpenHref(r.href!)}><FileText className="h-4 w-4 text-menu-icon-score" />Open in Resume Scoring</DropdownMenuItem>}
        {onToggleDock && !r.running && (
          <DropdownMenuItem onSelect={() => onToggleDock(r)}>
            {r.cleared ? <Eye className="h-4 w-4 text-menu-icon-secondary" /> : <EyeOff className="h-4 w-4 text-menu-icon-secondary" />}
            {r.cleared ? 'Show in My Activities' : 'Hide from My Activities'}
          </DropdownMenuItem>
        )}
        {r.canManage && r.running && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive" onSelect={() => onCancel(r)}><Square className="h-4 w-4" />Cancel {runWord}</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="space-y-3">
      {jobs.map(job => {
        const rows = rowsOfJob(job);
        const head = rows[0];
        const jobOpen = searching || !closedJobs.has(job);
        const total = rows.reduce((n, r) => n + r.total, 0);
        const done = rows.reduce((n, r) => n + r.done, 0);
        const days = [...new Set(rows.map(r => dayKey(r.startedAt)))];
        return (
          <section key={job} className="overflow-hidden rounded-xl border border-gray-200 dark:border-slate-700">
            <button type="button" onClick={() => setClosedJobs(prev => toggle(prev, job))} aria-expanded={jobOpen}
              className="flex w-full flex-wrap items-center gap-2 bg-gray-50 px-3 py-2.5 text-left dark:bg-slate-800/60">
              {jobOpen ? <ChevronDown className="h-4 w-4 text-gray-500" /> : <ChevronRight className="h-4 w-4 text-gray-500" />}
              {head.code && <JobIdBadge className={JOB_ID_BADGE_FIT} title={head.code}>{head.code}</JobIdBadge>}
              <span className="min-w-0 truncate text-sm font-semibold text-gray-900 dark:text-slate-100" title={head.title}>{head.title}</span>
              {head.jdVersion ? <span className="rounded bg-brand-blue/10 px-1.5 py-0.5 text-2xs font-semibold text-brand-blue ring-1 ring-brand-blue/20">v{head.jdVersion}</span> : null}
              {head.modVersion && !scoring ? <span className="whitespace-nowrap rounded bg-brand-cyan/10 px-1.5 py-0.5 text-2xs font-semibold text-brand-cyan ring-1 ring-brand-cyan/20">V{head.modVersion}</span> : null}
              <span className="ml-auto tf-meta tabular-nums">{rows.length} {rows.length === 1 ? runWord : `${runWord}s`} · {done}/{total} {scoring ? 'scored' : 'sent'}</span>
            </button>

            {jobOpen && days.map(dk => {
              const dayRows = rows.filter(r => dayKey(r.startedAt) === dk);
              const id = `${job}|${dk}`;
              const dayOpen = searching || openDays.has(id) || (dk === today && !closedDays.has(id));
              return (
                <div key={dk} className="border-t border-gray-100 dark:border-slate-800">
                  <button type="button" aria-expanded={dayOpen}
                    onClick={() => (dk === today ? setClosedDays(prev => toggle(prev, id)) : setOpenDays(prev => toggle(prev, id)))}
                    className="flex w-full items-center gap-2 px-3 py-2 pl-8 text-left">
                    {dayOpen ? <ChevronDown className="h-3.5 w-3.5 text-gray-500" /> : <ChevronRight className="h-3.5 w-3.5 text-gray-500" />}
                    <span className="text-xs font-semibold text-gray-700 dark:text-slate-300">{dayLabel(dayRows[0].startedAt)}</span>
                    <span className="ml-auto tf-meta">{dayRows.length} {dayRows.length === 1 ? runWord : `${runWord}s`} · {dayRows.reduce((n, r) => n + r.total, 0)} {noun}</span>
                  </button>
                  <Collapse open={dayOpen}>
                    <ul className="divide-y divide-gray-100 dark:divide-slate-800">
                      {dayRows.map(r => {
                        const st = stateOf(r);
                        const pct = pctOf(r);
                        const rowOpen = openRows.has(r.key);
                        const data = lines[r.key];
                        return (
                          <li key={r.key} className={picked.has(r.key) ? 'bg-brand-blue/[0.04]' : ''}>
                            <div className="flex items-center gap-3 px-3 py-2.5 pl-8">
                              {actionable(r)
                                ? <input type="checkbox" className="tf-checkbox" checked={picked.has(r.key)} onChange={() => onPick(r.key)} aria-label={`Select the ${timeOf(r.startedAt)} ${runWord}`} />
                                : <span className="w-4 shrink-0" aria-hidden />}
                              <button type="button" onClick={() => expand(r)} aria-expanded={rowOpen} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                                {rowOpen ? <ChevronDown className="h-3.5 w-3.5 shrink-0 text-gray-500" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0 text-gray-500" />}
                                <span className="min-w-0">
                                  <span className="block text-sm font-medium text-gray-900 dark:text-slate-100">
                                    {timeOf(r.startedAt)}
                                    {r.by && <span className="font-normal text-gray-500"> · {r.by}</span>}
                                    {scoring && r.jdVersion ? <span className="font-normal text-gray-500"> · JD v{r.jdVersion}</span> : null}
                                  </span>
                                  <span className="block truncate tf-meta">
                                    {r.total} {noun}
                                    {scoring && (r.exact ?? 0) > 0 && <span className="text-success"> · {r.exact} Exact match</span>}
                                    {r.failed > 0 && <span className="text-destructive"> · {r.failed} failed</span>}
                                    {r.cleared && <span> · Cleared from My Activities</span>}
                                  </span>
                                </span>
                              </button>
                              <span className="hidden w-32 shrink-0 items-center gap-2 sm:flex" title={`${r.done} of ${r.total} ${scoring ? 'scored' : 'sent'}`}>
                                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-slate-700"><span className={`block h-full rounded-full ${barTone(st)}`} style={{ width: `${pct}%` }} /></span>
                                <span className="tf-meta w-12 text-right tabular-nums">{r.done}/{r.total}</span>
                              </span>
                              {st !== 'done' && <StateBadge state={st} />}
                              {menu(r)}
                            </div>
                            <Collapse open={rowOpen}>
                              <div className="bg-slate-50/60 px-3 pb-3 pl-16 dark:bg-slate-950/30">
                                {data === 'loading' || data === undefined ? (
                                  <div aria-busy="true" aria-label={`Loading ${noun}`} className="space-y-2 py-2">
                                    <Skeleton className="h-3.5 w-2/3" />
                                    <Skeleton className="h-3.5 w-1/2" />
                                    <Skeleton className="h-3.5 w-3/5" />
                                  </div>
                                ) : data === 'error' ? (
                                  <p className="py-2 text-xs text-destructive">Couldn’t load the {noun}. <button type="button" className="font-semibold underline" onClick={() => { setOpenRows(prev => toggle(prev, r.key)); expand(r); }}>Try again</button></p>
                                ) : data.length === 0 ? (
                                  <p className="py-2 tf-meta">No {noun} to show.</p>
                                ) : (
                                  <ul className="space-y-1">
                                    {data
                                      .filter(l => !searching || `${l.name} ${l.sub ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()) || `${r.code ?? ''} ${r.title}`.toLowerCase().includes(search.trim().toLowerCase()))
                                      .sort((a, b) => (scoring ? (b.score ?? -1) - (a.score ?? -1) : 0))
                                      .map(l => (
                                        <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-white px-3 py-2 ring-1 ring-gray-200 dark:bg-slate-900 dark:ring-slate-700">
                                          <NameAvatar name={l.name} size="xs" />
                                          <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-medium text-gray-900 dark:text-slate-100" title={l.name}>{l.name}</span>
                                            {l.sub && <span className="block truncate tf-meta" title={l.sub}>{l.sub}</span>}
                                          </span>
                                          {scoring && l.status === 'scored' && l.score != null ? (
                                            <>
                                              <span className="w-10 text-right text-sm font-semibold tabular-nums text-gray-900 dark:text-slate-100">{Math.round(l.score)}</span>
                                              {l.match && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${matchChip(l.match)}`}>{l.match}</span>}
                                            </>
                                          ) : (
                                            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS[l.status].chip}`} title={l.reason ?? undefined}>{STATUS[l.status].label}</span>
                                          )}
                                        </li>
                                      ))}
                                  </ul>
                                )}
                              </div>
                            </Collapse>
                          </li>
                        );
                      })}
                    </ul>
                  </Collapse>
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
