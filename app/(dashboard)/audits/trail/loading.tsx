import { HeaderSkeleton, Skeleton, TableSkeleton } from '@/components/ui/skeleton';

// Mirrors the Audit Trail page (audits/trail/page.tsx) first paint:
// breadcrumb + plain page header (no actions) + the one card holding the
// toolbar (time range, search, More Filters, icon buttons, record count), the
// 5 issue quick-filter chips and the table. The page has no stat cards.
export default function Loading() {
  return (
    <main className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">
          <Skeleton className="h-3 w-48 mb-4 md:mb-6" />
          <HeaderSkeleton actions={0} breadcrumb={false} />

          <div className="tf-card-soft overflow-hidden">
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
