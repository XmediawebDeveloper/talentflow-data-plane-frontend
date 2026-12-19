'use client';

import { useModuleQuota } from '@/contexts/QuotaContext';
import { UNITS_BADGE_AS_BUTTON, UnitsBadge, UnitsNotice, unitState } from './units';

/**
 * A module's units on its configure / Select Job page — the same badge and the
 * same running-low / none-left notices its list page shows, read from the
 * shared quota (QuotaContext), so the count never differs between the two.
 *
 *   actions={<><ModuleUnitsBadge code="AS" module="Assessment" /> …</>}
 *   <ModuleUnitsNotices code="AS" module="Assessment" paused="Creating and sending assessments" />
 */
type ModuleCode = 'AS' | 'AIU' | 'RS';

/** The header badge ("1,234 left"); nothing when the plan has no such quota. */
export function ModuleUnitsBadge({ code, module, className = '' }: { code: ModuleCode; module: string; className?: string }) {
  const q = useModuleQuota(code);
  // No quota for this module on the plan (or not loaded yet): no badge, as on the list pages.
  if (!q.isUnlimited && (q.availableUnits === null || q.totalUnits <= 0)) return null;
  return (
    <UnitsBadge
      module={module}
      available={q.availableUnits}
      total={q.totalUnits}
      unlimited={q.isUnlimited}
      className={`${UNITS_BADGE_AS_BUTTON} ${className}`}
    />
  );
}

/** Under the header: a reminder at 90%+ used, a warning at none left. */
export function ModuleUnitsNotices({ code, module, paused, className = 'mb-4' }: {
  code: ModuleCode;
  module: string;
  /** What stops when none are left, e.g. "Scoring resumes". */
  paused: string;
  className?: string;
}) {
  const q = useModuleQuota(code);
  if (!q.isActivePlan || q.isUnlimited || q.availableUnits === null || q.totalUnits <= 0) return null;
  const state = unitState(q.availableUnits, q.totalUnits);
  if (state === 'low') {
    return <UnitsNotice kind="low" module={module} available={q.availableUnits} total={q.totalUnits} className={className} />;
  }
  if (state === 'out') {
    return <UnitsNotice kind="out" module={module} paused={paused} className={className} />;
  }
  return null;
}
