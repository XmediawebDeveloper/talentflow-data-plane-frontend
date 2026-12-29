'use client';

import { useEffect, useRef } from 'react';
import { ArrowDown, ArrowUp, Columns3, Layers } from 'lucide-react';
import { formatISTDate } from '@/lib/utils/dateUtils';
import { formatScore } from '@/lib/utils/score';
import InfoHint from '@/components/help/InfoHint';
import { HELP_TEXT } from '@/lib/help/recruitmentGuides';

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

/** A re-share: when, why, and whether it was free. */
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

const reshareText = (r: AttemptReshareInfo) =>
  `${r.at ? formatISTDate(r.at) : '—'}${r.reason ? ` · Reason: ${r.reason}` : ''} · ${r.free ? 'Free (problem on our side)' : 'Used a new unit'}`;

/** Typing in a field must never switch attempts. */
const isTypingTarget = (el: EventTarget | null): boolean => {
  const t = el as HTMLElement | null;
  if (!t) return false;
  return t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName);
};

/**
 * Top-of-result attempt bar of a re-shared candidate, shared by AI Assessments and
 * AI Interviews. The latest attempt is the default; earlier ones open from here.
 * - one button per attempt with score + status (one scrolling row on phones),
 *   ← / → switch attempts (not while typing or with a popup open);
 * - an earlier attempt is flagged clearly, with a way back to the latest and why it
 *   was replaced (the re-share that followed it);
 * - the score change against the attempt before;
 * - "Compare attempts" when the host passes `onCompare`.
 */
export default function AttemptSwitcher({
  total,
  current,
  options,
  completedAt,
  startedBy,
  replacedBy,
  onSelect,
  onCompare,
}: {
  total: number;
  /** The attempt on screen (1 = first). */
  current: number;
  /** null while loading: plain "Attempt N" buttons are shown meanwhile. */
  options: AttemptOption[] | null;
  completedAt?: string | null;
  /** The re-share that started the attempt on screen. */
  startedBy?: AttemptReshareInfo | null;
  /** The re-share that replaced the attempt on screen (earlier attempts only). */
  replacedBy?: AttemptReshareInfo | null;
  onSelect: (attemptNumber: number) => void;
  onCompare?: () => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const byNumber = new Map((options || []).map((o) => [o.number, o]));
  const canOpen = (n: number) => n >= 1 && n <= total && n !== current && !byNumber.get(n)?.disabledReason;

  // ← / →: the nearest attempt that can be opened in that direction.
  useEffect(() => {
    if (total <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || isTypingTarget(e.target)) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
      if (!step) return;
      for (let n = current + step; n >= 1 && n <= total; n += step) {
        if (canOpen(n)) { e.preventDefault(); onSelect(n); return; }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Phones: the row scrolls sideways; keep the attempt on screen in view.
  useEffect(() => {
    rowRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [current]);

  if (total <= 1) return null;
  const isLatest = current === total;
  const cur = byNumber.get(current);
  const prev = byNumber.get(current - 1);
  const delta = cur?.score != null && prev?.score != null ? Math.round((cur.score - prev.score) * 10) / 10 : null;

  return (
    <section
      aria-label="Attempts of this candidate"
      className={`mb-6 rounded-xl border p-4 flex flex-col gap-3 shadow-sm ring-1 ${
        isLatest ? 'border-brand-blue/20 bg-brand-blue/5 ring-brand-blue/10' : 'border-warning-strong/30 bg-warning-subtle ring-warning-strong/10'
      }`}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2 text-sm font-semibold text-gray-900 min-w-0" role="status">
          <Layers className="w-4 h-4 mt-0.5 shrink-0 text-brand-blue" aria-hidden />
          <span>
            {isLatest ? `Showing the latest attempt (${current} of ${total})` : `You're viewing Attempt ${current} of ${total} — not the latest`}
            {' · '}{completedAt ? `completed ${formatISTDate(completedAt)}` : 'not completed yet'}
            {' '}<InfoHint text={HELP_TEXT.attempts} label="What attempts are" />
            {delta != null && delta !== 0 && (
              <span className={`ml-1.5 inline-flex items-center gap-0.5 font-medium ${delta > 0 ? 'text-success-strong' : 'text-destructive'}`}>
                {delta > 0 ? <ArrowUp className="w-3.5 h-3.5" aria-hidden /> : <ArrowDown className="w-3.5 h-3.5" aria-hidden />}
                {delta > 0 ? '+' : ''}{formatScore(delta)} vs Attempt {current - 1}
              </span>
            )}
          </span>
        </p>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {!isLatest && canOpen(total) && (
            <button type="button" onClick={() => onSelect(total)} className="text-sm font-medium text-brand-blue hover:underline underline-offset-2">
              View latest →
            </button>
          )}
          {onCompare && (
            <button
              type="button"
              onClick={onCompare}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-brand-blue ring-1 ring-brand-blue/20 hover:bg-brand-blue/10"
            >
              <Columns3 className="w-3.5 h-3.5" aria-hidden /> Compare attempts
            </button>
          )}
        </div>
      </div>

      <div
        ref={rowRef}
        role="group"
        aria-label="Switch attempt (← / → keys)"
        className="flex flex-wrap gap-1.5 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:-mx-1 max-sm:px-1 max-sm:pb-1"
      >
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
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium ring-1 transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-blue ${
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

      {!isLatest && replacedBy && (
        <p className="text-sm text-gray-700">
          <span className="font-medium">This attempt was replaced:</span>{' '}
          {cur?.status ? `${cur.status} → ` : ''}re-shared on {reshareText(replacedBy)}
        </p>
      )}
      {startedBy && (
        <p className="text-sm text-gray-600">Started by a re-share on {reshareText(startedBy)}</p>
      )}
    </section>
  );
}
