'use client';

import { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { History, Loader2, MailCheck, User, X } from 'lucide-react';
import { IconButton } from '@/components/ui/icon-button';
import { formatIST, parseIST } from '@/lib/utils/dateUtils';
import { ModalA11y } from '@/components/ui/modal-a11y';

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

/**
 * The complete timeline of one candidate's invitation, oldest first (latest
 * update last): one card per event on a dotted rail, at every width.
 * Mounted only while open, so each opening fetches afresh via `load`.
 */
export function TimelineHistoryDialog({
  candidateName,
  candidateEmail,
  load,
  onClose,
}: {
  candidateName?: string | null;
  candidateEmail?: string | null;
  /** Resolves the full trail, oldest first. */
  load: () => Promise<TimelineHistoryRow[]>;
  onClose: () => void;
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
  /* The pill on each event card's right, in the event's own colour: the
     current status ringed and bold, earlier statuses light; plain activity
     (edits, email signals) neutral grey. */
  const statusPill = (row: TimelineHistoryRow, i: number) =>
    i === currentIndex ? (
      <span className={`tf-badge text-xs font-semibold bg-current/10 ring-1 ring-current/20 whitespace-nowrap ${row.tone}`}>
        Current status
      </span>
    ) : row.isStatus ? (
      <span className={`tf-badge text-xs font-medium bg-current/[0.07] whitespace-nowrap ${row.tone}`}>
        Previous status
      </span>
    ) : (
      <span className="tf-badge text-xs font-medium text-gray-500 bg-gray-50 ring-1 ring-gray-200 dark:text-slate-400 dark:bg-slate-800/60 dark:ring-slate-700 whitespace-nowrap">
        Activity
      </span>
    );

  return (
    <ModalA11y innerDialog closeOnEscape={false}><div className="fixed inset-0 bg-gray-900/50 dark:bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-6" onClick={onClose}>
      <div
        className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl shadow-brand-blue/10 border border-gray-100 dark:border-slate-700/60 w-full max-w-[95vw] sm:max-w-2xl max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-3rem)] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="timeline-history-title"
      >
        {/* Header: light icon tile, title, the candidate, and the close X. */}
        <div className="shrink-0 flex items-start gap-3 sm:gap-4 px-4 pt-4 pb-3 sm:px-6 sm:pt-6 sm:pb-4">
          <div className="w-11 h-11 sm:w-14 sm:h-14 shrink-0 rounded-xl sm:rounded-2xl bg-brand-blue/10 dark:bg-brand-blue/20 flex items-center justify-center">
            <MailCheck className="w-5 h-5 sm:w-7 sm:h-7 text-brand-blue" aria-hidden />
          </div>
          <div className="min-w-0 flex-1 pt-0.5">
            <h3 id="timeline-history-title" className="text-lg sm:text-xl font-semibold text-gray-900 dark:text-slate-50 tracking-tight">Invitation History</h3>
            <p className="tf-body-muted mt-1 flex items-center gap-1.5 min-w-0" title={[candidateName, candidateEmail].filter(Boolean).join(' · ')}>
              <User className="w-4 h-4 shrink-0" aria-hidden />
              <span className="truncate">
                {candidateName || 'Candidate'}
                {candidateEmail && <> · {candidateEmail}</>}
              </span>
            </p>
          </div>
          <IconButton label="Close" variant="secondary" size="sm" onClick={onClose} className="h-9 w-9 px-0 shrink-0">
            <X className="w-4 h-4" />
          </IconButton>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6 pt-1">
          {!rows && !error ? (
            <div className="flex items-center justify-center py-10">
              <Loader2 className="w-6 h-6 text-brand-blue animate-spin motion-reduce:animate-none" />
            </div>
          ) : error ? (
            <p className="text-sm text-destructive py-6 text-center">{error}</p>
          ) : rows && rows.length > 0 ? (
            /* The trail: a rail of dots on the left (the current status filled),
               one card per event, oldest first. */
            <ol className="space-y-3">
              {rows.map((row, i) => {
                const isCurrent = i === currentIndex;
                const isLast = i === rows.length - 1;
                return (
                  <li key={`${row.label}-${row.at}-${i}`} className="relative flex items-stretch gap-3 sm:gap-4">
                    {/* Rail: the line runs on into the gap below each dot. */}
                    <div className="relative w-4 shrink-0 flex justify-center" aria-hidden>
                      {!isLast && <span className="absolute top-1/2 -bottom-3 w-0.5 bg-brand-blue/25 dark:bg-brand-blue/35" />}
                      {i > 0 && <span className="absolute top-0 h-1/2 w-0.5 bg-brand-blue/25 dark:bg-brand-blue/35" />}
                      <span className={`relative self-center w-3.5 h-3.5 rounded-full border-2 ${isCurrent ? `border-current bg-current ${row.tone}` : 'border-brand-blue bg-white dark:bg-slate-900'}`} />
                    </div>
                    <div className={`min-w-0 flex-1 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border bg-white dark:bg-slate-900 p-3 sm:p-4 ${isCurrent ? 'border-gray-300 dark:border-slate-600 shadow-sm' : 'border-gray-200 dark:border-slate-700'}`}>
                      <div className={`w-10 h-10 sm:w-11 sm:h-11 shrink-0 rounded-xl bg-current/10 flex items-center justify-center ${row.tone}`}>
                        <row.Icon className="w-5 h-5" aria-hidden />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm sm:text-base font-semibold text-gray-900 dark:text-slate-50 break-words">{row.label}</p>
                        <p className="tf-meta mt-0.5">{formatIST(row.at)}</p>
                        {row.description && <p className="tf-meta mt-1 break-words">{row.description}</p>}
                        {row.email && <p className="tf-meta mt-0.5 [overflow-wrap:anywhere]">{row.email}</p>}
                      </div>
                      <div className="shrink-0 max-sm:basis-full max-sm:pl-[3.25rem]">{statusPill(row, i)}</div>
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
    </div></ModalA11y>
  );
}
