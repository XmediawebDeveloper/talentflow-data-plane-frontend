import { Skeleton } from '@/components/ui/skeleton';

// Neutral-gray skeleton mirroring the AI Talent Match landing as it is now —
// View by Job under the 4 stat cards — so there is no layout jump when
// AITalentMatchPage takes over:
//   breadcrumb bar · header (icon, title, Run AI Match) · 4 stat cards
//   one card: row 1 search + Location + Industry + More Filters + Sort by + List/Grid,
//             row 2 Select All | All + 3 rating pills | View by toggle … Expand all,
//             then the job cards (tick, JD badge, title, version, history;
//             By / Matched / Scored line; rating stack, details icon, View Candidates).
export default function AITalentMatchSkeleton() {
  return (
    <main className="tf-page" aria-busy="true" aria-label="Loading AI Talent Match">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet min-h-[calc(100dvh-7rem)]">
          <div className="flex items-center gap-3 h-[46px] px-4 mb-4 md:mb-6 rounded-lg border border-gray-200 dark:border-slate-800 bg-gray-50 dark:bg-slate-800/40">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-3 w-3 rounded-sm" />
            <Skeleton className="h-4 w-28" />
          </div>

          <div className="mb-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
              <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <Skeleton className="h-6 w-64 max-w-full" />
                <Skeleton className="h-4 w-80 max-w-full" />
              </div>
              <Skeleton className="h-9 w-full sm:w-36 rounded-lg shrink-0" />
            </div>
          </div>

          {/* Stat cards — 4-up grid (StatsCardGrid): Matched Jobs, All Matches,
              Match Rating (10), (9 – 7) / Below 7. Each StatsCard: icon ·
              label · count · "N candidates" chip under the count, and the
              click arrow in the top-right corner. */}
          <div className="tf-stats-2up grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3 mb-4 sm:mb-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="relative tf-panel px-3.5 py-3.5 sm:px-4 sm:py-4 pr-12">
                <div className="flex items-start gap-2.5">
                  <Skeleton className="h-9 w-9 shrink-0 rounded-xl" />
                  <div className="space-y-2 pt-0.5">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-7 w-12" />
                    <Skeleton className="h-5 w-24 rounded-full" />
                  </div>
                </div>
                <Skeleton className="absolute right-3 top-3 h-7 w-7 rounded-lg" />
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-gray-200 dark:border-slate-700/60 p-4 sm:p-6">
            {/* Row 1: search + Location + Industry + More Filters + Sort by + List/Grid */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 lg:gap-2">
              <Skeleton className="h-9 w-full sm:flex-1 rounded-lg" />
              <div className="flex flex-wrap items-center gap-2">
                <Skeleton className="h-9 w-full sm:w-48 rounded-lg" />
                <Skeleton className="h-9 w-full sm:w-48 rounded-lg" />
                <Skeleton className="h-9 w-36 rounded-lg" />
                <Skeleton className="hidden sm:block h-4 w-12" />
                <Skeleton className="h-9 w-[12rem] rounded-lg" />
                <Skeleton className="h-9 w-[4.5rem] rounded-lg" />
              </div>
            </div>

            {/* Row 2: Select All | All + Rating 10 / 9 – 7 / Below 7 | View by … Expand all */}
            <div className="mt-3 pt-3 mb-4 border-t border-gray-200 dark:border-slate-700/60 flex flex-wrap items-center gap-2">
              <Skeleton className="h-9 w-36 rounded-lg" />
              <span aria-hidden className="hidden sm:block h-6 w-px bg-gray-200 dark:bg-slate-700 mx-1" />
              <Skeleton className="h-9 w-28 rounded-lg" />
              <Skeleton className="h-9 w-36 rounded-lg" />
              <Skeleton className="h-9 w-40 rounded-lg" />
              <Skeleton className="h-9 w-48 rounded-lg" />
              <span aria-hidden className="hidden sm:block h-6 w-px bg-gray-200 dark:bg-slate-700 mx-1" />
              <Skeleton className="h-4 w-14" />
              <Skeleton className="h-9 w-[20rem] max-w-full rounded-lg" />
              <Skeleton className="h-9 w-36 rounded-lg sm:ml-auto" />
            </div>

            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-gray-300 dark:border-slate-700/60 p-4 flex flex-col sm:flex-row items-start gap-3"
                >
                  <div className="flex-1 min-w-0 w-full space-y-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Skeleton className="h-4 w-4 rounded" />
                      <Skeleton className="h-7 w-16 rounded-md" />
                      <Skeleton className="h-6 w-64 max-w-[50vw]" />
                      <Skeleton className="h-7 w-12 rounded-full" />
                      <Skeleton className="h-7 w-7 rounded-lg" />
                    </div>
                    <div className="flex items-center gap-4 flex-wrap">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-4 w-48" />
                      <Skeleton className="h-4 w-28" />
                    </div>
                  </div>
                  <div className="flex items-start justify-end gap-6 w-full sm:w-auto">
                    <div className="flex flex-col gap-1.5">
                      <Skeleton className="h-6 w-32 rounded-md" />
                      <Skeleton className="h-6 w-32 rounded-md" />
                      <Skeleton className="h-6 w-32 rounded-md" />
                    </div>
                    <div className="flex flex-col items-stretch gap-2">
                      <Skeleton className="h-9 w-9 rounded-lg self-end" />
                      <Skeleton className="h-9 w-44 rounded-lg" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
