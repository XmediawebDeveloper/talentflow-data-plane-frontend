import { Skeleton, TableSkeleton } from '@/components/ui/skeleton';

// Mirrors the Activity/Audit Logs page (audits/activity/page.tsx) first paint:
// breadcrumb + the grey header card (icon, title, description; the Audit Log /
// Activity Log switch on the right) + the default "Audit Log" tab, which embeds
// the Audit Trail card (toolbar, quick-filter chips, table).
export default function Loading() {
  return (
    <main className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">
          <Skeleton className="h-3 w-48 mb-4 md:mb-6" />

          <div className="mb-5 flex flex-col gap-4 rounded-xl border border-gray-100 dark:border-slate-700/60 bg-gray-50 dark:bg-slate-800/50 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
              <div className="space-y-2">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-4 w-72 max-w-full" />
              </div>
            </div>
            <Skeleton className="h-10 w-full rounded-xl sm:w-[22rem]" />
          </div>

          <div className="mb-5 tf-card-soft overflow-hidden">
            <div className="px-3 sm:px-4 md:px-5 py-3 sm:py-4 border-b border-gray-100 dark:border-slate-700/60 bg-gray-50/50 dark:bg-slate-800/50">
              <div className="flex flex-wrap items-center gap-2">
                <Skeleton className="h-9 w-36 rounded-lg" />
                <Skeleton className="h-9 min-w-48 flex-1 rounded-lg" />
                <Skeleton className="h-9 w-28 rounded-lg" />
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-9 w-9 rounded-lg" />
                ))}
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-7 w-28 rounded-full" />
                ))}
              </div>
            </div>
            <TableSkeleton toolbar={false} columns={6} rows={6} className="rounded-none border-0 shadow-none" />
          </div>
        </div>
      </div>
    </main>
  );
}
