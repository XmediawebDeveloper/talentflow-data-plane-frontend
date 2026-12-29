import { Skeleton } from '@/components/ui/skeleton';

// Neutral-gray skeleton mirroring the Jobs landing, shown until its first data
// is in (as Resume Scoring / AI Talent Match), so the page appears in one step:
//   breadcrumb bar · header (icon, title, Config, Create New Job) · 4 stat cards
//   one card: row 1 search + More Filters + Sort by + order,
//             row 2 the 5 status pills | All / AI Generated / Manual,
//   then the job cards (JD badge, title, version, status; details line;
//   dates line; View Versions + row actions).
export default function JobsListingSkeleton() {
  return (
    <main className="tf-page" aria-busy="true" aria-label="Loading Jobs">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet min-h-[calc(100dvh-7rem)]">
          <div className="flex items-center gap-3 h-[46px] px-4 mb-4 md:mb-6 rounded-lg border border-gray-200 dark:border-slate-800 bg-gray-50 dark:bg-slate-800/40">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-3 w-3 rounded-sm" />
            <Skeleton className="h-4 w-12" />
          </div>

          <div className="mb-5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-5">
              <Skeleton className="hidden sm:block h-9 w-9 rounded-lg shrink-0" />
              <div className="flex-1 min-w-0 space-y-2">
                <Skeleton className="h-6 w-24" />
                <Skeleton className="h-4 w-72 max-w-full" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-9 w-24 rounded-lg shrink-0" />
                <Skeleton className="h-9 flex-1 sm:w-40 rounded-lg shrink-0" />
              </div>
            </div>
          </div>

          {/* Stat cards: Total Jobs, Published, Drafts, Archived. Each: icon ·
              label · count · "N versions" chip, click arrow top-right. */}
          <div className="tf-stats-2up grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3 mb-4 sm:mb-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="relative tf-panel px-3.5 py-3.5 sm:px-4 sm:py-4 pr-12">
                <div className="flex items-start gap-2.5">
                  <Skeleton className="h-9 w-9 shrink-0 rounded-xl" />
                  <div className="space-y-2 pt-0.5">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-7 w-12" />
                    <Skeleton className="h-5 w-20 rounded-full" />
                  </div>
                </div>
                <Skeleton className="absolute right-3 top-3 h-7 w-7 rounded-lg" />
              </div>
            ))}
          </div>

          <div className="rounded-lg border border-gray-200 dark:border-slate-700/60 p-4 sm:p-5 mb-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 lg:gap-2">
              <Skeleton className="h-9 w-full sm:flex-1 rounded-lg" />
              <div className="flex flex-wrap items-center gap-2">
                <Skeleton className="h-9 w-36 rounded-lg" />
                <Skeleton className="hidden sm:block h-4 w-12" />
                <Skeleton className="h-9 w-40 rounded-lg" />
                <Skeleton className="h-9 w-9 rounded-lg" />
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-gray-200 dark:border-slate-700/60 flex flex-wrap items-center gap-2">
              <Skeleton className="h-9 w-28 rounded-lg" />
              <Skeleton className="h-9 w-32 rounded-lg" />
              <Skeleton className="h-9 w-24 rounded-lg" />
              <Skeleton className="h-9 w-28 rounded-lg" />
              <Skeleton className="h-9 w-28 rounded-lg" />
              <span aria-hidden className="hidden sm:block h-6 w-px bg-gray-200 dark:bg-slate-700 mx-1" />
              <Skeleton className="h-9 w-[24rem] max-w-full rounded-lg" />
            </div>
          </div>

          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="rounded-xl border border-gray-200 dark:border-slate-700/60 p-4 flex flex-col sm:flex-row items-start gap-3"
              >
                <div className="flex-1 min-w-0 w-full space-y-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Skeleton className="h-6 w-16 rounded-md" />
                    <Skeleton className="h-5 w-56 max-w-[50vw]" />
                    <Skeleton className="h-6 w-10 rounded-full" />
                    <Skeleton className="h-6 w-20 rounded-full" />
                  </div>
                  <div className="flex items-center gap-4 flex-wrap">
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-4 w-20" />
                  </div>
                  <Skeleton className="h-4 w-96 max-w-full" />
                </div>
                <div className="flex items-center justify-end gap-2 w-full sm:w-auto sm:self-end">
                  <Skeleton className="h-8 w-28 rounded-lg" />
                  <Skeleton className="h-8 w-8 rounded-lg" />
                  <Skeleton className="h-8 w-8 rounded-lg" />
                  <Skeleton className="h-8 w-8 rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
