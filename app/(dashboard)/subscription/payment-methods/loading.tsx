import { Skeleton } from '@/components/ui/skeleton';

// Neutral-gray skeleton mirroring the Payment Methods page: title + add button,
// then the 3-column grid of card faces with an action row under each.
export default function Loading() {
  return (
    <main className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <Skeleton className="h-6 w-44" />
              <Skeleton className="h-3.5 w-72 max-w-full" />
            </div>
            <Skeleton className="h-9 w-full rounded-lg sm:w-48" />
          </div>

          {/* Same grid as the page: credit-card-shaped faces with an action row under each. */}
          <div className="tf-grid-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex flex-col gap-3">
                <Skeleton className="aspect-[1.586/1] w-full rounded-2xl" />
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-4 w-32" />
                  <div className="flex items-center gap-2">
                    <Skeleton className="h-9 w-28 rounded-xl" />
                    <Skeleton className="h-9 w-9 rounded-xl" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
