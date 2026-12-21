import { Skeleton } from '@/components/ui/skeleton';

// Neutral-gray skeleton mirroring the Recruiter Settings (general-settings) page:
// breadcrumb + hero banner + two-column layout (left sidebar with the 3 shown
// items, right My Profile panel: header card + field sections) inside the
// max-w-[1400px] white card shell.
export default function Loading() {
  return (
    <main className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">
          <div className="mb-4 md:mb-6 flex items-center gap-2">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-3" />
            <Skeleton className="h-3 w-28" />
          </div>

          <section className="relative mb-4 sm:mb-6 overflow-hidden tf-card-soft p-4 sm:p-6">
            <div className="flex items-start gap-3">
              <Skeleton className="h-9 w-9 shrink-0 rounded-lg" />
              <div className="space-y-2">
                <Skeleton className="h-5 w-40 rounded-full" />
                <Skeleton className="h-8 w-64" />
                <Skeleton className="h-4 w-full max-w-2xl" />
              </div>
            </div>
          </section>

          <div className="flex flex-col lg:flex-row gap-4 sm:gap-6">
            <div className="w-full lg:w-64 flex-shrink-0">
              <div className="tf-card-soft p-2">
                <nav className="flex lg:flex-col gap-1">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="w-full flex items-center gap-3 px-4 py-2">
                      <Skeleton className="w-5 h-5 rounded" />
                      <Skeleton className="h-4 w-28" />
                    </div>
                  ))}
                </nav>
              </div>
            </div>

            <div className="flex-1">
              <div className="tf-card-soft p-4 sm:p-5">
                {/* Same shape as My Profile: header card, then grouped field sections. */}
                <div className="mb-4 sm:mb-6 tf-card-soft overflow-hidden">
                  <div className="h-16 sm:h-20 bg-brand-blue/5" />
                  <div className="-mt-10 sm:-mt-12 px-4 sm:px-6 pb-4 sm:pb-5 flex flex-col items-center gap-4 sm:flex-row sm:items-end">
                    <Skeleton className="h-24 w-24 shrink-0 rounded-full ring-4 ring-white dark:ring-[var(--surface)]" />
                    <div className="flex w-full flex-1 flex-col items-center gap-2 sm:items-start sm:pb-1">
                      <Skeleton className="h-3 w-20" />
                      <Skeleton className="h-6 w-44" />
                      <Skeleton className="h-4 w-56 max-w-full" />
                    </div>
                    <Skeleton className="h-8 w-32 rounded-lg sm:mb-1" />
                  </div>
                </div>
                <div className="divide-y divide-gray-200 dark:divide-slate-700">
                  {Array.from({ length: 3 }).map((_, section) => (
                    <div key={section} className="py-5 first:pt-0 last:pb-0 sm:py-6">
                      <div className="mb-4 flex items-start gap-2.5">
                        <Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
                        <div className="space-y-1.5">
                          <Skeleton className="h-4 w-28" />
                          <Skeleton className="h-3 w-56 max-w-full" />
                        </div>
                      </div>
                      <div className="tf-grid-2">
                        {Array.from({ length: section === 2 ? 1 : 2 }).map((_, i) => (
                          <div key={i} className="space-y-2">
                            <Skeleton className="h-3.5 w-24" />
                            <Skeleton className="h-9 w-full rounded-lg" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-6 sm:mt-8 pt-4 sm:pt-6 border-t border-gray-200 dark:border-slate-700 flex justify-end">
                  <Skeleton className="h-9 w-32 rounded-lg" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
