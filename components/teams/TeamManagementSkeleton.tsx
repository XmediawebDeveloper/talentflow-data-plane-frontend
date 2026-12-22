import { Skeleton } from '@/components/ui/skeleton';
import TeamStatsCards from './TeamStatsCards';
import { TeamCardSkeleton } from './TeamCard';

const EMPTY_TEAM_STATS = {
  total_teams: 0,
  total_members: 0,
  avg_members_per_team: 0,
};

/**
 * Loading state for /organization/team-management — the tab panel's CONTENT
 * only (header, How Teams work bar, stats, toolbar, cards). The card, breadcrumb and organization tabs are
 * drawn by app/(dashboard)/organization/layout.tsx and stay on screen while
 * this shows. Used by both the route's loading.tsx and the page's own
 * `isLoading` branch so they never differ.
 */
export default function TeamManagementSkeleton() {
  return (
    <div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <Skeleton className="h-10 w-10 shrink-0 rounded-xl" />
          <div className="space-y-2 pt-0.5">
            <Skeleton className="h-6 w-52" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
        </div>
        <Skeleton className="h-9 w-32 rounded-lg" />
      </div>
      {/* "How Teams work" bar (closed by default). */}
      <Skeleton className="mb-5 h-12 w-full rounded-xl" />
      <TeamStatsCards stats={EMPTY_TEAM_STATS} isLoading />
      {/* List toolbar: search, filters/sort, count, export, grid/list toggle. */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Skeleton className="h-9 min-w-48 flex-1 rounded-lg" />
        <Skeleton className="h-9 w-28 rounded-lg" />
        <Skeleton className="h-9 w-32 rounded-lg" />
        <Skeleton className="h-6 w-16 rounded-full" />
        <Skeleton className="h-9 w-9 rounded-lg" />
        <Skeleton className="h-9 w-20 rounded-lg" />
      </div>
      <div className="tf-grid-3">
        {[1, 2, 3, 4, 5, 6].map((index) => (
          <TeamCardSkeleton key={index} />
        ))}
      </div>
    </div>
  );
}
