'use client';

import { useCallback, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import { Lightbulb, X, BookOpen } from 'lucide-react';

const KEY = (id: string) => `tf-page-help-dismissed:${id}`;
const EVENT = 'tf-page-help-change';
const PAGE_TIPS_ENABLED = false;

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', cb);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener('storage', cb); };
}

/**
 * Dismissible "What this page is for" banner with up to 3 tips and a link to
 * the Help Center guide. Dismissal is remembered per page in localStorage; a
 * small "Show tips" link brings it back.
 *
 *   <PageHelp
 *     id="subscription-current-plan"            // unique per page
 *     title="What this page is for"              // optional
 *     summary="See your plan, units left and renewal date."
 *     tips={['Tip one', 'Tip two']}              // 0-3 short tips
 *     guideArticle="subscription-billing"        // optional: /help?article=<id>
 *   />
 */
export function PageHelp({
  id,
  title = 'What this page is for',
  summary,
  tips = [],
  guideArticle,
  guideHref,
  guideLabel = 'Read the full guide',
  className = '',
}: {
  id: string;
  title?: string;
  /** optional: older pages pass only title + tips */
  summary?: ReactNode;
  tips?: ReactNode[];
  guideArticle?: string;
  /** older pages link a full href instead of an article id */
  guideHref?: string;
  guideLabel?: string;
  className?: string;
}) {
  // 'loading' on the server / first paint, so a dismissed banner never flashes.
  const getSnapshot = useCallback(() => {
    try { return window.localStorage.getItem(KEY(id)) === '1' ? 'closed' : 'open'; } catch { return 'open'; }
  }, [id]);
  const state = useSyncExternalStore(subscribe, getSnapshot, () => 'loading' as const);

  // Page tip banners are switched off on every page (user decided 2026-12-24).
  // Pages keep their <PageHelp> calls; set PAGE_TIPS_ENABLED to true to bring them back.
  if (!PAGE_TIPS_ENABLED) return null;

  const set = (open: boolean) => {
    try {
      if (open) window.localStorage.removeItem(KEY(id));
      else window.localStorage.setItem(KEY(id), '1');
    } catch { /* private mode */ }
    window.dispatchEvent(new Event(EVENT));
  };

  if (state === 'loading') return null;

  if (state === 'closed') {
    return (
      <div className={`mb-3 flex justify-end ${className}`}>
        <button
          type="button"
          onClick={() => set(true)}
          className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-brand-blue dark:text-slate-400"
        >
          <Lightbulb className="h-3.5 w-3.5" aria-hidden /> Show tips
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label={title}
      className={`mb-4 rounded-xl border border-brand-blue/20 bg-brand-blue/5 p-3 sm:p-4 dark:border-brand-blue/30 dark:bg-brand-blue/10 ${className}`}
    >
      <div className="flex items-start gap-3">
        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-brand-blue" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-900 dark:text-slate-100">{title}</p>
          {summary && <p className="mt-0.5 text-sm text-gray-700 dark:text-slate-300">{summary}</p>}
          {tips.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-gray-600 dark:text-slate-400">
              {tips.slice(0, 3).map((t, i) => <li key={i}>{t}</li>)}
            </ul>
          )}
          {(guideArticle || guideHref) && (
            <Link
              href={guideArticle ? `/help?article=${guideArticle}` : guideHref!}
              className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand-blue hover:underline"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden /> {guideLabel}
            </Link>
          )}
        </div>
        <button
          type="button"
          onClick={() => set(false)}
          aria-label="Hide these tips"
          className="-m-1 rounded p-1 text-gray-500 hover:bg-black/5 hover:text-gray-700 dark:text-slate-400 dark:hover:bg-white/10"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </aside>
  );
}

export default PageHelp;
