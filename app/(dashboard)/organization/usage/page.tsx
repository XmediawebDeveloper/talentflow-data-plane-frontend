'use client';

/**
 * Organization Usage Page
 * Role-based rendering:
 * - Tenant Admin / Recruiter: Full unit pool view
 * - Billing Manager: Billing summary (filtered)
 */

import { PageHelp } from '@/components/help/PageHelp';
import { useAuth } from '@/lib/hooks/useAuth';
import TenantUnitPool from '@/components/usage/TenantUnitPool';
import { BarChart3 } from 'lucide-react';
import Loading from './loading';
import PageBreadcrumb from '@/components/PageBreadcrumb';
import { PageHeader } from '@/components/ui/page-header';
import { useScrollRestoration } from '@/lib/hooks/useListViewPersistence';

export default function UsagePage() {
  const { user, isLoading, isBillingManager } = useAuth();

  // Scroll-only persistence: this page just routes to a role-based child; the
  // list filters/pagination live inside those children (see MyConsumptionHistory).
  const rootRef = useScrollRestoration<HTMLElement>('org-usage', !isLoading);

  if (isLoading) {
    return <Loading />;
  }

  if (!user) {
    return (
      <div className="tf-loader-page bg-slate-50">
        <p className="text-gray-500">Please log in to view usage data.</p>
      </div>
    );
  }

  const title = isBillingManager ? 'Billing & Usage' : 'Organization Usage';
  const subtitle = isBillingManager
    ? 'Aggregated billing and usage overview for your organization.'
    : "Monitor and manage your organization's unit consumption in real time.";

  return (
    <main ref={rootRef} className="tf-page">
      <div className="mx-auto w-full max-w-[1400px]">
      {/* gap, not space-y: the children's own mb-0 cancelled space-y's
          margins, so the title touched the breadcrumb and the Unit Pool card. */}
      <div className="tf-page-sheet flex flex-col gap-6">
        <PageBreadcrumb className="mb-0" items={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Usage' }]} />

        <PageHelp id="org-usage" summary="Your organisation's unit balance and who is using units." tips={["Units: RU = Resume Upload, RS = Resume Scoring, AS = Assessment, AIU = AI Interview.", "When a unit type is low or used up, buy an add-on or upgrade from Current Plan."]} guideArticle="subscription-billing" />
        <PageHeader
          className="mb-0"
          icon={<BarChart3 className="h-5 w-5" />}
          title={title}
          description={subtitle}
        />

        <TenantUnitPool compact={false} showHistory={true} />
      </div>
      </div>
    </main>
  );
}
