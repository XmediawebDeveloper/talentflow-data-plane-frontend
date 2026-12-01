'use client';

import { useRef } from 'react';
import { usePlanFeature } from '@/lib/hooks/usePlanFeature';
import { PlanFeatureKey, PLAN_FEATURE_METADATA, PLAN_LOCKED_MESSAGE } from '@/lib/types/planFeatures';
import FeatureNotAvailablePage from './FeatureNotAvailablePage';
import { Lock, ArrowRight } from 'lucide-react';
import { Skeleton, PageSkeleton } from '@/components/ui/skeleton';
import Link from 'next/link';
import { useBillingHref } from '@/lib/navigation/billingOrigin';

interface FeatureGateProps {
  feature: PlanFeatureKey;
  children: React.ReactNode;
  fallback?: React.ReactNode;
  mode?: 'page' | 'section' | 'hidden';
}

export default function FeatureGate({
  feature,
  children,
  fallback,
  mode = 'page',
}: FeatureGateProps) {
  const { available, loading } = usePlanFeature(feature);
  const billingHref = useBillingHref();

  // Persist last resolved availability across background refreshes.
  // When quota data reloads (loading briefly flips true), we keep the
  // last-known value so children are NOT unmounted — preventing the
  // ResumeScoringPage remount / re-scoring bug.
  const resolvedRef = useRef<boolean | null>(null);
  if (!loading) {
    resolvedRef.current = available;
  }
  const effectiveAvailable = resolvedRef.current;

  // Only show a skeleton on the very first load (before availability is ever known)
  if (effectiveAvailable === null) {
    if (mode === 'hidden') return null;
    // A page-mode gate stands in for the whole route, so it draws a generic
    // page (header, stats, toolbar, table). A section-mode gate is one block
    // inside a page that has already rendered, so it keeps an in-place box of
    // text lines.
    if (mode === 'section') {
      return (
        <div className="p-6 space-y-3" aria-busy="true" aria-label="Loading">
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-3.5 w-full" />
          <Skeleton className="h-3.5 w-5/6" />
          <Skeleton className="h-3.5 w-2/3" />
        </div>
      );
    }
    return (
      <div aria-busy="true" aria-label="Loading">
        <PageSkeleton />
      </div>
    );
  }

  if (effectiveAvailable) {
    return <>{children}</>;
  }

  // Feature not available — render fallback based on mode
  if (fallback) {
    return <>{fallback}</>;
  }

  if (mode === 'hidden') {
    return null;
  }

  if (mode === 'section') {
    const meta = PLAN_FEATURE_METADATA[feature];
    return (
      <div className="border border-gray-200 rounded-xl p-6 bg-gray-50" title={PLAN_LOCKED_MESSAGE}>
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
            <Lock className="w-5 h-5 text-gray-500" />
          </div>
          <div className="flex-1">
            <h3 className="tf-row-name mb-1">
              {meta.name} — Not Available
            </h3>
            <p className="tf-body-muted mb-3">
              Your plan does not include {meta.name}. {meta.description}.
            </p>
            <Link
              href={billingHref('/subscription/current-plan')}
              className="inline-flex items-center gap-1.5 text-sm text-gray-700 hover:text-gray-900 font-medium transition-colors"
            >
              Upgrade Plan
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // mode === 'page' (default)
  return <FeatureNotAvailablePage feature={feature} />;
}
