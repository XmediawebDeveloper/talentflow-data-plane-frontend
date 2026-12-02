import { HeaderSkeleton } from '@/components/ui/skeleton';
import { PerformanceReportSkeleton } from '@/components/Analytics';

// Route-level skeleton: breadcrumb + header (range select, Export), then the
// same report skeleton the page shows while it fetches.
export default function Loading() {
  return (
    <main className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="tf-page-sheet">
          <HeaderSkeleton actions={2} className="mb-4" />
          <PerformanceReportSkeleton />
        </div>
      </div>
    </main>
  );
}
