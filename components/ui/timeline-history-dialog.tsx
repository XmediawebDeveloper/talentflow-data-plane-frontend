'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { LucideIcon } from 'lucide-react';
import { Clock, History, MailCheck, User, X } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { formatIST, parseIST } from '@/lib/utils/dateUtils';
import { ModalA11y } from '@/components/ui/modal-a11y';
import { Skeleton } from '@/components/ui/skeleton';

/** How many timeline events a results row shows before "View History" —
 *  the Job Details Assessment Result and AI Interview Result tabs. */
export const RESULTS_TIMELINE_LIMIT = 2;

/** One event of an invitation's full trail, as the history table shows it.
 *  Each module builds these from its own timeline builder + audit API. */
export type TimelineHistoryRow = {
  label: string;
  at: string;
  Icon: LucideIcon;
  tone: string;
  /** The event moved the invitation to a new status (vs. an edit / email signal). */
  isStatus: boolean;
  description?: string;
  /** The candidate email the audit row recorded, when the API sent one. */
  email?: string;
  /** A send's kind, shown as a small tag beside "Invited". */
  tag?: 'Resent' | 'Re-shared';
};

/** The results tabs' "View History" trigger, under the compact timeline. */
export function ViewHistoryButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className="inline-flex w-fit items-center gap-1 text-2xs font-medium text-brand-blue hover:underline"
    >
      <History className="w-3 h-3 shrink-0" /> View History
    </button>
  );
}

/** The pill on each event card (the Invitation History mockup): what the event
 *  means in words — "Invitation Sent", "Interview Started" — in the event's own
 *  colour. `subject` names the thing taken ("Interview" / "Assessment"). */
const eventPill = (label: string, subject: string): string =>
  ({
    Invited: 'Invitation Sent',
    'System Check': 'System Verified',
    'Device Check': 'Device Verified',
    Started: `${subject} Started`,
    Completed: `${subject} Completed`,
    Terminated: `${subject} Ended Early`,
    Revoked: 'Invitation Revoked',
    'Expired at': 'Link Expired',
    Bounced: 'Email Bounced',
    'Invite Failed': 'Not Delivered',
    Edited: 'Details Edited',
    'Email Changed': 'Email Updated',
    'Email Read': 'Email Opened',
    'Consent Accepted': 'Consent Given',
    'Identity Verified': 'Identity Verified',
    'Identity Check Failed': 'Identity Not Verified',
    'OTP Sent': 'Code Sent',
    'OTP Verified': 'Code Verified',
    'OTP Failed': 'Code Failed',
    'Voice Enrolled': 'Voice Enrolled',
    'Voice Enrollment Failed': 'Voice Not Enrolled',
    'Practice Completed': 'Practice Done',
    'Language Selected': 'Language Chosen',
    'Proctoring Violation': 'Flagged',
  } as Record<string, string>)[label] ?? label;

/** "31 min", "1 h 5 min", "under 1 min" — the gap between two event times. */
const formatGap = (fromAt: string, toAt: string): string | null => {
  const ms = parseIST(toAt).getTime() - parseIST(fromAt).getTime();
  if (!Number.isFinite(ms) || ms < 0) return null;
  const min = Math.round(ms / 60000);
  if (min < 1) return 'under 1 min';
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`;
};

/**
 * The complete timeline of one candidate's invitation, oldest first (latest
 * update last): one card per event on a dotted rail, at every width — the
 * Invitation History mockup. Every "View full history" / "View History" opens
 * this one. Mounted only while open, so each opening fetches afresh via `load`.
 * Portalled to <body> above the Track popups that open it.
 */
export function TimelineHistoryDialog({
  candidateName,
  candidateEmail,
  candidateCid,
  load,
  onClose,
  subject = 'Interview',
}: {
  candidateName?: string | null;
  candidateEmail?: string | null;
  /** The candidate's ID (CID), shown as a pill beside the name when sent. */
  candidateCid?: string | null;
  /** Resolves the full trail, oldest first. */
  load: () => Promise<TimelineHistoryRow[]>;
  onClose: () => void;
  /** What the candidate takes, for the Started / Completed pills. */
  subject?: 'Interview' | 'Assessment';
}) {
  const [rows, setRows] = useState<TimelineHistoryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    load()
      /* Ascending by the events' own timestamps; a stable sort, so events at
         the same instant keep the builder's order. */
      .then((r) => { if (live) setRows([...r].sort((a, b) => parseIST(a.at).getTime() - parseIST(b.at).getTime())); })
      .catch((err: unknown) => { if (live) setError(err instanceof Error && err.message ? err.message : 'Failed to load history'); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // The current status: the latest event that is a status (the last one).
  let currentIndex = -1;
  rows?.forEach((r, i) => { if (r.isStatus) currentIndex = i; });

  /* Duration on a Completed card: from the last Started before it. */
  const durationAt = (i: number): string | null => {
    if (!rows || rows[i].label !== 'Completed') return null;
    for (let j = i - 1; j >= 0; j--) {
      if (rows[j].label === 'Started') return formatGap(rows[j].at, rows[i].at);
    }
    return null;
  };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <ModalA11y innerDialog closeOnEscape={false}><div className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center z-[70] p-3 sm:p-6 max-sm:items-end max-sm:p-0" onClick={onClose}>
      <div
        className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl shadow-brand-blue/10 border border-gray-100 dark:border-slate-700/60 w-full max-w-[95vw] sm:max-w-xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none max-sm:max-w-full max-sm:max-h-[92dvh] max-sm:rounded-b-none max-sm:rounded-t-2xl max-sm:border-x-0 max-sm:border-b-0 max-sm:animate-in max-sm:slide-in-from-bottom max-sm:duration-200 motion-reduce:animate-none"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="timeline-history-title"
      >
        {/* Header: light icon tile, title, the candidate, and the close X. */}
        <div className="shrink-0 flex items-start gap-3 px-4 pt-4 pb-3 sm:px-5 sm:pt-5 sm:pb-4">
          <div className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 rounded-xl bg-brand-blue/10 dark:bg-brand-blue/20 flex items-center justify-center">
            <MailCheck className="w-5 h-5 text-brand-blue" strokeWidth={1.75} aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <h3 id="timeline-history-title" className="text-base sm:text-lg font-semibold text-gray-900 dark:text-slate-50 tracking-tight">Invitation History</h3>
            <p className="mt-0.5 flex items-center gap-1.5 min-w-0 text-xs sm:text-sm text-gray-500 dark:text-slate-400" title={[candidateName, candidateEmail].filter(Boolean).join(' · ')}>
              <User className="w-3.5 h-3.5 shrink-0" aria-hidden />
              <span className="truncate">
                {candidateName || 'Candidate'}
                {candidateEmail && <> · {candidateEmail}</>}
              </span>
              {candidateCid && (
                <span className="shrink-0 text-2xs font-mono font-medium text-brand-blue bg-brand-blue/5 ring-1 ring-brand-blue/20 px-1.5 py-0.5 rounded">
                  {candidateCid}
                </span>
              )}
            </p>
          </div>
          <IconButton label="Close" variant="secondary" size="sm" onClick={onClose} className="h-8 w-8 px-0 shrink-0">
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        {/* About five event cards tall (phones stack the pill under the date, so
            each card is taller there); older events scroll. */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4 sm:px-5 sm:pb-5 pt-1 max-h-[31.5rem] sm:max-h-[22rem]">
          {!rows && !error ? (
            <ol className="space-y-2.5" aria-busy="true" aria-label="Loading invitation history">
              {Array.from({ length: 4 }).map((_, i) => (
                <li key={i} className="flex items-stretch gap-3">
                  <div className="w-4 shrink-0 flex justify-center" aria-hidden>
                    <Skeleton className="self-center w-3 h-3 rounded-full" />
                  </div>
                  <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5">
                    <Skeleton className="w-9 h-9 shrink-0 rounded-lg" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <Skeleton className="h-4 w-32 max-w-full" />
                      <Skeleton className="h-3 w-40 max-w-full" />
                    </div>
                    <div className="shrink-0 max-sm:basis-full max-sm:pl-12">
                      <Skeleton className="h-5 w-24 rounded-md" />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          ) : error ? (
            <p className="text-sm text-destructive py-6 text-center">{error}</p>
          ) : rows && rows.length > 0 ? (
            /* The trail: hollow dots on a rail, the current status's dot filled
               in its colour; one card per event, oldest first. */
            <ol className="space-y-2.5">
              {rows.map((row, i) => {
                const isCurrent = i === currentIndex;
                const isLast = i === rows.length - 1;
                const duration = durationAt(i);
                return (
                  <li key={`${row.label}-${row.at}-${i}`} aria-current={isCurrent ? 'step' : undefined} className="relative flex items-stretch gap-3">
                    {/* Rail: the line runs on into the gap below each dot. */}
                    <div className="relative w-4 shrink-0 flex justify-center" aria-hidden>
                      {!isLast && <span className="absolute top-1/2 -bottom-2.5 w-0.5 bg-brand-blue/25 dark:bg-brand-blue/35" />}
                      {i > 0 && <span className="absolute top-0 h-1/2 w-0.5 bg-brand-blue/25 dark:bg-brand-blue/35" />}
                      <span className={`relative self-center w-3 h-3 rounded-full border-2 ${isCurrent ? `border-current bg-current ${row.tone}` : 'border-brand-blue bg-white dark:bg-slate-900'}`} />
                    </div>
                    <div className="min-w-0 flex-1 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-gray-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 shadow-[0_1px_2px_0_var(--tw-shadow-color)] shadow-slate-900/5">
                      <div className={`w-9 h-9 shrink-0 rounded-lg bg-current/10 flex items-center justify-center ${row.tone}`}>
                        <row.Icon className="w-4 h-4" strokeWidth={2} aria-hidden />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-gray-900 dark:text-slate-50 break-words">
                          {row.label}
                          {row.tag && (
                            <span className={`ml-2 align-middle tf-badge ${row.tag === 'Re-shared'
                              ? 'bg-violet-50 text-violet-700 ring-1 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/30'
                              : 'bg-brand-blue/10 text-brand-blue ring-1 ring-brand-blue/15'}`}>
                              {row.tag}
                            </span>
                          )}
                          {isCurrent && <span className="sr-only"> (current status)</span>}
                        </p>
                        <p className="mt-0.5 text-xs text-gray-500 dark:text-slate-400">{formatIST(row.at)}</p>
                        {row.description && <p className="tf-meta mt-1 break-words">{row.description}</p>}
                        {row.email && <p className="tf-meta mt-0.5 [overflow-wrap:anywhere]">{row.email}</p>}
                      </div>
                      <div className="shrink-0 flex flex-col items-end gap-1 max-sm:basis-full max-sm:items-start max-sm:pl-12">
                        <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap bg-current/10 ${row.tone}`}>
                          {eventPill(row.label, subject)}
                        </span>
                        {duration && (
                          <span className="inline-flex items-center gap-1 text-2xs sm:text-xs text-gray-500 dark:text-slate-400 whitespace-nowrap">
                            <Clock className="w-3 h-3" aria-hidden /> Duration: {duration}
                          </span>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="tf-body-muted py-6 text-center">No history recorded yet.</p>
          )}
        </div>
      </div>
    </div></ModalA11y>,
    document.body,
  );
}
