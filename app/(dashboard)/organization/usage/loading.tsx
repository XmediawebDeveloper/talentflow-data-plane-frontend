import { HeaderSkeleton, Skeleton } from '@/components/ui/skeleton';

// Neutral-gray skeleton mirroring the Usage page: breadcrumb, header (no
// actions), then the one Unit Pool card — header row (title + Export/Refresh)
// and the 3 unit tiles (RS / AS / AIU), as in TenantUnitPool's own loader.
export default function Loading() {
  return (
    <main className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet flex flex-col gap-6">
          <Skeleton className="h-3 w-44" />
          <HeaderSkeleton actions={0} breadcrumb={false} className="mb-0" />

          <div className="tf-card-soft">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div className="space-y-2">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-4 w-64" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-8 w-20 rounded-lg" />
                <Skeleton className="w-8 h-8 rounded-lg" />
              </div>
            </div>
            <div className="tf-grid-3 p-6">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="p-4 rounded-lg border border-gray-200 bg-gray-50">
                  <div className="flex items-center gap-2">
                    <Skeleton className="w-9 h-9 rounded-lg" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-24" />
                      <Skeleton className="h-3 w-8" />
                    </div>
                  </div>
                  <div className="mt-4">
                    <div className="flex items-baseline justify-between">
                      <Skeleton className="h-7 w-16" />
                      <Skeleton className="h-4 w-20" />
                    </div>
                    <Skeleton className="mt-2 h-2 w-full rounded-full" />
                    <div className="mt-3 flex items-center justify-between">
                      <Skeleton className="h-3 w-16" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                  <Skeleton className="mt-4 h-9 w-full rounded-lg" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
