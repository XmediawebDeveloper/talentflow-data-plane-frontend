import { HeaderSkeleton, Skeleton, TableSkeleton } from '@/components/ui/skeleton';

// Route-level fallback for the Usage History tab — the panel CONTENT only. The
// card, breadcrumb and organization tabs come from app/(dashboard)/organization/
// layout.tsx and stay on screen while this shows.
export default function Loading() {
  return (
    <div className="space-y-6">
      <HeaderSkeleton actions={2} breadcrumb={false} className="mb-0" />

      {/* "How Usage History works" bar (closed by default). */}
      <Skeleton className="h-12 w-full rounded-xl" />

      {/* Same columns as the real stat cards: 1 / sm 2 / lg 3 / xl 5. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="tf-panel p-4">
            <div className="mb-3 flex items-start justify-between">
              <Skeleton className="h-8 w-8 rounded-lg" />
              <Skeleton className="h-5 w-9 rounded-full" />
            </div>
            <Skeleton className="mb-2 h-4 w-24" />
            <div className="mb-2.5 grid grid-cols-3 gap-1.5">
              {Array.from({ length: 3 }).map((_, c) => (
                <div key={c} className="space-y-1">
                  <Skeleton className="h-2.5 w-10" />
                  <Skeleton className="h-4 w-8" />
                </div>
              ))}
            </div>
            <Skeleton className="h-1.5 w-full rounded-full" />
          </div>
        ))}
      </div>

      <div className="overflow-hidden tf-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-4 py-3 dark:border-slate-700">
          <div className="flex flex-wrap gap-3">
            <Skeleton className="h-9 w-40 rounded-lg" />
            <Skeleton className="h-9 w-72 rounded-lg" />
          </div>
          <Skeleton className="h-9 w-56 rounded-lg" />
        </div>
        <TableSkeleton toolbar={false} columns={8} rows={8} className="rounded-none border-0 shadow-none" />
      </div>
    </div>
  );
}
