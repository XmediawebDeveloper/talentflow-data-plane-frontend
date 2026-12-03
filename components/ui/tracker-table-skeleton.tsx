import { Skeleton } from '@/components/ui/skeleton';
import { DESKTOP_TABLE_ONLY } from '@/components/ui/mobile-record-card';

/**
 * Loading state of the Track popups' invitation list: record cards below `lg`,
 * table rows from `lg` (the real list's split), or the card grid when the list
 * is in grid mode. Fills the list area like TRACKER_DIALOG_PLACEHOLDER_CLASS,
 * so the swap to the real list happens inside a box that does not change size.
 */
export function TrackerTableSkeleton({ grid = false }: { grid?: boolean }) {
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden" aria-busy="true" aria-label="Loading invitations">
      {grid ? (
        <div className="tf-grid-4 p-4 content-start">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="tf-record-card space-y-3">
              <div className="flex items-center gap-2">
                <Skeleton className="h-6 w-16 rounded" />
                <Skeleton className="h-4 flex-1" />
              </div>
              <Skeleton className="h-3 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
              <Skeleton className="h-3 w-2/3" />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="tf-record-list lg:hidden">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="tf-record-card space-y-2.5">
                <div className="flex items-center gap-2">
                  <Skeleton className="h-6 w-16 shrink-0 rounded" />
                  <Skeleton className="h-4 flex-1" />
                  <Skeleton className="h-5 w-20 shrink-0 rounded-full" />
                </div>
                <Skeleton className="h-3 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            ))}
          </div>
          <div className={`${DESKTOP_TABLE_ONLY} rounded-lg border border-gray-200 dark:border-slate-700 overflow-hidden`}>
            <div className="flex items-center gap-6 border-b border-gray-200 dark:border-slate-700 px-4 py-3">
              {['w-12', 'w-28', 'w-24', 'w-16', 'w-20', 'w-20', 'w-16'].map((w, i) => (
                <Skeleton key={i} className={`h-3.5 ${w}`} />
              ))}
            </div>
            <div className="divide-y divide-gray-100 dark:divide-slate-700/60">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-6 px-4 py-3.5">
                  <Skeleton className="h-6 w-12 rounded" />
                  <div className="w-28 space-y-1.5">
                    <Skeleton className="h-3.5 w-full" />
                    <Skeleton className="h-3 w-3/4" />
                  </div>
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-5 w-16 rounded-full" />
                  <Skeleton className="h-3.5 w-20" />
                  <Skeleton className="h-3.5 w-20" />
                  <Skeleton className="ml-auto h-7 w-16 rounded-lg" />
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
