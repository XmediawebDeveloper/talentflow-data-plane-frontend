import { Skeleton } from '@/components/ui/skeleton';

/**
 * Loading state for /chat — the chat window only. The card and breadcrumb come
 * from app/(dashboard)/chat/layout.tsx and stay on screen. Same container
 * breakpoints as the page (app/(dashboard)/chat/page.tsx), 3 sections shown:
 *   < 768   the conversation list + bottom navigation
 *   768+    list · conversation
 *   1024+   icon rail · list · conversation
 *   1280+   full sidebar · list · conversation
 */
export default function TeamChatSkeleton() {
  return (
    <div className="@container flex flex-1 min-h-[480px] overflow-hidden bg-white dark:bg-slate-900">
      {/* Sidebar: full (1280+) */}
      <div className="hidden w-52 shrink-0 flex-col gap-1 border-r border-gray-200 bg-gray-50/70 p-2 dark:border-slate-700 dark:bg-slate-900 @min-[1280px]:flex">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex h-9 items-center gap-2.5 px-2.5">
            <Skeleton className="h-4 w-4 shrink-0 rounded" />
            <Skeleton className="h-3.5 w-24" />
          </div>
        ))}
      </div>
      {/* Icon rail (1024–1279) */}
      <div className="hidden w-14 shrink-0 flex-col items-center gap-1 border-r border-gray-200 bg-gray-50/70 p-2 dark:border-slate-700 dark:bg-slate-900 @min-[1024px]:flex @min-[1280px]:hidden">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="my-1 h-8 w-8 rounded-lg" />
        ))}
      </div>

      {/* Conversation list — full width on phones */}
      <div className="flex min-w-0 flex-1 flex-col border-r border-gray-200 dark:border-slate-700 @min-[768px]:w-80 @min-[768px]:flex-none @min-[1024px]:w-72 @min-[1280px]:w-80">
        <div className="flex flex-1 flex-col gap-3 p-3">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-9 w-full rounded-lg" />
          {/* Section tabs above the list (768–1023) */}
          <div className="hidden gap-1.5 @min-[768px]:flex @min-[1024px]:hidden">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-16 rounded-lg" />
            ))}
          </div>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-1 py-1">
              <Skeleton className="h-8 w-8 shrink-0 rounded-lg" />
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-3 w-40 max-w-full" />
              </div>
            </div>
          ))}
        </div>
        {/* Bottom navigation on phones */}
        <div className="grid grid-cols-3 border-t border-gray-200 py-1.5 dark:border-slate-700 @min-[768px]:hidden">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex flex-col items-center gap-1">
              <Skeleton className="h-4 w-4 rounded" />
              <Skeleton className="h-2.5 w-10" />
            </div>
          ))}
        </div>
      </div>

      {/* Conversation (768+): header + messages, as the page's own loading state */}
      <div className="hidden min-w-0 flex-1 flex-col bg-slate-50/60 dark:bg-slate-950/40 @min-[768px]:flex">
        <div className="flex min-h-16 shrink-0 items-center gap-2.5 border-b border-gray-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
          <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-24" />
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-4 p-5">
          {[false, true, false, true].map((isSender, i) => (
            <div key={i} className={`flex gap-2.5 ${isSender ? 'justify-end' : ''}`}>
              {!isSender && <Skeleton className="h-9 w-9 shrink-0 rounded-full" />}
              <Skeleton className={`h-10 rounded-2xl ${i % 2 === 0 ? 'w-56' : 'w-40'}`} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
