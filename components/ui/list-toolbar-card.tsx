'use client';

import * as React from 'react';
import { cn } from './utils';

/**
 * The Job Openings toolbar card, shared: a white card holding the list toolbar
 * (row 1 — usually <ListToolbar>: search, inline filters, More Filters, Reset,
 * Sort by) and, under a divider, an optional second row (row 2 — Select All,
 * status / type pills, a List / Grid switch …).
 *
 *   ┌──────────────────────────────────────────────────────────┐
 *   │ ( search …………… ) [filter ▾] [⚙ More Filters] Sort by [▾] │  ← children
 *   │──────────────────────────────────────────────────────────│
 *   │ ☐ Select All   All 12  Text 8  Yes / No 4        [≡ ⊞]   │  ← row2
 *   └──────────────────────────────────────────────────────────┘
 *
 * Used by the Resume Database (SearchFilterBarCompact) and the HR Question Bank.
 */
export default function ListToolbarCard({
  children,
  row2,
  className,
  row2ClassName,
}: {
  /** Row 1 — the toolbar itself. */
  children: React.ReactNode;
  /** Row 2, under a divider. Omit (or pass nothing) for a single-row card. */
  row2?: React.ReactNode;
  className?: string;
  row2ClassName?: string;
}) {
  return (
    <div className={cn('tf-card p-3 sm:p-4', className)}>
      {children}
      {row2 && (
        <div className={cn('mt-3 flex flex-wrap items-center gap-2 border-t border-gray-200 pt-3 dark:border-slate-700', row2ClassName)}>
          {row2}
        </div>
      )}
    </div>
  );
}
