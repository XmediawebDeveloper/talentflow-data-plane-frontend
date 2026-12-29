import { Skeleton } from '@/components/ui/skeleton';

// Neutral-gray skeleton mirroring the Company Profile page in view mode (how it
// opens): breadcrumb, title card (icon, title, description, Edit button), the
// identity block (logo, name, website; completeness bar on the right from lg),
// then the 4 detail cards — Contact / Company details / Headquarters / About —
// one column, two from lg.
export default function Loading() {
  return (
    <main className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">
          <Skeleton className="h-3 w-44 mb-4 md:mb-6" />

          <section className="mb-4 flex items-start justify-between gap-3 tf-card-soft p-4 sm:mb-6 sm:p-6">
            <div className="flex items-start gap-3">
              <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
              <div className="space-y-2">
                <Skeleton className="h-6 w-44" />
                <Skeleton className="h-4 w-72 max-w-full" />
              </div>
            </div>
            <Skeleton className="h-9 w-24 shrink-0 rounded-lg" />
          </section>

          <section className="mb-5 sm:mb-6 sm:rounded-2xl sm:border sm:border-gray-200 sm:p-6 sm:dark:border-slate-700/60">
            <div className="flex flex-col gap-4 sm:gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
              <div className="flex min-w-0 items-center gap-3 sm:gap-5">
                <Skeleton className="h-14 w-14 shrink-0 rounded-2xl sm:h-20 sm:w-20" />
                <div className="space-y-2">
                  <Skeleton className="h-6 w-48" />
                  <Skeleton className="h-4 w-36" />
                </div>
              </div>
              <div className="w-full space-y-2 lg:w-80">
                <div className="flex items-center justify-between">
                  <Skeleton className="h-3.5 w-32" />
                  <Skeleton className="h-5 w-10 rounded" />
                </div>
                <Skeleton className="h-2 w-full rounded-full" />
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="tf-card-soft p-4 sm:p-6">
                <div className="mb-4 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-36" />
                      <Skeleton className="h-3 w-56 max-w-full" />
                    </div>
                  </div>
                  <Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
                </div>
                <div className="space-y-3">
                  {Array.from({ length: 3 }).map((__, r) => (
                    <div key={r} className="flex items-center gap-3">
                      <Skeleton className="h-4 w-4 shrink-0 rounded" />
                      <Skeleton className="h-4 w-48 max-w-full" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
