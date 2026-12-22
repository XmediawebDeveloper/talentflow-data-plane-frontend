import { HeaderSkeleton, Skeleton, TableSkeleton } from '@/components/ui/skeleton';

// Route-level fallback for the Users tab — the panel CONTENT only. The card,
// breadcrumb and organization tabs come from app/(dashboard)/organization/
// layout.tsx and stay on screen while this shows.
export default function Loading() {
  return (
    <div>
      <HeaderSkeleton actions={1} breadcrumb={false} />

      {/* "How User Management works" bar (closed by default). */}
      <Skeleton className="mb-4 h-12 w-full rounded-xl" />

      <div className="mb-4 sm:mb-5 tf-panel p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-28 rounded-full" />
            ))}
          </div>
          <Skeleton className="h-4 w-64" />
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-gray-100 pt-3 dark:border-slate-700/60">
          {/* Search with the role / role type / last active filters on its right. */}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 md:flex-nowrap">
            <Skeleton className="h-9 min-w-0 flex-1 rounded-lg max-md:basis-full md:min-w-40 md:max-w-md" />
            <Skeleton className="h-9 w-36 shrink-0 rounded-lg sm:w-40" />
            <Skeleton className="h-9 w-36 shrink-0 rounded-lg" />
            <Skeleton className="h-9 w-40 shrink-0 rounded-lg" />
          </div>
          <Skeleton className="h-6 w-16 shrink-0 rounded-lg" />
        </div>
      </div>

      <TableSkeleton toolbar={false} columns={6} rows={8} />
    </div>
  );
}
