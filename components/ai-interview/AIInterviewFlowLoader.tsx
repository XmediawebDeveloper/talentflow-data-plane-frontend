'use client';

import { Skeleton } from '@/components/ui/skeleton';

/**
 * Shared full-page loader for every step of the AI interview config flow.
 *
 * A single navigation chains several loading screens back to back — e.g.
 * "AI Interview → Create" on Job Details renders the dispatcher's loader, then
 * the route's Suspense fallback, then the page's own fetch loader. They all
 * render through here so the chain reads as one continuous screen.
 *
 * It is a skeleton of the step being opened — the same page sheet,
 * breadcrumb, step indicator and body blocks — so nothing jumps when the real
 * page paints. `variant` picks the body: Configure (JD card + settings
 * sections | summary), Preview (title + JD card and sections | summary) or
 * Clusters (the same shape the clusters editor's own loading skeleton draws).
 */
export default function AIInterviewFlowLoader({
  message = 'Loading…',
  variant = 'config',
}: {
  message?: string;
  variant?: 'config' | 'preview' | 'clusters';
}) {
  const jdCard = (
    <div className="tf-card-soft px-4 py-3.5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center gap-2">
            <Skeleton className="h-5 w-16 rounded-md" />
            <Skeleton className="h-5 w-48 max-w-full" />
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
          <Skeleton className="h-3.5 w-80 max-w-full" />
        </div>
        <div className="flex gap-2 shrink-0">
          <Skeleton className="h-8 w-24 rounded-lg" />
          {variant === 'config' && <Skeleton className="h-8 w-28 rounded-lg" />}
        </div>
      </div>
    </div>
  );

  const section = (key: number) => (
    <div key={key} className="tf-card-soft p-4 space-y-4">
      <div className="flex items-center gap-3">
        <Skeleton className="h-9 w-9 rounded-xl shrink-0" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-3 w-64 max-w-full" />
        </div>
      </div>
      <div className="tf-grid-2">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-28 w-full rounded-xl" />
      </div>
    </div>
  );

  const summary = (
    <div className="tf-card-soft p-4 space-y-3">
      <Skeleton className="h-5 w-44" />
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center justify-between gap-3">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-3.5 w-16" />
        </div>
      ))}
    </div>
  );

  if (variant === 'clusters') {
    return (
      <main className="tf-page" aria-busy="true" aria-label={message}>
        <div className="mx-auto w-full max-w-[1400px]">
          <div className="tf-page-sheet min-h-[calc(100dvh-7rem)]">
            <div className="mb-4 md:mb-6 flex items-center gap-2">
              <Skeleton className="h-3 w-16" />
              <Skeleton className="h-3 w-3" />
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-3" />
              <Skeleton className="h-3 w-28" />
            </div>

            <div className="flex items-center justify-center sm:justify-start gap-3 mb-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Skeleton className="h-8 w-8 rounded-full" />
                  <Skeleton className="hidden sm:block h-3 w-16" />
                </div>
              ))}
            </div>

            <div className="flex items-center gap-3 mb-6">
              <Skeleton className="h-11 w-11 rounded-xl shrink-0" />
              <div className="space-y-2 min-w-0 flex-1">
                <Skeleton className="h-6 w-48 max-w-full" />
                <Skeleton className="h-4 w-64 max-w-full" />
              </div>
            </div>

            <div className="space-y-5">
              {Array.from({ length: 2 }).map((_, s) => (
                <div key={s} className="tf-panel overflow-hidden">
                  <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 bg-gray-50">
                    <div className="flex items-center gap-3">
                      <Skeleton className="h-9 w-9 rounded-xl" />
                      <div className="space-y-2">
                        <Skeleton className="h-5 w-40" />
                        <Skeleton className="h-3 w-24" />
                      </div>
                    </div>
                  </div>
                  <div className="px-4 pt-4 pb-3 border-b border-gray-100">
                    <Skeleton className="h-3 w-16 mb-3" />
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <Skeleton key={i} className="h-6 w-24 rounded-full" />
                      ))}
                    </div>
                  </div>
                  <div className="p-4 space-y-2.5">
                    {Array.from({ length: 2 }).map((_, i) => (
                      <div key={i} className="flex items-center gap-2 rounded-xl border border-gray-100 px-3.5 py-3">
                        <Skeleton className="h-4 w-4 rounded" />
                        <Skeleton className="h-5 w-12 rounded" />
                        <Skeleton className="h-4 flex-1 max-w-[40%]" />
                        <Skeleton className="h-5 w-16 rounded-full" />
                        <Skeleton className="h-6 w-6 rounded-full" />
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="tf-page" aria-busy="true" aria-label={message}>
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet min-h-[calc(100dvh-7rem)]">
          {/* Breadcrumb */}
          <div className="mb-4 md:mb-6 flex items-center gap-2">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-3 w-3" />
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-3 w-3" />
            <Skeleton className="h-3 w-28" />
          </div>

          {/* Step indicator band (AIInterviewStepIndicator) */}
          <div className="-mx-4 md:-mx-8 px-4 md:px-8 pt-3 pb-3 sm:pb-4 mb-4 sm:mb-6 border-b border-gray-100 dark:border-slate-700/60">
            <div className="rounded-xl border border-gray-100 dark:border-slate-700/60 px-3 py-3 sm:px-5 sm:py-4">
              <div className="flex items-center gap-2 sm:gap-3 lg:justify-center lg:gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className={`flex items-center gap-2 sm:gap-3 lg:gap-4 min-w-0 ${i === 3 ? 'flex-none' : 'flex-1 lg:flex-none'}`}>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <Skeleton className="w-9 h-9 sm:w-10 sm:h-10 rounded-full" />
                      <Skeleton className="hidden lg:block h-3.5 w-20" />
                    </div>
                    {i < 3 && <Skeleton className="flex-1 min-w-3 lg:flex-none lg:w-24 h-0.5 rounded-full" />}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {variant === 'preview' ? (
            <>
              <div className="mb-6 flex items-start gap-3">
                <Skeleton className="h-11 w-11 rounded-xl shrink-0" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-6 w-48 max-w-full" />
                  <Skeleton className="h-4 w-96 max-w-full" />
                </div>
              </div>
              <div className="flex flex-col lg:flex-row gap-6">
                <div className="flex-1 min-w-0 space-y-5">
                  {jdCard}
                  {[0, 1].map(section)}
                </div>
                <div className="w-full lg:w-72 xl:w-80 flex-shrink-0">{summary}</div>
              </div>
            </>
          ) : (
            <>
              <div className="mb-5">{jdCard}</div>
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                <div className="xl:col-span-2 space-y-5 min-w-0">{[0, 1, 2].map(section)}</div>
                <div>{summary}</div>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
