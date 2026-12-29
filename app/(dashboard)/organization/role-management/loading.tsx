import { HeaderSkeleton, Skeleton } from '@/components/ui/skeleton';

// Route-level fallback for the Roles tab — the panel CONTENT only. The card,
// breadcrumb and organization tabs come from app/(dashboard)/organization/
// layout.tsx and stay on screen while this shows. Header actions = the
// "View access changes in Activity Logs" link (owner) + Create Role. Then the
// same toolbar, filter row and role-card grid as RoleManagement (no stat cards).
export default function Loading() {
  return (
    <div>
      <HeaderSkeleton actions={2} breadcrumb={false} />

      {/* Toolbar: search, "N of M roles used", Compare + Export. */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Skeleton className="h-10 w-full rounded-lg sm:w-72" />
        <Skeleton className="h-3 w-28" />
        <div className="flex items-center gap-2 sm:ml-auto">
          <Skeleton className="h-8 w-24 rounded-lg" />
          <Skeleton className="h-8 w-20 rounded-lg" />
        </div>
      </div>

      {/* Filter row: All / System / Custom / Unused, sort, access legend. */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-7 w-20 rounded-full" />
          ))}
        </div>
        <Skeleton className="h-9 w-32 rounded-lg" />
        <Skeleton className="h-3 w-56 sm:ml-auto" />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:[grid-template-columns:repeat(auto-fill,minmax(330px,1fr))]">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="space-y-3 rounded-xl border border-gray-200 p-4 dark:border-slate-700/70 sm:p-[18px]">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-2">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-4 w-16 rounded-full" />
              </div>
              <Skeleton className="h-8 w-28 rounded-lg" />
            </div>
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-3/4" />
            <Skeleton className="h-6 w-full rounded-md" />
            <div className="flex items-center gap-2"><Skeleton className="h-6 w-6 rounded-full" /><Skeleton className="h-3.5 w-16" /></div>
          </div>
        ))}
      </div>
    </div>
  );
}
