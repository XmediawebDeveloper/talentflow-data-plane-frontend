'use client';

import { Layers } from 'lucide-react';
import { formatISTDate } from '@/lib/utils/dateUtils';
import { formatScore } from '@/lib/utils/score';

/** One attempt as the switcher shows it — the same for AI Assessments and AI Interviews. */
export interface AttemptOption {
  /** 1 = first attempt. */
  number: number;
  score: number | null;
  /** Short status word: Completed, Terminated, Ended early, In progress, Not started… */
  status: string;
  /** Can't be opened (not started yet, or its details are gone); the reason is the tooltip. */
  disabledReason?: string;
}

/** The re-share that started the attempt on screen. */
export interface AttemptReshareInfo {
  at: string | null;
  reason: string | null;
  free: boolean;
}

const statusTone = (status: string): string => {
  const s = status.toLowerCase();
  if (s.startsWith('completed')) return 'bg-success-strong';
  if (s.startsWith('terminated') || s.startsWith('ended') || s.startsWith('failed')) return 'bg-destructive';
  if (s.startsWith('in progress') || s.startsWith('started')) return 'bg-warning-strong';
  return 'bg-gray-400';
};

/**
 * Top-of-result attempt bar of a re-shared candidate, shared by AI Assessments and
 * AI Interviews: which attempt is on screen, one button per attempt with its score
 * and status (so the better attempt is visible without opening each), and the
 * re-share that started this attempt. Every attempt is a full result.
 */
export default function AttemptSwitcher({
  total,
  current,
  options,
  completedAt,
  startedBy,
  onSelect,
}: {
  total: number;
  /** The attempt on screen (1 = first). */
  current: number;
  /** null while loading: plain "Attempt N" buttons are shown meanwhile. */
  options: AttemptOption[] | null;
  completedAt?: string | null;
  startedBy?: AttemptReshareInfo | null;
  onSelect: (attemptNumber: number) => void;
}) {
  if (total <= 1) return null;
  const byNumber = new Map((options || []).map((o) => [o.number, o]));

  return (
    <section
      role="status"
      aria-label="Attempts of this candidate"
      className="mb-6 rounded-xl border border-brand-blue/20 bg-brand-blue/5 ring-1 ring-brand-blue/10 shadow-sm p-4 flex flex-col gap-3"
    >
      <p className="flex items-start gap-2 text-sm font-semibold text-gray-900 min-w-0">
        <Layers className="w-4 h-4 mt-0.5 shrink-0 text-brand-blue" aria-hidden />
        <span>
          Showing Attempt {current} of {total}
          {' · '}{completedAt ? `completed ${formatISTDate(completedAt)}` : 'not completed yet'}
        </span>
      </p>
      <div role="group" aria-label="Switch attempt" className="flex flex-wrap gap-1.5">
        {Array.from({ length: total }, (_, i) => {
          const n = i + 1;
          const o = byNumber.get(n);
          const isCurrent = n === current;
          const disabled = !isCurrent && !!o?.disabledReason;
          return (
            <button
              key={n}
              type="button"
              aria-current={isCurrent ? 'page' : undefined}
              disabled={disabled}
              title={disabled ? o?.disabledReason : undefined}
              onClick={() => { if (!isCurrent) onSelect(n); }}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium ring-1 transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue ${
                isCurrent
                  ? 'bg-brand-blue text-white ring-brand-blue shadow-sm'
                  : disabled
                    ? 'bg-white text-gray-500 ring-gray-200 cursor-not-allowed'
                    : 'bg-white text-gray-700 ring-brand-blue/15 hover:bg-brand-blue/10'
              }`}
            >
              {o && <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${isCurrent ? 'bg-white' : statusTone(o.status)}`} />}
              <span>Attempt {n}</span>
              {o && <span className={isCurrent ? 'text-white/90' : 'text-gray-500'}>· {o.score != null ? `${formatScore(o.score)}%` : 'No score'} · {o.status}</span>}
              {n === total && <span className={isCurrent ? 'text-white/90' : 'text-brand-blue'}>· Latest</span>}
            </button>
          );
        })}
      </div>
      {startedBy && (
        <p className="text-sm text-gray-600">
          Re-shared on {startedBy.at ? formatISTDate(startedBy.at) : '—'}
          {startedBy.reason ? ` · Reason: ${startedBy.reason}` : ''}
          {' · '}{startedBy.free ? 'Free (problem on our side)' : 'Used a new unit'}
        </p>
      )}
    </section>
  );
}
