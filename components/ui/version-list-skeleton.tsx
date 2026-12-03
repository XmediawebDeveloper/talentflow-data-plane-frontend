import { Skeleton } from "./skeleton";
import { cn } from "./utils";

/**
 * Loading rows for a version dropdown menu: each row mirrors a version menu
 * item (version label + status pill on the first line, date under it), so the
 * menu keeps its size when the real list arrives.
 */
function VersionMenuSkeleton({ rows = 3, label = "Loading versions", className }: { rows?: number; label?: string; className?: string }) {
  return (
    <div aria-busy="true" aria-label={label} className={className}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-3 py-2">
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-4 w-10" />
            <Skeleton className="h-4 w-16 rounded-full" />
          </div>
          <Skeleton className={cn("mt-1 h-3", i % 2 ? "w-28" : "w-36")} />
        </div>
      ))}
    </div>
  );
}

/**
 * Loading state for the Version History dialogs (assessment / AI interview):
 * the fixed-height versions table from `lg`, record cards below it, and the
 * "Version Wise Results" panel (beside the table from `xl`) — the loaded view's grid.
 * `tableClassName` carries the table box's height; `headerClassName` its header's.
 */
function VersionHistorySkeleton({
  tableClassName,
  headerClassName,
  label = "Loading versions",
}: {
  tableClassName: string;
  headerClassName: string;
  label?: string;
}) {
  return (
    <div aria-busy="true" aria-label={label} className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_360px] gap-4 items-stretch">
      <div className="min-w-0">
        <div className={cn("hidden lg:block rounded-xl border border-gray-100 dark:border-slate-700/60 overflow-hidden", tableClassName)}>
          <div className={cn("flex items-center gap-6 px-4 border-b border-gray-200 dark:border-slate-700", headerClassName)}>
            {["w-14", "w-20", "w-20", "w-14", "w-16", "w-14", "w-14", "w-12"].map((w, i) => (
              <Skeleton key={i} className={cn("h-3", w)} />
            ))}
          </div>
          <div className="divide-y divide-gray-100 dark:divide-slate-800">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-[53px] flex items-center gap-6 px-4">
                <Skeleton className="h-5 w-9 shrink-0" />
                <div className="w-20 shrink-0 space-y-1">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-2.5 w-12" />
                </div>
                <div className="flex items-center gap-2 w-28 shrink-0">
                  <Skeleton className="h-6 w-6 shrink-0 rounded-full" />
                  <Skeleton className="h-3 flex-1" />
                </div>
                <div className="flex-1 flex items-center justify-around gap-4">
                  {Array.from({ length: 4 }).map((__, c) => (
                    <Skeleton key={c} className="h-3 w-6" />
                  ))}
                </div>
                <Skeleton className="h-6 w-20 shrink-0 rounded-full" />
                <Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
              </div>
            ))}
          </div>
        </div>
        <div className="tf-record-list lg:hidden">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="tf-record-card space-y-3">
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-9" />
                <Skeleton className="h-6 w-20 rounded-full" />
                <Skeleton className="ml-auto h-8 w-8 rounded-lg" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="h-6 w-6 shrink-0 rounded-full" />
                <Skeleton className="h-4 w-32" />
              </div>
              <Skeleton className="h-3 w-48 max-w-full" />
              <div className="flex gap-2">
                <Skeleton className="h-6 w-20 rounded-full" />
                <Skeleton className="h-6 w-24 rounded-full" />
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex rounded-xl border border-gray-100 dark:border-slate-700/60 p-4 flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-4 w-36" />
          </div>
          <Skeleton className="h-7 w-24 rounded-lg" />
        </div>
        <div className="flex-1 flex items-center justify-center py-4">
          <Skeleton className="h-[210px] w-[210px] rounded-full" />
        </div>
      </div>
    </div>
  );
}

export { VersionMenuSkeleton, VersionHistorySkeleton };
