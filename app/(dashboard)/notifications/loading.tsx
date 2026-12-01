import { HeaderSkeleton, Skeleton } from '@/components/ui/skeleton';

// Neutral-gray skeleton mirroring the Notifications page: breadcrumb + header,
// the All/Unread tabs + category filter, then notification rows (icon circle,
// title + time, message line, category).
export default function Loading() {
  return (
    <main className="tf-page" aria-busy="true" aria-label="Loading notifications">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">
          <HeaderSkeleton actions={1} />

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 mb-5">
            <Skeleton className="h-9 w-full sm:w-36 rounded-lg" />
            <Skeleton className="h-9 w-44 rounded-lg" />
          </div>

          <div className="tf-card-soft overflow-hidden">
            <div className="divide-y divide-gray-100">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="p-3 sm:p-4">
                  <div className="flex gap-2.5 sm:gap-4">
                    <Skeleton className="w-8 h-8 sm:w-10 sm:h-10 rounded-full shrink-0" />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-start justify-between gap-2 sm:gap-4">
                        <Skeleton className="h-4 w-48 max-w-[60%]" />
                        <Skeleton className="h-3 w-16 shrink-0" />
                      </div>
                      <Skeleton className="h-3.5 w-full max-w-xl" />
                      <Skeleton className="h-3 w-20" />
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
