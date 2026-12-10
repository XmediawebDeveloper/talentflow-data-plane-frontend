'use client';

import CandidateHeader from './CandidateHeader';
import { CloseWindowPill } from './CloseWindowPill';
import { parseIST } from '@/lib/utils/dateUtils';

// Mirrors the AI interview's completed page (CandidateAIInterviewPortal,
// step 'completed'): the candidate header, then a centred thank-you. Reached
// only after the submission finished, so closing the window is safe now.
// The details card shows only the rows it has data for (a revisit of a
// finished link has the job but no submission response).
export function CompletedScreen({
  jobTitle,
  submittedAt,
  answered,
  total,
}: {
  jobTitle?: string;
  submittedAt?: string;
  answered?: number;
  total?: number;
} = {}) {
  // Backend timestamps are naive IST; shown in the candidate's own time zone.
  const submittedDate = submittedAt ? parseIST(submittedAt) : null;
  const submittedLabel = submittedDate && !Number.isNaN(submittedDate.getTime())
    ? submittedDate.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
    : null;
  const rows = [
    jobTitle ? { label: 'Job', value: jobTitle } : null,
    submittedLabel ? { label: 'Submitted', value: submittedLabel } : null,
    typeof answered === 'number' && typeof total === 'number' && total > 0
      ? { label: 'Answered', value: `${answered} of ${total}` }
      : null,
  ].filter((r): r is { label: string; value: string } => r !== null);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-gray-50">
      <CandidateHeader />
      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="max-w-lg w-full text-center">
          <div className="relative mx-auto mb-7 w-20 h-20">
            <span className="absolute inset-0 rounded-full bg-success/10 ring-8 ring-success/5" aria-hidden="true" />
            <span className="relative flex w-20 h-20 items-center justify-center">
              {/* The circle-check icon, drawn on arrival (tf-draw-stroke). */}
              <svg viewBox="0 0 24 24" className="w-10 h-10 text-success" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" pathLength={1} className="tf-draw-stroke" />
                <path d="m9 12 2 2 4-4" pathLength={1} className="tf-draw-stroke tf-draw-stroke-late" />
              </svg>
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">Thank you for attending the assessment</h1>
          <p className="mt-3 text-base text-gray-600">Your responses have been submitted successfully.</p>
          {rows.length > 0 && (
            <dl className="mt-6 mx-auto max-w-sm rounded-xl border border-gray-100 bg-white p-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 text-left text-sm animate-in fade-in slide-in-from-bottom-2 duration-300 [animation-delay:500ms] fill-mode-both motion-reduce:animate-none">
              {rows.map((r) => (
                <div key={r.label} className="contents">
                  <dt className="text-gray-500">{r.label}</dt>
                  <dd className="font-medium text-gray-900 truncate" title={r.value}>{r.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <CloseWindowPill className="mt-6" />
        </div>
      </main>
    </div>
  );
}
