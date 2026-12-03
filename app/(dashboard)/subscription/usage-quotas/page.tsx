'use client';

import { Suspense } from 'react';
import UsageDashboard from '@/components/UsageDashboard';
import Loading from './loading';

export default function UsageQuotasPage() {
  // UsageDashboard reads `?origin=` (useSearchParams) for its breadcrumb.
  return (
    <Suspense fallback={<Loading />}>
      <UsageDashboard />
    </Suspense>
  );
}
