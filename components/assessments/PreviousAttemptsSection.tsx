'use client';

import { useEffect, useState } from 'react';
import { History, Eye, AlertCircle } from 'lucide-react';
import AppModal from '@/components/ui/app-modal';
import { Skeleton } from '@/components/ui/skeleton';
import {
  assessmentService,
  type DetailedResultResponse,
  type PreviousAttempt,
} from '@/lib/services/assessmentService';
import { formatISTStamp } from '@/lib/utils/dateUtils';
import { formatScore } from '@/lib/utils/score';

const REFERENCE_BADGE = 'Reference only — not the final result';

function statusLabel(a: PreviousAttempt): string {
  const s = (a.status || '').toLowerCase();
  if (a.completed_at || s === 'completed') return 'Completed';
  if (s === 'not_started') return 'Not started';
  if (a.exited_at || s === 'abandoned' || a.termination_code) return 'Ended early';
  if (a.started_at) return 'In progress';
  return 'Not started';
}

function ReferenceBadge() {
  return (
    <span className="inline-flex items-center rounded-full bg-brand-orange/10 text-brand-orange-deep ring-1 ring-brand-orange/20 px-2 py-0.5 text-xs font-medium whitespace-nowrap">
      {REFERENCE_BADGE}
    </span>
  );
}

function ScoreChip({ label, value }: { label: string; value?: number | null }) {
  if (value == null) return null;
  return (
    <div className="rounded-lg bg-brand-blue/5 ring-1 ring-brand-blue/10 px-3 py-2 min-w-[5.5rem]">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-sm font-semibold text-brand-blue">{formatScore(value)}%</div>
    </div>
  );
}

/** Read-only view of one earlier attempt. Questions and answers come from the
 *  normal result endpoint, which still serves a detached attempt. */
function AttemptViewer({
  assessmentId,
  attempt,
  onClose,
}: {
  assessmentId: string;
  attempt: PreviousAttempt;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<DetailedResultResponse | null>(null);
  const [loading, setLoading] = useState(attempt.details_available && !!attempt.attempt_id);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!attempt.details_available || !attempt.attempt_id) return;
    let cancelled = false;
    assessmentService
      .getResultDetails(assessmentId, attempt.attempt_id)
      .then((d) => { if (!cancelled) setDetail(d); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load this attempt.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [assessmentId, attempt.attempt_id, attempt.details_available, retry]);

  const rounds = attempt.round_scores ?? [];
  const questions = detail?.question_evaluations ?? [];
  const p = attempt.proctoring;

  return (
    <AppModal
      open
      onCancel={onClose}
      size="xl"
      mobileSheet
      sheetFullHeight
      closeButton
      title={`Attempt ${attempt.attempt_number}`}
      subtitle={attempt.completed_at ? `Completed ${formatISTStamp(attempt.completed_at)}` : statusLabel(attempt)}
      icon={<History className="h-5 w-5" />}
      headerExtra={<ReferenceBadge />}
      bodyClassName="space-y-5"
    >
      <div className="flex flex-wrap gap-2">
        <ScoreChip label="Overall" value={attempt.overall_score} />
        <ScoreChip label="HR" value={attempt.hr_score} />
        <ScoreChip label="Technical" value={attempt.technical_score} />
        <ScoreChip label="Coding" value={attempt.coding_score} />
        {attempt.overall_score == null && (
          <p className="text-sm text-gray-500">No score was recorded for this attempt.</p>
        )}
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-gray-500">Status</dt><dd className="text-gray-800">{statusLabel(attempt)}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-gray-500">Started</dt><dd className="text-gray-800">{attempt.started_at ? formatISTStamp(attempt.started_at) : 'N/A'}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-gray-500">Re-shared</dt><dd className="text-gray-800">{attempt.reshared_at ? formatISTStamp(attempt.reshared_at) : 'N/A'}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-gray-500">Reason</dt><dd className="text-gray-800 text-right break-words min-w-0">{attempt.reshare_reason || 'N/A'}</dd></div>
      </dl>

      {p && (
        <div>
          <h4 className="text-sm font-semibold text-gray-900 mb-2">Proctoring summary</h4>
          <div className="flex flex-wrap gap-2 text-xs">
            <span className="rounded-full bg-gray-100 text-gray-700 px-2 py-1">Tab switches: {p.tab_switch_count}</span>
            <span className="rounded-full bg-gray-100 text-gray-700 px-2 py-1">Copy / paste: {p.copy_paste_count}</span>
            <span className="rounded-full bg-gray-100 text-gray-700 px-2 py-1">Violations: {p.violation_count}</span>
            {p.integrity_status && <span className="rounded-full bg-gray-100 text-gray-700 px-2 py-1 capitalize">Integrity: {p.integrity_status}</span>}
          </div>
        </div>
      )}

      {rounds.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-gray-900 mb-2">Section scores</h4>
          <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
            {rounds.map((r) => (
              <li key={r.round_type} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span className="capitalize text-gray-800">{r.round_type}</span>
                <span className="text-gray-600">{r.questions_correct}/{r.questions_total} correct · {formatScore(r.raw_score)}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h4 className="text-sm font-semibold text-gray-900 mb-2">Questions and answers</h4>
        {!attempt.details_available ? (
          <p className="text-sm text-gray-500">Per-question detail is no longer available for this attempt.</p>
        ) : loading ? (
          <div className="space-y-2" aria-busy="true">
            <Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" />
          </div>
        ) : error ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-brand-orange/5 ring-1 ring-brand-orange/20 px-3 py-2 text-sm text-brand-orange-deep">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="min-w-0 break-words">{error}</span>
            <button type="button" onClick={() => { setError(null); setLoading(true); setRetry((n) => n + 1); }} className="font-medium underline">Retry</button>
          </div>
        ) : questions.length === 0 ? (
          <p className="text-sm text-gray-500">No questions were answered in this attempt.</p>
        ) : (
          <ol className="space-y-2">
            {questions.map((q, i) => {
              const answer = q.candidate_code_submission
                || q.candidate_answer_text
                || (q.candidate_selected_options?.length ? q.candidate_selected_options.join(', ') : '');
              return (
                <li key={q.question_id} className="rounded-lg border border-gray-200 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm text-gray-900 min-w-0 break-words">
                      <span className="text-gray-500 mr-1">{i + 1}.</span>{q.problem_title || q.question_text}
                    </p>
                    <span className="shrink-0 text-xs font-medium text-brand-blue whitespace-nowrap">
                      {formatScore(q.points_earned)} / {formatScore(q.points_possible)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-500 capitalize">{q.round_type} · {q.question_type}</p>
                  <pre className="mt-2 whitespace-pre-wrap break-words text-sm text-gray-700 font-sans">{answer || 'No answer given.'}</pre>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </AppModal>
  );
}

/** "Previous attempts (n)" on a candidate's result — only after a Re-share. */
export default function PreviousAttemptsSection({
  assessmentId,
  invitationId,
  reshareCount,
}: {
  assessmentId: string;
  invitationId: string;
  reshareCount: number;
}) {
  const [items, setItems] = useState<PreviousAttempt[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<PreviousAttempt | null>(null);

  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    assessmentService
      .getPreviousAttempts(assessmentId, invitationId)
      .then((r) => { if (!cancelled) setItems(r.items); })
      .catch((e) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not load previous attempts.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [assessmentId, invitationId, nonce]);

  if (reshareCount <= 0) return null;

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5 mt-4" aria-label="Previous attempts">
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <History className="h-4 w-4 text-brand-blue" />
        <h3 className="text-sm font-semibold text-gray-900">Previous attempts ({items ? items.length : reshareCount})</h3>
        <ReferenceBadge />
      </div>
      {loading ? (
        <div className="space-y-2" aria-busy="true"><Skeleton className="h-12 w-full" /><Skeleton className="h-12 w-full" /></div>
      ) : error ? (
        <div className="flex flex-wrap items-center gap-3 text-sm text-brand-orange-deep">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="min-w-0 break-words">{error}</span>
          <button type="button" onClick={() => { setError(null); setLoading(true); setNonce((n) => n + 1); }} className="font-medium underline">Retry</button>
        </div>
      ) : !items || items.length === 0 ? (
        <p className="text-sm text-gray-500">No earlier attempts were recorded.</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {items.map((a, i) => (
            <li key={`${a.attempt_number}-${a.attempt_id ?? i}`} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div className="min-w-0 text-sm">
                <span className="font-medium text-gray-900">Attempt {a.attempt_number}</span>
                <span className="text-gray-500"> · {statusLabel(a)}</span>
                {a.overall_score != null && <span className="text-gray-700"> · {formatScore(a.overall_score)}%</span>}
                {a.reshared_at && <span className="block sm:inline text-xs text-gray-500 sm:ml-2">Re-shared {formatISTStamp(a.reshared_at)}</span>}
              </div>
              <button
                type="button"
                onClick={() => setOpen(a)}
                disabled={!a.attempt_id}
                className="inline-flex items-center gap-1 text-sm font-medium text-brand-blue hover:underline disabled:text-gray-400 disabled:no-underline disabled:cursor-not-allowed"
              >
                <Eye className="h-4 w-4" aria-hidden /> View
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && <AttemptViewer assessmentId={assessmentId} attempt={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
