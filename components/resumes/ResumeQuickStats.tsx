'use client';

/**
 * The Resume Database stats strip: a row of count chips under the page title
 * (Last 7 days · Scored · Not scored · Archived). Each chip is a shortcut:
 * clicking it applies the matching filter (or opens the Archived folder), and
 * clicking a lit chip takes it off again.
 *
 * The numbers describe the whole library for the tab (like the header badge),
 * not the filtered view, and come from GET /resumes/stats?include_quick=true,
 * which builds each one from the same filter as the list, so a chip's number
 * equals the rows its click shows.
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Archive, CalendarClock, CircleDashed, Target } from 'lucide-react';
import { Skeleton } from '@/components/ui/skeleton';
import {
  resumeService,
  RESUMES_CHANGED_EVENT,
  type ResumeQuickCounts,
} from '@/lib/services/resumeService';

/** The filter keys this strip reads and writes (both views store them the same way). */
export interface QuickStatsFilters {
  uploadDateRange?: { start?: string | null; end?: string | null } | null;
  scored?: string | null;
  [key: string]: unknown;
}

interface ResumeQuickStatsProps {
  source: 'my-resumes' | 'internal-db';
  filters: QuickStatsFilters;
  onFiltersChange: (next: QuickStatsFilters) => void;
  /** My Resumes only: opens (or, when lit, leaves) the Archived Resumes folder. */
  onToggleArchived?: () => void;
  archivedActive?: boolean;
  className?: string;
}

/** The strip's placeholder, sized to the chips so the page below doesn't move. */
export function ResumeQuickStatsSkeleton({ count, className = '' }: { count: number; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center gap-2 max-sm:justify-center ${className}`} aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => (
        <Skeleton key={i} className="h-7 w-29.5 rounded-full max-sm:w-24" />
      ))}
    </div>
  );
}

export default function ResumeQuickStats({
  source,
  filters,
  onFiltersChange,
  onToggleArchived,
  archivedActive = false,
  className = '',
}: ResumeQuickStatsProps) {
  const [quick, setQuick] = useState<ResumeQuickCounts | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback((reuseRecent: boolean) => {
    resumeService
      .stats({ source, include_folders: false, include_quick: true }, { reuseRecent })
      .then((s) => {
        setQuick(s.quick ?? null);
        setTotal(typeof s.all_total === 'number' ? s.all_total : null);
        setFailed(!s.quick);
      })
      .catch(() => setFailed(true));
  }, [source]);

  useEffect(() => {
    load(true);
    // Uploads, deletes, archives and scoring runs announce themselves here.
    const refresh = () => load(false);
    window.addEventListener(RESUMES_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(RESUMES_CHANGED_EVENT, refresh);
  }, [load]);

  // Nothing to count (or no access): no strip, rather than a row of zeros.
  if (failed || total === 0) return null;

  if (!quick || total === null) {
    return <ResumeQuickStatsSkeleton count={onToggleArchived ? 4 : 3} className={className} />;
  }

  const range = filters.uploadDateRange;
  const recentActive = !!range && range.start === quick.recent_from && !range.end;
  const scoredActive = filters.scored === 'scored';
  const notScoredActive = filters.scored === 'not_scored';

  const chips: { key: string; label: string; count: number; icon: ReactNode; active: boolean; title: string; onClick: () => void }[] = [
    {
      key: 'recent',
      label: 'Last 7 days',
      count: quick.recent,
      icon: <CalendarClock className="h-3.5 w-3.5" />,
      active: recentActive,
      title: 'Resumes uploaded in the last 7 days',
      onClick: () => onFiltersChange({
        ...filters,
        uploadDateRange: recentActive ? null : { start: quick.recent_from },
      }),
    },
    {
      key: 'scored',
      label: 'Scored',
      count: quick.scored,
      icon: <Target className="h-3.5 w-3.5" />,
      active: scoredActive,
      title: 'Resumes scored against at least one job',
      onClick: () => onFiltersChange({ ...filters, scored: scoredActive ? null : 'scored' }),
    },
    {
      key: 'not_scored',
      label: 'Not scored',
      count: Math.max(0, total - quick.scored),
      icon: <CircleDashed className="h-3.5 w-3.5" />,
      active: notScoredActive,
      title: 'Resumes not yet scored against any job',
      onClick: () => onFiltersChange({ ...filters, scored: notScoredActive ? null : 'not_scored' }),
    },
  ];
  if (onToggleArchived) {
    chips.push({
      key: 'archived',
      label: 'Archived',
      count: quick.archived,
      icon: <Archive className="h-3.5 w-3.5" />,
      active: archivedActive,
      title: archivedActive ? 'Back to All Resumes' : 'Open the Archived Resumes folder',
      onClick: onToggleArchived,
    });
  }

  return (
    <div
      className={`flex flex-wrap items-center gap-2 max-sm:justify-center ${className}`}
      role="group"
      aria-label="Resume quick filters"
    >
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          onClick={c.onClick}
          aria-pressed={c.active}
          title={c.active && c.key !== 'archived' ? `${c.title} — click to remove this filter` : c.title}
          className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs ring-1 transition-colors motion-reduce:transition-none ${
            c.active
              ? 'bg-brand-blue text-white ring-brand-blue shadow-sm shadow-brand-blue/20'
              : 'bg-white text-gray-700 ring-gray-200 hover:text-brand-blue hover:ring-brand-blue/40 hover:bg-brand-blue/5'
          }`}
        >
          <span aria-hidden="true" className={c.active ? 'text-white' : 'text-gray-500'}>{c.icon}</span>
          <span>{c.label}</span>
          <span className="font-semibold tabular-nums">{c.count.toLocaleString()}</span>
        </button>
      ))}
    </div>
  );
}
