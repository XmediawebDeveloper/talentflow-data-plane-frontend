import { Skeleton } from '@/components/ui/skeleton';

// Neutral-gray skeleton for the Add-on Purchases page: header, the collapsed
// "How this page works" bar, and the 6-column purchases table (Invoice, Date,
// Description, Amount, Activation, Action). The page has no stat cards.
export default function Loading() {
  return (
    <main className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <Skeleton className="h-6 w-44" />
              <Skeleton className="h-3.5 w-80" />
            </div>
            <div className="flex gap-2">
              <Skeleton className="h-10 w-28 rounded-xl" />
              <Skeleton className="h-10 w-24 rounded-xl" />
            </div>
          </div>

          {/* "How this page works" bar (collapsed by default). */}
          <Skeleton className="mb-5 h-12 w-full rounded-xl" />

          <div className="tf-panel overflow-hidden">
            <div className="overflow-x-auto">
              <div className="min-w-[800px]">
                <div className="grid grid-cols-[160px_110px_minmax(180px,1fr)_110px_130px_150px] gap-4 border-b border-gray-100 px-5 py-4">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-3 w-12" />
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="ml-auto h-3 w-16" />
                  <Skeleton className="mx-auto h-3 w-14" />
                  <Skeleton className="ml-auto h-3 w-16" />
                </div>
                <div>
                  {Array.from({ length: 6 }).map((_, r) => (
                    <div key={r} className="grid grid-cols-[160px_110px_minmax(180px,1fr)_110px_130px_150px] items-center gap-4 px-5 py-5 even:bg-gray-50/60 dark:even:bg-gray-800/60">
                      <div className="flex items-center gap-2.5">
                        <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
                        <Skeleton className="h-4 w-24" />
                      </div>
                      <Skeleton className="h-4 w-20" />
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="ml-auto h-4 w-16" />
                      <Skeleton className="mx-auto h-6 w-20 rounded-full" />
                      <div className="ml-auto flex items-center gap-1.5">
                        <Skeleton className="h-7 w-14 rounded-md" />
                        <Skeleton className="h-7 w-7 rounded-md" />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
